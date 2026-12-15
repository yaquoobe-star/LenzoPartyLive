import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { GiftItem } from '../types';
import { PREMIUM_ANIMATED_GIFTS } from '../data/giftCatalog';
import { DEFAULT_BACKEND_API_ORIGIN, resolveMediaUrl } from './apiConfig';
import { getEffectiveNetworkTier } from './networkQuality';
import {
  clearDeviceAssetCache,
  getDeviceCacheStats,
  hydrateAllAssetsFromDeviceCache,
  readAssetFromDeviceCache,
  requestPersistentDeviceStorage,
  writeAssetToDeviceCache,
  type DeviceCacheStats,
} from './deviceAssetStorage';

export const FIRESTORE_GIFT_MEDIA_PREFIX = 'firestore_gift_media://';

/**
 * Dual-Tier Gift & Feature Media Cache:
 *   Tier 0 (0ms RAM): In-memory `blob:` URL map so `<video>`, `<img>`, and `SVGA.Parser`
 *                     render frame 1 immediately when Send is tapped.
 *   Tier 1 (Device Storage — IndexedDB): Persists ALL built-in & custom Admin gift animations
 *                     (WebM/MP4/SVGA/WebP/GIF/thumbnails) in Android/browser device storage
 *                     just like TikTok's automatic background feature & gift installer.
 *   Tier 2 (Network / Firestore chunks): Fetched once, persisted automatically to Device Storage.
 */
const videoBlobUrlCache = new Map<string, string>();
const videoBlobMimeCache = new Map<string, string>();
const thumbnailBlobUrlCache = new Map<string, string>();
const inFlightVideoFetches = new Map<string, Promise<string>>();
const inFlightThumbnailFetches = new Map<string, Promise<string>>();
const preloadedThumbnails = new Set<string>();

let deviceHydrationPromise: Promise<number> | null = null;
let backgroundSyncRunning = false;
let pendingGiftsForBackgroundSync: GiftItem[] = [];
let onlineListenerRegistered = false;
let featureModulesWarmed = false;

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

function registerBlobInRam(
  key: string,
  blob: Blob,
  mimeType: string,
  isThumbnail = false,
  rawAlias?: string
): string {
  const existing = isThumbnail
    ? thumbnailBlobUrlCache.get(key)
    : videoBlobUrlCache.get(key);
  if (existing) return existing;

  const blobUrl = URL.createObjectURL(blob);
  if (isThumbnail) {
    thumbnailBlobUrlCache.set(key, blobUrl);
    if (rawAlias && rawAlias !== key) thumbnailBlobUrlCache.set(rawAlias, blobUrl);
    preloadedThumbnails.add(key);
  } else {
    videoBlobUrlCache.set(key, blobUrl);
    if (mimeType) {
      videoBlobMimeCache.set(key, mimeType);
      videoBlobMimeCache.set(blobUrl, mimeType);
    }
    if (rawAlias && rawAlias !== key) {
      videoBlobUrlCache.set(rawAlias, blobUrl);
      if (mimeType) videoBlobMimeCache.set(rawAlias, mimeType);
    }
  }
  return blobUrl;
}

/**
 * Hydrates all previously installed gift animations & thumbnails from persistent Device Storage
 * into 0ms RAM Blob URLs right on app startup — ZERO network traffic needed for cached gifts!
 */
export function hydrateGiftCacheFromDeviceStorage(): Promise<number> {
  if (typeof window === 'undefined' || typeof URL === 'undefined') {
    return Promise.resolve(0);
  }
  if (deviceHydrationPromise) return deviceHydrationPromise;

  requestPersistentDeviceStorage();

  deviceHydrationPromise = hydrateAllAssetsFromDeviceCache((rec) => {
    const isThumb = rec.category === 'gift_thumbnail';
    registerBlobInRam(rec.key, rec.blob, rec.mimeType, isThumb);
  }).catch(() => 0);

  return deviceHydrationPromise;
}

/**
 * Synchronously registers a known local File/Blob in RAM cache AND persists it to Device Storage
 * (used immediately after Admin upload) so preview & first playback start at 0ms.
 */
