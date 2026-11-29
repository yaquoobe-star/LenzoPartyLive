import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { GiftItem } from '../types';
import { PREMIUM_ANIMATED_GIFTS } from '../data/giftCatalog';
import { resolveMediaUrl } from './apiConfig';

export const FIRESTORE_GIFT_MEDIA_PREFIX = 'firestore_gift_media://';

/**
 * In-memory Blob URL cache for Full-Screen Animated Gift WebM/MP4/SVGA files & thumbnails.
 * Eliminates cold network buffering so gift animations render frame 1 in <15ms
 * for Sender, Host, Seated Guests, and Audience Viewers alike — across Web, Cloudflare,
 * AI Studio Preview, and Capacitor Android APK.
 */
const videoBlobUrlCache = new Map<string, string>();
const inFlightVideoFetches = new Map<string, Promise<string>>();
const preloadedThumbnails = new Set<string>();

export function isFirestoreGiftMediaUrl(url?: string | null): boolean {
  return Boolean(url && typeof url === 'string' && url.trim().startsWith(FIRESTORE_GIFT_MEDIA_PREFIX));
}

export function parseFirestoreGiftMediaUrl(
  url?: string | null
): { assetId: string; ext: 'webm' | 'mp4' | 'svga'; mimeType: string } | null {
  if (!isFirestoreGiftMediaUrl(url)) return null;
  const raw = String(url).trim().slice(FIRESTORE_GIFT_MEDIA_PREFIX.length).split(/[?#]/)[0] || '';
  const dotIdx = raw.lastIndexOf('.');
  const assetId = (dotIdx > 0 ? raw.slice(0, dotIdx) : raw).trim();
  const rawExt = (dotIdx > 0 ? raw.slice(dotIdx + 1) : 'webm').toLowerCase().trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(assetId)) return null;
  const ext: 'webm' | 'mp4' | 'svga' =
    rawExt === 'svga' ? 'svga' : rawExt === 'mp4' ? 'mp4' : 'webm';
  const mimeType =
    ext === 'svga' ? 'application/octet-stream' : ext === 'mp4' ? 'video/mp4' : 'video/webm';
  return { assetId, ext, mimeType };
}

export function resolveGiftMediaUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (isFirestoreGiftMediaUrl(trimmed)) return trimmed;
  const resolved = resolveMediaUrl(trimmed);
  return resolved || trimmed;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function fetchGiftMediaBlobStrictly(rawUrl: string, priority: 'high' | 'low'): Promise<string> {
  const normalized = resolveGiftMediaUrl(rawUrl);
  if (!normalized) {
    throw new Error('Empty gift media URL');
  }

  // Tier 1: Permanent Cloud Firestore chunked gift media (survives restarts & works on Android APK)
  if (isFirestoreGiftMediaUrl(normalized)) {
    const parsed = parseFirestoreGiftMediaUrl(normalized);
    if (!parsed) {
      throw new Error('Invalid Firestore gift media reference');
    }
    const snap = await getDocs(collection(db, 'gift_media_assets', parsed.assetId, 'chunks'));
    if (snap.empty) {
      throw new Error('Gift animation chunks not found in Firestore');
    }
    const ordered = snap.docs
      .map((d) => {
        const data = d.data() as Record<string, any>;
        return {
          index: typeof data.chunkIndex === 'number' ? data.chunkIndex : Number.MAX_SAFE_INTEGER,
          data: typeof data.data === 'string' ? data.data : '',
          mimeType: typeof data.mimeType === 'string' ? data.mimeType : '',
        };
      })
      .filter((c) => c.data.length > 0)
      .sort((a, b) => a.index - b.index);

    if (ordered.length === 0) {
      throw new Error('Gift animation payload is empty');
    }

    const mimeType = ordered[0].mimeType || parsed.mimeType;
    const parts: BlobPart[] = ordered.map((c) => base64ToUint8Array(c.data) as unknown as BlobPart);
    const blob = new Blob(parts, { type: mimeType });
    if (blob.size === 0) {
      throw new Error('Decoded gift animation blob is empty');
    }
    return URL.createObjectURL(blob);
  }

  // Tier 2: Direct blob: or data: URLs
  if (normalized.startsWith('blob:') || normalized.startsWith('data:')) {
    return normalized;
  }

  // Tier 3: HTTP(S) / static / /api/gift-media/* asset (normalized with resolveMediaUrl for Android & Cloudflare)
  const fetchInit: RequestInit = {
    method: 'GET',
    cache: 'force-cache',
    ...(priority === 'high' ? ({ priority: 'high' } as any) : ({ priority: 'low' } as any)),
  };

  const res = await fetch(normalized, fetchInit);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching gift media (${normalized})`);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error(`Unexpected content-type "${contentType}" for gift media (${normalized})`);
  }

  const blob = await res.blob();
  if (!blob || blob.size === 0) {
    throw new Error(`Empty response body for gift media (${normalized})`);
  }
  return URL.createObjectURL(blob);
}

/**
 * Resolves any gift animation URL (Firestore chunked, /api/gift-media/*, /assets/*, or https://*)
 * into a validated, in-memory `blob:` URL so both `<video>` and `SVGA.Parser` play reliably
 * with zero CORS or Android WebView relative-path failures.
 */
export async function resolveGiftMediaToBlobUrl(
  url?: string | null,
  priority: 'high' | 'low' = 'high'
): Promise<string> {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized) {
    throw new Error('Missing gift animation URL');
  }

  const existing = videoBlobUrlCache.get(normalized) || (url ? videoBlobUrlCache.get(url) : undefined);
  if (existing) {
    return existing;
  }

  const pending = inFlightVideoFetches.get(normalized);
  if (pending) {
    return pending;
  }

  const task = fetchGiftMediaBlobStrictly(normalized, priority)
    .then((blobUrl) => {
      videoBlobUrlCache.set(normalized, blobUrl);
      if (url && url !== normalized) {
        videoBlobUrlCache.set(url, blobUrl);
      }
      return blobUrl;
    })
    .finally(() => {
      inFlightVideoFetches.delete(normalized);
    });

  inFlightVideoFetches.set(normalized, task);
  return task;
}

/**
 * Returns a cached in-memory `blob:` URL synchronously if available (0ms playback start).
 * - For `firestore_gift_media://` URLs not yet cached, kicks off high-priority async loading and
 *   returns `undefined` so `<video>` waits for the blob URL instead of throwing on a custom protocol.
 * - For HTTP/relative URLs not yet cached, returns the `resolveMediaUrl()`-normalized URL and warms RAM cache.
 */
export function getInstantGiftVideoSrc(url?: string | null): string | undefined {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized) return undefined;

  const cached = videoBlobUrlCache.get(normalized) || (url ? videoBlobUrlCache.get(url) : undefined);
  if (cached) return cached;

  // Trigger background fetch without blocking current playback
  void preloadGiftVideo(normalized, 'high');

  if (isFirestoreGiftMediaUrl(normalized)) {
    return undefined;
  }
  return normalized;
}

/**
 * Returns true if the given WebM/MP4/SVGA animation URL is already cached in RAM as a blob URL.
 */
export function isGiftVideoCached(url?: string | null): boolean {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized) return false;
  return videoBlobUrlCache.has(normalized);
}

