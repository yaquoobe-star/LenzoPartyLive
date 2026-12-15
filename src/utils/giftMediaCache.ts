import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { GiftItem } from '../types';
import { PREMIUM_ANIMATED_GIFTS } from '../data/giftCatalog';
import { DEFAULT_BACKEND_API_ORIGIN, resolveMediaUrl } from './apiConfig';
import { getEffectiveNetworkTier, isLowBandwidthNetwork } from './networkQuality';

export const FIRESTORE_GIFT_MEDIA_PREFIX = 'firestore_gift_media://';

/**
 * In-memory Blob URL cache for Full-Screen Animated Gift WebM/MP4/SVGA files & thumbnails.
 * Eliminates cold network buffering so gift animations render frame 1 in <15ms
 * for Sender, Host, Seated Guests, and Audience Viewers alike — across Web, Cloudflare,
 * AI Studio Preview, and Capacitor Android APK.
 */
const videoBlobUrlCache = new Map<string, string>();
const videoBlobMimeCache = new Map<string, string>();
const inFlightVideoFetches = new Map<string, Promise<string>>();
const preloadedThumbnails = new Set<string>();

export type DetectedGiftMediaExt = 'webm' | 'mp4' | 'svga' | 'webp' | 'gif';

/**
 * Inspects actual file magic bytes so files with mismatched extensions
 * (e.g. an MP4 or SVGA or Animated WebP renamed to .webm) still get the exact
 * container MIME type required by Chrome / Android WebView decoders.
 */
export function detectBinaryMediaFormat(
  bytes: Uint8Array
): { ext: DetectedGiftMediaExt; mimeType: string } | null {
  if (!bytes || bytes.length < 12) return null;
  // EBML header -> WebM / Matroska (1A 45 DF A3)
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return { ext: 'webm', mimeType: 'video/webm' };
  }
  // ISO BMFF 'ftyp' at offset 4 -> MP4 / MOV
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return { ext: 'mp4', mimeType: 'video/mp4' };
  }
  // RIFF....WEBP -> Animated WebP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: 'webp', mimeType: 'image/webp' };
  }
  // GIF87a / GIF89a
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return { ext: 'gif', mimeType: 'image/gif' };
  }
  // ZIP (PK\x03\x04) or zlib stream (78 01 / 78 5E / 78 9C / 78 DA) -> SVGA 1.0 / 2.0
  if (
    (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) ||
    (bytes[0] === 0x78 &&
      (bytes[1] === 0x01 || bytes[1] === 0x5e || bytes[1] === 0x9c || bytes[1] === 0xda))
  ) {
    return { ext: 'svga', mimeType: 'application/octet-stream' };
  }
  return null;
}