export function primeGiftMediaCacheFromBlob(url: string, blob: Blob): string | undefined {
  if (!url || !blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return undefined;
  }
  const normalized = resolveGiftMediaUrl(url) || url.trim();
  const mime = blob.type || 'application/octet-stream';
  const blobUrl = registerBlobInRam(normalized, blob, mime, false, url);
  void writeAssetToDeviceCache({
    key: normalized,
    blob,
    mimeType: mime,
    category: 'gift_animation',
  });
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

/**
 * Synchronously returns a device-cached thumbnail `blob:` URL if ready, or the normalized URL.
 */
export function getCachedGiftThumbnailUrl(url?: string | null): string | undefined {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized) return undefined;
  return (
    thumbnailBlobUrlCache.get(normalized) ||
    (url ? thumbnailBlobUrlCache.get(url) : undefined) ||
    normalized
  );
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

async function fetchHttpMediaAsBlob(
  targetUrl: string,
  priority: 'high' | 'low'
): Promise<{ blob: Blob; mimeType: string }> {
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

  const rawBlob = await res.blob();
  if (!rawBlob || rawBlob.size === 0) {
    throw new Error(`Empty response body for gift media (${targetUrl})`);
  }

  // Sniff magic bytes on first 16 bytes for accurate MIME type
  let resolvedMime = rawBlob.type || contentType.split(';')[0] || 'application/octet-stream';
  try {
    const headerBuf = await rawBlob.slice(0, 16).arrayBuffer();
    const sniffed = detectBinaryMediaFormat(new Uint8Array(headerBuf));
    if (sniffed?.mimeType) {
      resolvedMime = sniffed.mimeType;
    }
  } catch {
    // keep header MIME
  }

  const finalBlob =
    rawBlob.type === resolvedMime ? rawBlob : new Blob([rawBlob], { type: resolvedMime });
  return { blob: finalBlob, mimeType: resolvedMime };
}

async function fetchFirestoreGiftChunksAsBlob(
  normalized: string
): Promise<{ blob: Blob; mimeType: string }> {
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
      return { blob, mimeType };
    } catch (err) {
      lastErr = err;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }
  throw lastErr || new Error('Failed to load Firestore gift chunks');
}

async function fetchGiftMediaBlobStrictly(
  rawUrl: string,
  priority: 'high' | 'low'
): Promise<{ blobUrl: string; blob?: Blob; mimeType?: string }> {
  const normalized = resolveGiftMediaUrl(rawUrl);
  if (!normalized) {
    throw new Error('Empty gift media URL');
  }

  // Tier 0.5: Check persistent Device Storage (IndexedDB) BEFORE touching network!
  const stored = await readAssetFromDeviceCache(normalized);
  if (stored && stored.blob.size > 0) {
    const blobUrl = registerBlobInRam(normalized, stored.blob, stored.mimeType, false, rawUrl);
    return { blobUrl, blob: stored.blob, mimeType: stored.mimeType };
  }

  // Tier 1: Direct blob: or data: URLs
  if (normalized.startsWith('blob:') || normalized.startsWith('data:')) {
    return { blobUrl: normalized };
  }

  // Tier 2: Permanent Cloud Firestore chunked gift media
  if (isFirestoreGiftMediaUrl(normalized)) {
    const { blob, mimeType } = await fetchFirestoreGiftChunksAsBlob(normalized);
    const blobUrl = registerBlobInRam(normalized, blob, mimeType, false, rawUrl);
    void writeAssetToDeviceCache({
      key: normalized,
      blob,
      mimeType,
      category: 'gift_animation',
    });
    return { blobUrl, blob, mimeType };
  }

  // Tier 3: HTTP(S) / static / /api/gift-media/* asset with Railway fallback
  try {
    const { blob, mimeType } = await fetchHttpMediaAsBlob(normalized, priority);
    const blobUrl = registerBlobInRam(normalized, blob, mimeType, false, rawUrl);
    void writeAssetToDeviceCache({
      key: normalized,
      blob,
      mimeType,
      category: 'gift_animation',
    });
    return { blobUrl, blob, mimeType };
  } catch (primaryErr) {
    const fallbackUrl = getGiftMediaFallbackUrl(normalized);
    if (fallbackUrl && fallbackUrl !== normalized) {
      const { blob, mimeType } = await fetchHttpMediaAsBlob(fallbackUrl, priority);
      const blobUrl = registerBlobInRam(normalized, blob, mimeType, false, rawUrl);
      void writeAssetToDeviceCache({
        key: normalized,
        blob,
        mimeType,
        category: 'gift_animation',
      });
      return { blobUrl, blob, mimeType };
    }
    throw primaryErr;
  }
}

