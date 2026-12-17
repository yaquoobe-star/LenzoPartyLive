import { Capacitor } from '@capacitor/core';
import { auth } from '../firebase';
import { CENTRAL_RELEASE_CONFIG } from '../shared/versionConfig';
import { productionLogger, registerLoggerApiUrlResolver } from './productionLogger';
import { getAdaptiveHttpTimeoutMs } from './networkQuality';

export const DEFAULT_BACKEND_API_ORIGIN = 'https://api.lenzoparty.com';
const FRONTEND_PRODUCTION_HOSTS = new Set([
  'lenzoparty.com',
  'www.lenzoparty.com',
]);

/**
 * Resolve the Railway Backend API base URL across Web, Cloudflare Production, and Capacitor Android.
 * - If VITE_RAILWAY_API_URL or VITE_API_BASE_URL is explicitly defined, always honor it.
 * - On Native Android/iOS (Capacitor WebView runs at https://localhost), use https://api.lenzoparty.com.
 * - On Cloudflare-hosted Web frontend (lenzoparty.com / www.lenzoparty.com), use https://api.lenzoparty.com.
 * - On AI Studio Preview (*.run.app) or localhost:3000 (where Express + Vite share origin), use relative paths.
 */
export function getApiBaseUrl(): string {
  const railwayUrl = import.meta.env.VITE_RAILWAY_API_URL;
  const legacyBase = import.meta.env.VITE_API_BASE_URL;
  const envBase = (railwayUrl || legacyBase || '').trim().replace(/\/+$/, '');
  if (envBase.length > 0) {
    try {
      const parsed = new URL(envBase);
      if (FRONTEND_PRODUCTION_HOSTS.has(parsed.hostname.toLowerCase())) {
        return DEFAULT_BACKEND_API_ORIGIN;
      }
    } catch {
      // keep envBase as-is if relative
    }
    return envBase;
  }

  if (typeof window !== 'undefined') {
    if (Capacitor.isNativePlatform()) {
      return DEFAULT_BACKEND_API_ORIGIN;
    }

    const host = window.location.hostname.toLowerCase();
    if (FRONTEND_PRODUCTION_HOSTS.has(host) || host.endsWith('.pages.dev')) {
      return DEFAULT_BACKEND_API_ORIGIN;
    }
  }

  return '';
}

/**
 * Build a full REST API URL for fetch calls.
 */
export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return `${base}${normalizedPath}`;
}

/**
 * Resolve stored media URLs so relative /api/* paths work seamlessly across Web,
 * Cloudflare Pages, and Capacitor Android WebView while keeping absolute URLs intact.
 */
export function resolveMediaUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  if (/^(javascript|vbscript):/i.test(trimmed)) {
    return '';
  }
  if (trimmed.startsWith('/api/')) {
    return apiUrl(trimmed);
  }
  return trimmed;
}

registerLoggerApiUrlResolver(apiUrl);

const inFlightGetRequests = new Map<string, Promise<Response>>();

function isRetryableHttpStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504 || status === 408 || status === 429;
}