export function isAnimatedImageMediaUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const normalized = resolveGiftMediaUrl(url) || url.trim();
  const cachedMime = videoBlobMimeCache.get(normalized) || videoBlobMimeCache.get(url);
  if (cachedMime && cachedMime.startsWith('image/')) return true;
  const clean = normalized.toLowerCase().split(/[?#]/)[0];
  return clean.endsWith('.webp') || clean.endsWith('.gif');
}

export function isFirestoreGiftMediaUrl(url?: string | null): boolean {
  return Boolean(url && typeof url === 'string' && url.trim().startsWith(FIRESTORE_GIFT_MEDIA_PREFIX));
}

export function parseFirestoreGiftMediaUrl(
  url?: string | null
): { assetId: string; ext: DetectedGiftMediaExt; mimeType: string } | null {
  if (!isFirestoreGiftMediaUrl(url)) return null;
  const raw = String(url).trim().slice(FIRESTORE_GIFT_MEDIA_PREFIX.length).split(/[?#]/)[0] || '';
  const dotIdx = raw.lastIndexOf('.');
  const assetId = (dotIdx > 0 ? raw.slice(0, dotIdx) : raw).trim();
  const rawExt = (dotIdx > 0 ? raw.slice(dotIdx + 1) : 'webm').toLowerCase().trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(assetId)) return null;
  const ext: DetectedGiftMediaExt =
    rawExt === 'svga'
      ? 'svga'
      : rawExt === 'mp4'
        ? 'mp4'
        : rawExt === 'webp'
          ? 'webp'
          : rawExt === 'gif'
            ? 'gif'
            : 'webm';
  const mimeType =
    ext === 'svga'
      ? 'application/octet-stream'
      : ext === 'mp4'
        ? 'video/mp4'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'gif'
            ? 'image/gif'
            : 'video/webm';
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

/**
 * Returns an alternate production backend URL when a relative `/api/gift-media/*` file
 * is missing on the local container (e.g. uploaded on Railway and previewed on AI Studio).
 */
export function getGiftMediaFallbackUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/api/gift-media/')) {
    return `${DEFAULT_BACKEND_API_ORIGIN}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.pathname.startsWith('/api/gift-media/') &&
      parsed.origin !== DEFAULT_BACKEND_API_ORIGIN
    ) {
      return `${DEFAULT_BACKEND_API_ORIGIN}${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // ignore non-URL strings
  }
  return undefined;
}

/**
 * Synchronously registers a known local File/Blob in RAM cache (used immediately after Admin upload)
 * so Admin preview & first playback start at 0ms without re-downloading chunks.
 */
export function primeGiftMediaCacheFromBlob(url: string, blob: Blob): string | undefined {
  if (!url || !blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return undefined;
  }
  const normalized = resolveGiftMediaUrl(url) || url.trim();
  const blobUrl = URL.createObjectURL(blob);
  videoBlobUrlCache.set(normalized, blobUrl);
  if (blob.type) {
    videoBlobMimeCache.set(normalized, blob.type);
    videoBlobMimeCache.set(blobUrl, blob.type);
  }
  if (url !== normalized) {
    videoBlobUrlCache.set(url, blobUrl);
    if (blob.type) videoBlobMimeCache.set(url, blob.type);
  }
  return blobUrl;
}

/**
 * Synchronously returns ONLY an already-cached RAM `blob:` URL (or undefined if not cached yet).
 */
export function getCachedGiftBlobUrl(url?: string | null): string | undefined {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized) return undefined;
  return videoBlobUrlCache.get(normalized) || (url ? videoBlobUrlCache.get(url) : undefined);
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

async function fetchHttpMediaAsBlobUrl(targetUrl: string, priority: 'high' | 'low'): Promise<string> {
  const fetchInit: RequestInit = {
    method: 'GET',
    cache: 'force-cache',
    ...(priority === 'high' ? ({ priority: 'high' } as any) : ({ priority: 'low' } as any)),
  };

  const res = await fetch(targetUrl, fetchInit);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching gift media (${targetUrl})`);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error(`Unexpected content-type "${contentType}" for gift media (${targetUrl})`);
  }

  const blob = await res.blob();
  if (!blob || blob.size === 0) {
    throw new Error(`Empty response body for gift media (${targetUrl})`);
  }
  return URL.createObjectURL(blob);
}

async function fetchFirestoreGiftChunksAsBlobUrl(normalized: string): Promise<string> {
  const parsed = parseFirestoreGiftMediaUrl(normalized);
  if (!parsed) {
    throw new Error('Invalid Firestore gift media reference');
  }

  let lastErr: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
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

      const decodedChunks = ordered.map((c) => base64ToUint8Array(c.data));
      const sniffed = decodedChunks.length > 0 ? detectBinaryMediaFormat(decodedChunks[0]) : null;
      const mimeType = sniffed?.mimeType || ordered[0].mimeType || parsed.mimeType;
      const parts: BlobPart[] = decodedChunks.map((bytes) => bytes as unknown as BlobPart);
      const blob = new Blob(parts, { type: mimeType });
      if (blob.size === 0) {
        throw new Error('Decoded gift animation blob is empty');
      }
      const blobUrl = URL.createObjectURL(blob);
      videoBlobMimeCache.set(normalized, mimeType);
      videoBlobMimeCache.set(blobUrl, mimeType);
      return blobUrl;
    } catch (err) {
      lastErr = err;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }
  throw lastErr || new Error('Failed to load Firestore gift chunks');
}

async function fetchGiftMediaBlobStrictly(rawUrl: string, priority: 'high' | 'low'): Promise<string> {
  const normalized = resolveGiftMediaUrl(rawUrl);
  if (!normalized) {
    throw new Error('Empty gift media URL');
  }

  // Tier 1: Permanent Cloud Firestore chunked gift media (survives restarts & works on Android APK)
  if (isFirestoreGiftMediaUrl(normalized)) {
    return fetchFirestoreGiftChunksAsBlobUrl(normalized);
  }

  // Tier 2: Direct blob: or data: URLs
  if (normalized.startsWith('blob:') || normalized.startsWith('data:')) {
    return normalized;
  }

  // Tier 3: HTTP(S) / static / /api/gift-media/* asset with automatic Railway fallback for cross-env uploads
  try {
    return await fetchHttpMediaAsBlobUrl(normalized, priority);
  } catch (primaryErr) {
    const fallbackUrl = getGiftMediaFallbackUrl(normalized);
    if (fallbackUrl && fallbackUrl !== normalized) {
      return await fetchHttpMediaAsBlobUrl(fallbackUrl, priority);
    }
    throw primaryErr;
  }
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

  const netTier = getEffectiveNetworkTier();
  // On 2G/3G/Save-Data connections, warm lightweight thumbnails only and load full-screen gift
  // animations strictly on-demand so live voice audio stays smooth and mobile data is conserved.
  gifts.forEach((g) => {
    if (g.thumbnailUrl) preloadGiftThumbnail(g.thumbnailUrl);
  });

  if (!options?.force && isLowBandwidthNetwork()) {
    return;
  }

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

  if (mediaUrls.length === 0) return;

  // On medium mobile networks, pre-warm only top 4 gifts sequentially to avoid saturating downlink
  const urlsToWarm = netTier === 'medium' ? mediaUrls.slice(0, 4) : mediaUrls;
  const concurrency = netTier === 'medium' ? 1 : 2;

  const runQueue = () => {
    let cursor = 0;

    const worker = async () => {
      while (cursor < urlsToWarm.length) {
        if (!options?.force && isLowBandwidthNetwork()) return;
        const nextUrl = urlsToWarm[cursor++];
        if (!nextUrl || videoBlobUrlCache.has(nextUrl)) continue;
        await preloadGiftVideo(nextUrl, 'low');
      }
    };

    for (let i = 0; i < Math.min(concurrency, urlsToWarm.length); i++) {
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