/**
 * Resolves any gift animation URL (Device Cache, Firestore chunked, /api/gift-media/*, /assets/*, or https://*)
 * into a validated, in-memory `blob:` URL backed by persistent Device Storage.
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
    .then(({ blobUrl }) => {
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
 */
export function getInstantGiftVideoSrc(url?: string | null): string | undefined {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized) return undefined;

  const cached = videoBlobUrlCache.get(normalized) || (url ? videoBlobUrlCache.get(url) : undefined);
  if (cached) return cached;

  // Trigger high-priority check (Device Cache -> Network) without blocking
  void preloadGiftVideo(normalized, 'high');

  if (isFirestoreGiftMediaUrl(normalized)) {
    return undefined;
  }
  return normalized;
}

export function isGiftVideoCached(url?: string | null): boolean {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized) return false;
  return videoBlobUrlCache.has(normalized);
}

/**
 * Preloads a single gift animation (WebM, MP4, or SVGA) into Device Storage + RAM (deduplicated).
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
 * Preloads & persists a PNG/WebP/GIF gift thumbnail into Device Storage + RAM cache.
 */
export function preloadGiftThumbnail(url?: string | null): void {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized || typeof window === 'undefined') return;
  if (isFirestoreGiftMediaUrl(normalized)) return;
  if (thumbnailBlobUrlCache.has(normalized) || inFlightThumbnailFetches.has(normalized)) return;

  if (!preloadedThumbnails.has(normalized)) {
    preloadedThumbnails.add(normalized);
    const img = new Image();
    img.decoding = 'async';
    img.src = normalized;
  }

  if (normalized.startsWith('blob:') || normalized.startsWith('data:')) return;

  const task = (async () => {
    try {
      const stored = await readAssetFromDeviceCache(normalized);
      if (stored && stored.blob.size > 0) {
        return registerBlobInRam(normalized, stored.blob, stored.mimeType, true, url || undefined);
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return normalized;
      }
      const res = await fetch(normalized, { method: 'GET', cache: 'force-cache' });
      if (!res.ok) return normalized;
      const blob = await res.blob();
      if (!blob || blob.size === 0) return normalized;
      const mime = blob.type || 'image/png';
      const blobUrl = registerBlobInRam(normalized, blob, mime, true, url || undefined);
      void writeAssetToDeviceCache({
        key: normalized,
        blob,
        mimeType: mime,
        category: 'gift_thumbnail',
      });
      return blobUrl;
    } catch {
      return normalized;
    } finally {
      inFlightThumbnailFetches.delete(normalized);
    }
  })();

  inFlightThumbnailFetches.set(normalized, task);
}

/**
 * TikTok-Style Background Gift Installer:
 * 1) Immediately hydrates all already-cached gifts from Device Storage into RAM (0ms ready).
 * 2) Silently installs ALL remaining built-in & custom Admin gift animations + thumbnails
 *    into Device Storage in the background with adaptive network pacing (never blocks UI/voice).
 * 3) Auto-resumes if the device reconnects after being offline.
 */
export function preloadAllGiftAssets(
  gifts: GiftItem[] = PREMIUM_ANIMATED_GIFTS,
  options?: { delayMs?: number; force?: boolean }
): void {
  if (typeof window === 'undefined') return;

  // Merge new gifts into the persistent background install list
  const mergedMap = new Map<string, GiftItem>();
  for (const g of pendingGiftsForBackgroundSync) {
    if (g?.id) mergedMap.set(g.id, g);
  }
  for (const g of gifts) {
    if (g?.id) mergedMap.set(g.id, g);
  }
  pendingGiftsForBackgroundSync = Array.from(mergedMap.values());

  if (!onlineListenerRegistered) {
    onlineListenerRegistered = true;
    window.addEventListener('online', () => {
      if (pendingGiftsForBackgroundSync.length > 0 && !backgroundSyncRunning) {
        void runBackgroundGiftInstallQueue();
      }
    });
  }

  const startSync = () => {
    void hydrateGiftCacheFromDeviceStorage().then(() => {
      // Always warm lightweight thumbnails (from Device Cache or network)
      pendingGiftsForBackgroundSync.forEach((g) => {
        if (g.thumbnailUrl) preloadGiftThumbnail(g.thumbnailUrl);
      });
      if (!backgroundSyncRunning) {
        void runBackgroundGiftInstallQueue();
      }
    });
  };

  const delayMs = typeof options?.delayMs === 'number' ? options.delayMs : 300;
  if (delayMs > 0) {
    window.setTimeout(startSync, delayMs);
  } else {
    startSync();
  }
}