function sleepWithAbort(ms: number, signal?: AbortSignal | null): Promise<void> {
  if (!signal) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      const err = new Error('Request cancelled.');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error('Request cancelled.');
      err.name = 'AbortError';
      reject(err);
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function executeSingleFetchAttempt(
  path: string,
  targetUrl: string,
  fetchInit: RequestInit,
  baseHeaders: Headers,
  timeoutMs: number,
  skipAuth: boolean,
  forceRefreshToken: boolean
): Promise<Response> {
  const headers = new Headers(baseHeaders);
  if (!skipAuth) {
    try {
      const user = auth.currentUser;
      if (user && (forceRefreshToken || !headers.has('Authorization'))) {
        const idToken = await user.getIdToken(forceRefreshToken);
        if (idToken) {
          headers.set('Authorization', `Bearer ${idToken}`);
        }
      }
    } catch (e) {
      productionLogger.warn('auth', 'Could not attach Firebase ID token to API request', {
        path,
        forceRefreshToken,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  const callerSignal = fetchInit.signal;
  let controller: AbortController | null = null;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let didTimeout = false;
  let signal: AbortSignal | undefined = callerSignal ?? undefined;

  const onCallerAbort = () => {
    controller?.abort();
  };

  if (typeof AbortController !== 'undefined' && (timeoutMs > 0 || callerSignal)) {
    controller = new AbortController();
    signal = controller.signal;
    if (callerSignal) {
      if (callerSignal.aborted) {
        controller.abort();
      } else {
        callerSignal.addEventListener('abort', onCallerAbort, { once: true });
      }
    }
    if (timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        didTimeout = true;
        controller?.abort();
      }, timeoutMs);
    }
  }

  const isSameOriginRequest = !getApiBaseUrl();

  try {
    return await fetch(targetUrl, {
      ...fetchInit,
      headers,
      signal,
      ...(isSameOriginRequest && !fetchInit.credentials ? { credentials: 'include' as RequestCredentials } : {}),
    });
  } catch (err: any) {
    if (callerSignal?.aborted && !didTimeout) {
      const abortErr = new Error('Request cancelled.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    const isAbort = err?.name === 'AbortError' || didTimeout;
    const detail = isAbort
      ? `Request timed out after ${timeoutMs}ms (${path})`
      : `Unable to reach backend (${targetUrl}): ${err?.message || 'Network unavailable'}`;
    const wrapped = new Error(detail);
    (wrapped as any).cause = err;
    (wrapped as any).isNetworkError = true;
    (wrapped as any).isTimeout = isAbort;
    throw wrapped;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }
}

/**
 * Perform an authenticated API request to the shared Express backend (Railway / local server),
 * automatically attaching the current Firebase User's ID Token as a Bearer token when available.
 * Includes:
 * - Automatic single 401 Firebase ID token force-refresh + retry.
 * - Bounded exponential-backoff retry for idempotent GET/HEAD requests on transient 502/503/504/network drops.
 * - In-flight GET request deduplication to eliminate duplicate simultaneous fetches.
 */
export async function apiFetch(
  path: string,
  init: RequestInit & {
    timeoutMs?: number;
    skipAuth?: boolean;
    retries?: number;
    skipDedup?: boolean;
  } = {}
): Promise<Response> {
  const { timeoutMs = 12000, skipAuth = false, retries, skipDedup = false, ...fetchInit } = init;
  const effectiveTimeoutMs = getAdaptiveHttpTimeoutMs(timeoutMs);
  const method = String(fetchInit.method || 'GET').toUpperCase();
  const isIdempotentRead = method === 'GET' || method === 'HEAD';
  const allowRetryForCall = isIdempotentRead || (typeof retries === 'number' && retries > 0);
  const maxRetries =
    typeof retries === 'number' ? Math.max(0, Math.min(3, retries)) : isIdempotentRead ? 2 : 0;

  const headers = new Headers(fetchInit.headers || {});
  if (fetchInit.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const isNative = Capacitor.isNativePlatform();
  if (!headers.has('X-Platform')) {
    headers.set('X-Platform', isNative ? 'android' : 'web');
  }
  if (!headers.has('X-App-Version')) {
    headers.set('X-App-Version', isNative ? CENTRAL_RELEASE_CONFIG.versionName : CENTRAL_RELEASE_CONFIG.webVersion);
  }
  if (isNative && !headers.has('X-App-Version-Code')) {
    headers.set('X-App-Version-Code', String(CENTRAL_RELEASE_CONFIG.versionCode));
  }
  if (!headers.has('X-Api-Compatibility-Version')) {
    headers.set('X-Api-Compatibility-Version', String(CENTRAL_RELEASE_CONFIG.apiCompatibilityVersion));
  }

  const targetUrl = apiUrl(path);
  const canDeduplicate =
    method === 'GET' && !skipDedup && !fetchInit.signal && !fetchInit.body;
  const dedupKey = canDeduplicate
    ? `${targetUrl}|${skipAuth ? 'noauth' : auth.currentUser?.uid || 'anon'}`
    : '';

  if (canDeduplicate && inFlightGetRequests.has(dedupKey)) {
    const shared = await inFlightGetRequests.get(dedupKey)!;
    return shared.clone();
  }

  const runRequest = async (): Promise<Response> => {
    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let didForceRefreshAuth = false;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        let response = await executeSingleFetchAttempt(
          path,
          targetUrl,
          fetchInit,
          headers,
          effectiveTimeoutMs,
          skipAuth,
          false
        );

        // Automatic single retry with force-refreshed Firebase ID token if token expired mid-session
        if (response.status === 401 && !skipAuth && !didForceRefreshAuth && auth.currentUser) {
          didForceRefreshAuth = true;
          response = await executeSingleFetchAttempt(
            path,
            targetUrl,
            fetchInit,
            headers,
            effectiveTimeoutMs,
            skipAuth,
            true
          );
        }

        if (allowRetryForCall && isRetryableHttpStatus(response.status) && attempt < maxRetries) {
          const backoffMs = Math.round(320 * Math.pow(2.1, attempt) + Math.random() * 140);
          await sleepWithAbort(backoffMs, fetchInit.signal);
          continue;
        }

        return response;
      } catch (err: any) {
        if (err?.name === 'AbortError' && !err?.isTimeout) {
          throw err;
        }
        if (attempt < maxRetries && allowRetryForCall) {
          const backoffMs = Math.round(320 * Math.pow(2.1, attempt) + Math.random() * 140);
          await sleepWithAbort(backoffMs, fetchInit.signal);
          continue;
        }
        const latencyMs = Math.round(
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt
        );
        productionLogger.warn('api', err?.message || 'API network error', {
          method,
          path,
          attempt: attempt + 1,
          latencyMs,
        });
        throw err;
      }
    }

    throw new Error(`Request failed after retries (${path})`);
  };

  if (!canDeduplicate) {
    return runRequest();
  }

  const promise = runRequest().finally(() => {
    inFlightGetRequests.delete(dedupKey);
  });
  inFlightGetRequests.set(dedupKey, promise);
  const res = await promise;
  return res.clone();
}

/**
 * Build a WebSocket URL matching either the Railway/explicit API origin or current browser host.
 */
export function getWsUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();

  if (base) {
    try {
      const parsed = new URL(base);
      const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProtocol}//${parsed.host}${normalizedPath}`;
    } catch {
      // Fallback below
    }
  }

  if (typeof window !== 'undefined' && !Capacitor.isNativePlatform()) {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProtocol}//${window.location.host}${normalizedPath}`;
  }

  return `wss://api.lenzoparty.com${normalizedPath}`;
}
