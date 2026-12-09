import { Capacitor } from '@capacitor/core';
import { CENTRAL_RELEASE_CONFIG } from '../shared/versionConfig';

export type LogLevel = 'info' | 'warn' | 'error' | 'crash';
export type LogCategory =
  | 'auth'
  | 'api'
  | 'room'
  | 'agora'
  | 'gift'
  | 'wallet'
  | 'pk'
  | 'media'
  | 'version'
  | 'crash'
  | 'system';

export interface ProductionLogEntry {
  timestamp: string;
  level: LogLevel;
  category: LogCategory;
  message: string;
  appVersion: string;
  versionCode: number;
  platform: 'android' | 'web';
  context?: Record<string, string | number | boolean | null>;
}

const MAX_LOG_ENTRIES = 150;
const MAX_REMOTE_REPORTS_PER_MINUTE = 8;
const DUPLICATE_SUPPRESSION_MS = 15_000;

const SENSITIVE_KEY_PATTERN =
  /(pass(word|phrase)?|secret|token|authorization|cookie|private[_-]?key|access[_-]?key|api[_-]?key|credential|otp|pin|card|cvv|ssn)/i;

const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]{10,}\b/gi;
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

const recentLogs: ProductionLogEntry[] = [];
const remoteReportTimestamps: number[] = [];
const recentFingerprints = new Map<string, number>();
let globalHandlersInstalled = false;
let remoteEndpointResolver: ((path: string) => string) | null = null;

export function registerLoggerApiUrlResolver(resolver: (path: string) => string): void {
  remoteEndpointResolver = resolver;
}

export function sanitizeLogText(input: unknown, maxLen = 400): string {
  let raw = '';
  if (input instanceof Error) {
    raw = input.message ? `${input.name}: ${input.message}` : input.name;
  } else if (typeof DOMException !== 'undefined' && input instanceof DOMException) {
    raw = input.message ? `${input.name}: ${input.message}` : input.name;
  } else if (typeof Event !== 'undefined' && input instanceof Event) {
    raw = `[Event:${input.type || 'unknown'}]`;
  } else if (typeof input === 'string') {
    raw = input;
  } else if (input && typeof input === 'object') {
    const obj = input as Record<string, unknown>;
    const extracted = obj.message ?? obj.error ?? obj.reason ?? obj.code;
    if (typeof extracted === 'string' && extracted.trim()) {
      raw = typeof obj.code === 'string' && obj.code !== extracted ? `${obj.code}: ${extracted}` : extracted;
    } else {
      try {
        raw = JSON.stringify(obj);
      } catch {
        raw = String(input);
      }
    }
  } else if (input !== undefined && input !== null) {
    raw = String(input);
  }
  return raw
    .replace(BEARER_PATTERN, 'Bearer [REDACTED]')
    .replace(JWT_PATTERN, '[REDACTED_JWT]')
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeLogContext(
  raw?: Record<string, unknown>
): Record<string, string | number | boolean | null> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const clean: Record<string, string | number | boolean | null> = {};
  let count = 0;

  for (const [key, value] of Object.entries(raw)) {
    if (count >= 16) break;
    const safeKey = String(key).slice(0, 48);
    if (SENSITIVE_KEY_PATTERN.test(safeKey)) {
      clean[safeKey] = '[REDACTED]';
      count += 1;
      continue;
    }
    if (value === undefined) continue;
    if (value === null) {
      clean[safeKey] = null;
      count += 1;
    } else if (typeof value === 'boolean') {
      clean[safeKey] = value;
      count += 1;
    } else if (typeof value === 'number') {
      clean[safeKey] = Number.isFinite(value) ? value : null;
      count += 1;
    } else if (typeof value === 'string') {
      clean[safeKey] = sanitizeLogText(value, 180);
      count += 1;
    } else if (value instanceof Error) {
      clean[safeKey] = sanitizeLogText(value, 180);
      count += 1;
    } else {
      try {
        clean[safeKey] = sanitizeLogText(JSON.stringify(value), 180);
        count += 1;
      } catch {
        clean[safeKey] = '[OBJECT]';
        count += 1;
      }
    }
  }

  return count > 0 ? clean : undefined;
}

function getRuntimeMeta(): { appVersion: string; versionCode: number; platform: 'android' | 'web' } {
  const isNative = typeof window !== 'undefined' && Capacitor.isNativePlatform();
  return {
    appVersion: isNative ? CENTRAL_RELEASE_CONFIG.versionName : CENTRAL_RELEASE_CONFIG.webVersion,
    versionCode: CENTRAL_RELEASE_CONFIG.versionCode,
    platform: isNative ? 'android' : 'web',
  };
}

function dispatchRemoteErrorReport(entry: ProductionLogEntry): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  if (entry.level !== 'error' && entry.level !== 'crash') return;

  const now = Date.now();
  while (remoteReportTimestamps.length > 0 && now - remoteReportTimestamps[0] > 60_000) {
    remoteReportTimestamps.shift();
  }
  if (remoteReportTimestamps.length >= MAX_REMOTE_REPORTS_PER_MINUTE) {
    return;
  }

  const fingerprint = `${entry.category}:${entry.message.slice(0, 80)}`;
  const lastSent = recentFingerprints.get(fingerprint);
  if (lastSent && now - lastSent < DUPLICATE_SUPPRESSION_MS) {
    return;
  }

  recentFingerprints.set(fingerprint, now);
  if (recentFingerprints.size > 60) {
    const oldest = recentFingerprints.keys().next().value;
    if (oldest) recentFingerprints.delete(oldest);
  }
  remoteReportTimestamps.push(now);

  const url = remoteEndpointResolver ? remoteEndpointResolver('/api/client-logs') : '/api/client-logs';
  const payload = JSON.stringify({
    level: entry.level,
    category: entry.category,
    message: entry.message,
    appVersion: entry.appVersion,
    versionCode: entry.versionCode,
    platform: entry.platform,
    timestamp: entry.timestamp,
    context: entry.context,
  });

  try {
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // Never cascade logging failures
    });
  } catch {
    // Ignore transport failures
  }
}