async function runBackgroundGiftInstallQueue(): Promise<void> {
  if (backgroundSyncRunning || typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  backgroundSyncRunning = true;
  try {
    // Re-check queue in a loop in case Super Admin catalog updates arrived while syncing
    let passCount = 0;
    while (passCount < 3) {
      passCount += 1;
      const snapshot = [...pendingGiftsForBackgroundSync];
      const mediaUrls = Array.from(
        new Set(
          snapshot
            .flatMap((g) => [g.svgaUrl, g.videoUrl])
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

      if (mediaUrls.length === 0) break;

      const netTier = getEffectiveNetworkTier();
      // Adaptive concurrency & pacing: install ALL gifts cleanly without starving voice or UI
      const concurrency = netTier === 'fast' ? 2 : 1;
      const paceMs = netTier === 'fast' ? 40 : netTier === 'medium' ? 220 : 700;

      let cursor = 0;
      const worker = async () => {
        while (cursor < mediaUrls.length) {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
          const nextUrl = mediaUrls[cursor++];
          if (!nextUrl || videoBlobUrlCache.has(nextUrl)) continue;
          await preloadGiftVideo(nextUrl, 'low');
          if (paceMs > 0) {
            await new Promise((r) => setTimeout(r, paceMs));
          }
        }
      };

      const workers = Array.from(
        { length: Math.min(concurrency, mediaUrls.length) },
        () => worker()
      );
      await Promise.all(workers);

      if (typeof navigator !== 'undefined' && navigator.onLine === false) break;
    }
  } finally {
    backgroundSyncRunning = false;
  }
}

/**
 * TikTok-Style Dynamic Feature Module Pre-Warmer:
 * Silently pre-loads lazy app feature chunks (Party Room, Live Stream, Wallet, Store, VIP/Level,
 * Messages, Profile, Rankings, Settings) into browser/WebView cache right after startup
 * so tapping any feature opens instantaneously without loading spinners.
 */
export function warmAppFeatureModules(): void {
  if (featureModulesWarmed || typeof window === 'undefined') return;
  featureModulesWarmed = true;

  const featureLoaders: Array<() => Promise<unknown>> = [
    () => import('../components/screens/PartyRoomScreen'),
    () => import('../components/screens/ActiveLiveScreen'),
    () => import('../components/screens/WalletModal'),
    () => import('../components/screens/StoreScreen'),
    () => import('../components/screens/LevelAndVIPModal'),
    () => import('../components/screens/MessagesScreen'),
    () => import('../components/screens/ProfileScreen'),
    () => import('../components/screens/RankingsScreen'),
    () => import('../components/screens/SettingsScreen'),
    () => import('../components/screens/CreatePartyRoomScreen'),
    () => import('../components/screens/CreateLiveScreen'),
  ];

  const scheduleNext = (idx: number) => {
    if (idx >= featureLoaders.length) return;
    const run = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void featureLoaders[idx]()
        .catch(() => {})
        .finally(() => {
          window.setTimeout(() => scheduleNext(idx + 1), 350);
        });
    };
    const ric = (window as any).requestIdleCallback;
    if (typeof ric === 'function') {
      ric(run, { timeout: 2000 });
    } else {
      window.setTimeout(run, 250);
    }
  };

  window.setTimeout(() => scheduleNext(0), 1400);
}

/**
 * Exposes real device cache stats and a clean reset helper for Settings -> Clear Cache.
 */
export async function getInstalledGiftCacheStats(): Promise<DeviceCacheStats> {
  return getDeviceCacheStats();
}

export async function clearInstalledGiftCache(): Promise<{
  clearedBytes: number;
  formattedFreed: string;
}> {
  // Revoke RAM blob URLs cleanly
  videoBlobUrlCache.forEach((blobUrl) => {
    if (blobUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {
        // ignore
      }
    }
  });
  thumbnailBlobUrlCache.forEach((blobUrl) => {
    if (blobUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {
        // ignore
      }
    }
  });
  videoBlobUrlCache.clear();
  videoBlobMimeCache.clear();
  thumbnailBlobUrlCache.clear();
  preloadedThumbnails.clear();
  deviceHydrationPromise = null;

  return clearDeviceAssetCache();
}