/**
 * Preloads a single gift animation (WebM, MP4, or SVGA) into an in-memory Blob URL (deduplicated).
 */
export function preloadGiftVideo(
  url?: string | null,
  priority: 'high' | 'low' = 'low'
): Promise<string> {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized || typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(normalized || '');
  }

  return resolveGiftMediaToBlobUrl(normalized, priority).catch(() => normalized);
}

/**
 * Preloads a PNG/WebP thumbnail into browser image cache.
 */
export function preloadGiftThumbnail(url?: string | null): void {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized || typeof window === 'undefined' || preloadedThumbnails.has(normalized)) return;
  if (isFirestoreGiftMediaUrl(normalized)) return;
  preloadedThumbnails.add(normalized);
  const img = new Image();
  img.decoding = 'async';
  img.src = normalized;
}

/**
 * Gently warms all animated gift assets (both WebM/MP4 and SVGA, including Super Admin custom gifts)
 * in the background (concurrency = 2) so every gift plays instantly in real time.
 */
export function preloadAllGiftAssets(
  gifts: GiftItem[] = PREMIUM_ANIMATED_GIFTS,
  options?: { delayMs?: number; force?: boolean }
): void {
  if (typeof window === 'undefined') return;

  const mediaUrls = Array.from(
    new Set(
      gifts
        .flatMap((g) => [g.videoUrl, g.svgaUrl])
        .map((u) => resolveGiftMediaUrl(u))
        .filter(
          (u): u is string =>
            typeof u === 'string' &&
            u.length > 0 &&
            !videoBlobUrlCache.has(u) &&
            !inFlightVideoFetches.has(u)
        )
    )
  );

  // Warm lightweight thumbnails immediately
  gifts.forEach((g) => {
    if (g.thumbnailUrl) preloadGiftThumbnail(g.thumbnailUrl);
  });

  if (mediaUrls.length === 0) return;

  const runQueue = () => {
    let cursor = 0;
    const concurrency = 2;

    const worker = async () => {
      while (cursor < mediaUrls.length) {
        const nextUrl = mediaUrls[cursor++];
        if (!nextUrl || videoBlobUrlCache.has(nextUrl)) continue;
        await preloadGiftVideo(nextUrl, 'low');
      }
    };

    for (let i = 0; i < Math.min(concurrency, mediaUrls.length); i++) {
      void worker();
    }
  };

  const delayMs = typeof options?.delayMs === 'number' ? options.delayMs : 500;
  if (delayMs > 0) {
    window.setTimeout(runQueue, delayMs);
  } else {
    runQueue();
  }
}