export function logProductionEvent(
  level: LogLevel,
  category: LogCategory,
  message: string,
  context?: Record<string, unknown>,
  options?: { reportRemote?: boolean }
): ProductionLogEntry {
  const meta = getRuntimeMeta();
  const entry: ProductionLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    category,
    message: sanitizeLogText(message, 320),
    appVersion: meta.appVersion,
    versionCode: meta.versionCode,
    platform: meta.platform,
    context: sanitizeLogContext(context),
  };

  recentLogs.push(entry);
  if (recentLogs.length > MAX_LOG_ENTRIES) {
    recentLogs.splice(0, recentLogs.length - MAX_LOG_ENTRIES);
  }

  const prefix = `[Lenzo:${entry.category} v${entry.appVersion}]`;
  const displayMessage = entry.message || 'Diagnostic event';
  const combinedLine = `${prefix} ${displayMessage}`;
  if (level === 'crash' || level === 'error') {
    if (entry.context) {
      console.error(combinedLine, entry.context);
    } else {
      console.error(combinedLine);
    }
  } else if (level === 'warn') {
    if (entry.context) {
      console.warn(combinedLine, entry.context);
    } else {
      console.warn(combinedLine);
    }
  } else if (import.meta.env?.DEV) {
    console.info(combinedLine, entry.context ?? '');
  }

  if (options?.reportRemote !== false && (level === 'crash' || level === 'error')) {
    dispatchRemoteErrorReport(entry);
  }

  return entry;
}

export const productionLogger = {
  info: (category: LogCategory, message: string, context?: Record<string, unknown>) =>
    logProductionEvent('info', category, message, context, { reportRemote: false }),
  warn: (category: LogCategory, message: string, context?: Record<string, unknown>) =>
    logProductionEvent('warn', category, message, context, { reportRemote: false }),
  error: (
    category: LogCategory,
    message: string,
    context?: Record<string, unknown>,
    reportRemote = true
  ) => logProductionEvent('error', category, message, context, { reportRemote }),
  crash: (category: LogCategory, message: string, context?: Record<string, unknown>) =>
    logProductionEvent('crash', category, message, context, { reportRemote: true }),
  getRecentLogs: (): ProductionLogEntry[] => [...recentLogs],
};

function isBenignBrowserNoise(msg: string): boolean {
  if (
    !msg ||
    msg === '{}' ||
    msg === '[]' ||
    msg === '[object Object]' ||
    msg === '[object Event]' ||
    msg === '{"isTrusted":true}' ||
    msg === 'undefined' ||
    msg === 'null' ||
    msg.startsWith('[Event:')
  ) {
    return true;
  }
  return /ResizeObserver loop|WS_ABORT|WebSocket is closed|WebSocket closed before pong|AbortError|The operation was aborted|Request cancelled|Script error\.|Failed to fetch dynamically imported module|ChunkLoadError|NotAllowedError|NotFoundError|NotReadableError|NotSupportedError|OverconstrainedError|SecurityError|PERMISSION_DENIED|permission-denied|Missing or insufficient permissions|Disconnecting idle stream|Timed out waiting for new targets|the client is offline|Could not reach Cloud Firestore|Failed to get document|INTERNAL ASSERTION FAILED|deadline-exceeded|auth\/popup-closed-by-user|auth\/cancelled-popup-request|auth\/network-request-failed|Unable to reach backend|Request timed out|Failed to fetch|Load failed|NetworkError|play\(\) request was interrupted|play\(\) failed|Wake Lock|Not implemented on web|UNIMPLEMENTED|AgoraRTCError|AGORA_JOIN_SUPERSEDED|OPERATION_ABORTED|UID_CONFLICT|INVALID_OPERATION|CAN_NOT_GET_GATEWAY_SERVER|DEVICE_NOT_FOUND|track-mic|track-cam/i.test(
    msg
  );
}

export function installGlobalErrorHandlers(): void {
  if (typeof window === 'undefined' || globalHandlersInstalled) return;
  globalHandlersInstalled = true;

  window.addEventListener('error', (event) => {
    if (event.defaultPrevented) return;
    const msg = sanitizeLogText(event.error || event.message || '');
    if (!msg || isBenignBrowserNoise(msg)) return;
    productionLogger.crash('crash', msg, {
      source: event.filename ? sanitizeLogText(event.filename, 120) : undefined,
      line: event.lineno || undefined,
      col: event.colno || undefined,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (event.defaultPrevented) return;
    const msg = sanitizeLogText(event.reason ?? '');
    if (!msg || isBenignBrowserNoise(msg)) {
      event.preventDefault();
      return;
    }
    const isGenuineRuntimeBug =
      event.reason instanceof TypeError ||
      event.reason instanceof ReferenceError ||
      event.reason instanceof SyntaxError ||
      event.reason instanceof RangeError;
    if (isGenuineRuntimeBug) {
      productionLogger.error('crash', msg, {
        type: 'unhandledrejection',
      });
    } else {
      event.preventDefault();
      productionLogger.warn('system', `Recovered async rejection: ${msg}`, {
        type: 'unhandledrejection',
      });
    }
  });
}
