/**
 * Persistent Device Cache & TikTok-Style Background Gift/Feature Installer
 *
 * Self-contained service backed by IndexedDB (`lenzo_device_asset_cache_v1`) that:
 * - Persists all built-in & custom Admin gift animations (WebM, MP4, SVGA, WebP, GIF)
 *   and thumbnails directly on device storage (250 MB LRU cap) across app restarts.
 * - Hydrates cached assets into 0ms RAM Blob URLs on app boot via `primeGiftMediaCacheFromBlob`.
 * - Silently pre-warms heavy app feature chunks right after startup so every screen opens instantly.
 */

import { GiftItem } from '../types';
import { PREMIUM_ANIMATED_GIFTS } from '../data/giftCatalog';
import { getEffectiveNetworkTier } from '../utils/networkQuality';
import {
  isFirestoreGiftMediaUrl,
  preloadAllGiftAssets,
  preloadGiftVideo,
  primeGiftMediaCacheFromBlob,
  resolveGiftMediaUrl,
} from '../utils/giftMediaCache';

export type DeviceAssetCategory =
  | 'gift_animation'
  | 'gift_thumbnail'
  | 'store_asset'
  | 'feature_asset';

export interface CachedDeviceAssetRecord {
  key: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  category: DeviceAssetCategory;
  cachedAt: number;
  lastUsedAt: number;
}

export interface DeviceCacheStats {
  count: number;
  totalBytes: number;
  formattedSize: string;
}

const DB_NAME = 'lenzo_device_asset_cache_v1';
const DB_VERSION = 1;
const STORE_NAME = 'assets';
const MAX_CACHE_BYTES = 250 * 1024 * 1024; // 250 MB soft LRU cap

let dbPromise: Promise<IDBDatabase | null> | null = null;
let persistenceRequested = false;
let hydrationPromise: Promise<number> | null = null;
let backgroundSyncRunning = false;
let onlineListenerRegistered = false;
let featureModulesWarmed = false;
let pendingGiftsQueue: GiftItem[] = [];

const thumbnailBlobCache = new Map<string, string>();
const inFlightThumbFetches = new Map<string, Promise<string>>();
const installedKeysInMemory = new Set<string>();

function formatBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
}

function requestPersistentStorage(): void {
  if (persistenceRequested || typeof navigator === 'undefined') return;
  persistenceRequested = true;
  try {
    const storageApi = (navigator as any).storage;
    if (storageApi && typeof storageApi.persist === 'function') {
      void storageApi.persist().catch(() => {});
    }
  } catch {
    // ignore unsupported environments
  }
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('lastUsedAt', 'lastUsedAt', { unique: false });
          store.createIndex('category', 'category', { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          try {
            db.close();
          } catch {
            // ignore
          }
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => resolve(null);
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

async function readRecord(key: string): Promise<CachedDeviceAssetRecord | null> {
  if (!key) return null;
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise<CachedDeviceAssetRecord | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const rec = req.result as CachedDeviceAssetRecord | undefined;
        resolve(rec && rec.blob instanceof Blob && rec.blob.size > 0 ? rec : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

let writesSinceQuotaCheck = 0;
let quotaRunning = false;

async function enforceQuota(): Promise<void> {
  writesSinceQuotaCheck += 1;
  if (quotaRunning || writesSinceQuotaCheck < 8) return;
  writesSinceQuotaCheck = 0;
  quotaRunning = true;
  try {
    const db = await openCacheDb();
    if (!db) return;
    const entries = await new Promise<Array<{ key: string; sizeBytes: number; lastUsedAt: number }>>(
      (resolve) => {
        const list: Array<{ key: string; sizeBytes: number; lastUsedAt: number }> = [];
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).openCursor();
          req.onsuccess = () => {
            const cursor = req.result;
            if (cursor) {
              const v = cursor.value as CachedDeviceAssetRecord;
              list.push({
                key: v.key,
                sizeBytes: Number(v.sizeBytes || v.blob?.size || 0),
                lastUsedAt: Number(v.lastUsedAt || v.cachedAt || 0),
              });
              cursor.continue();
            } else {
              resolve(list);
            }
          };
          req.onerror = () => resolve(list);
        } catch {
          resolve(list);
        }
      }
    );
    let total = entries.reduce((sum, e) => sum + e.sizeBytes, 0);
    if (total <= MAX_CACHE_BYTES) return;
    const target = Math.floor(MAX_CACHE_BYTES * 0.85);
    entries.sort((a, b) => a.lastUsedAt - b.lastUsedAt);
    const toDelete: string[] = [];
    for (const item of entries) {
      if (total <= target) break;
      toDelete.push(item.key);
      total -= item.sizeBytes;
    }
    if (toDelete.length > 0) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          toDelete.forEach((k) => store.delete(k));
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
  } finally {
    quotaRunning = false;
  }
}

async function writeRecord(
  key: string,
  blob: Blob,
  mimeType: string,
  category: DeviceAssetCategory
): Promise<void> {
  if (!key || !(blob instanceof Blob) || blob.size === 0) return;
  const db = await openCacheDb();
  if (!db) return;
  const now = Date.now();
  const record: CachedDeviceAssetRecord = {
    key,
    blob,
    mimeType: mimeType || blob.type || 'application/octet-stream',
    sizeBytes: blob.size,
    category,
    cachedAt: now,
    lastUsedAt: now,
  };
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
  void enforceQuota();
}

/**
 * Hydrates all cached gift animations & thumbnails from persistent Device Storage into 0ms RAM Blob URLs.
 */
export function hydrateGiftCacheFromDeviceStorage(): Promise<number> {
  if (typeof window === 'undefined' || typeof URL === 'undefined') {
    return Promise.resolve(0);
  }
  if (hydrationPromise) return hydrationPromise;
  requestPersistentStorage();

  hydrationPromise = (async () => {
    const db = await openCacheDb();
    if (!db) return 0;
    return new Promise<number>((resolve) => {
      let count = 0;
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            const rec = cursor.value as CachedDeviceAssetRecord;
            if (rec && rec.key && rec.blob instanceof Blob && rec.blob.size > 0) {
              installedKeysInMemory.add(rec.key);
              if (rec.category === 'gift_thumbnail') {
                if (!thumbnailBlobCache.has(rec.key)) {
                  thumbnailBlobCache.set(rec.key, URL.createObjectURL(rec.blob));
                }
              } else {
                primeGiftMediaCacheFromBlob(rec.key, rec.blob);
              }
              count += 1;
            }
            cursor.continue();
          } else {
            resolve(count);
          }
        };
        req.onerror = () => resolve(count);
      } catch {
        resolve(count);
      }
    });
  })();

  return hydrationPromise;
}

/**
 * Returns device-cached thumbnail `blob:` URL synchronously if available, else the normalized URL.
 */
export function getCachedGiftThumbnailUrl(url?: string | null): string | undefined {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized) return undefined;
  return (
    thumbnailBlobCache.get(normalized) ||
    (url ? thumbnailBlobCache.get(url) : undefined) ||
    normalized
  );
}

function cacheGiftThumbnailToDevice(url?: string | null): void {
  const normalized = resolveGiftMediaUrl(url);
  if (!normalized || typeof window === 'undefined') return;
  if (isFirestoreGiftMediaUrl(normalized)) return;
  if (normalized.startsWith('blob:') || normalized.startsWith('data:')) return;
  if (thumbnailBlobCache.has(normalized) || inFlightThumbFetches.has(normalized)) return;

  const task = (async () => {
    try {
      const existing = await readRecord(normalized);
      if (existing) {
        const blobUrl = URL.createObjectURL(existing.blob);
        thumbnailBlobCache.set(normalized, blobUrl);
        installedKeysInMemory.add(normalized);
        return blobUrl;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return normalized;
      const res = await fetch(normalized, { method: 'GET', cache: 'force-cache' });
      if (!res.ok) return normalized;
      const blob = await res.blob();
      if (!blob || blob.size === 0) return normalized;
      const blobUrl = URL.createObjectURL(blob);
      thumbnailBlobCache.set(normalized, blobUrl);
      installedKeysInMemory.add(normalized);
      void writeRecord(normalized, blob, blob.type || 'image/png', 'gift_thumbnail');
      return blobUrl;
    } catch {
      return normalized;
    } finally {
      inFlightThumbFetches.delete(normalized);
    }
  })();

  inFlightThumbFetches.set(normalized, task);
}

async function installSingleAnimationToDevice(rawUrl: string): Promise<void> {
  const normalized = resolveGiftMediaUrl(rawUrl);
  if (!normalized || installedKeysInMemory.has(normalized)) return;
  if (normalized.startsWith('blob:') || normalized.startsWith('data:')) return;

  const stored = await readRecord(normalized);
  if (stored) {
    primeGiftMediaCacheFromBlob(normalized, stored.blob);
    installedKeysInMemory.add(normalized);
    return;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  try {
    // Load into RAM blob URL via giftMediaCache (handles Firestore chunks, /api/gift-media/*, static /assets/*)
    const blobUrl = await preloadGiftVideo(normalized, 'low');
    if (blobUrl && blobUrl.startsWith('blob:')) {
      const blobRes = await fetch(blobUrl);
      const blob = await blobRes.blob();
      if (blob && blob.size > 0) {
        await writeRecord(normalized, blob, blob.type || 'video/webm', 'gift_animation');
        installedKeysInMemory.add(normalized);
      }
    }
  } catch {
    // non-fatal background install error; will retry next session or on demand
  }
}

async function runBackgroundGiftInstaller(): Promise<void> {
  if (backgroundSyncRunning || typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  backgroundSyncRunning = true;
  try {
    let pass = 0;
    while (pass < 3) {
      pass += 1;
      const snapshot = [...pendingGiftsQueue];
      const mediaUrls = Array.from(
        new Set(
          snapshot
            .flatMap((g) => [g.svgaUrl, g.videoUrl])
            .map((u) => resolveGiftMediaUrl(u))
            .filter(
              (u): u is string =>
                typeof u === 'string' &&
                u.length > 0 &&
                !installedKeysInMemory.has(u)
            )
        )
      );

      if (mediaUrls.length === 0) break;

      const netTier = getEffectiveNetworkTier();
      const concurrency = netTier === 'fast' ? 2 : 1;
      const paceMs = netTier === 'fast' ? 40 : netTier === 'medium' ? 220 : 700;

      let cursor = 0;
      const worker = async () => {
        while (cursor < mediaUrls.length) {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
          const nextUrl = mediaUrls[cursor++];
          if (!nextUrl || installedKeysInMemory.has(nextUrl)) continue;
          await installSingleAnimationToDevice(nextUrl);
          if (paceMs > 0) {
            await new Promise((r) => setTimeout(r, paceMs));
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, mediaUrls.length) }, () => worker())
      );

      if (typeof navigator !== 'undefined' && navigator.onLine === false) break;
    }
  } finally {
    backgroundSyncRunning = false;
  }
}

/**
 * TikTok-Style Background Gift Installer:
 * Hydrates already-cached gifts from Device Storage into 0ms RAM, then silently downloads &
 * saves all remaining built-in & custom Admin gift animations + thumbnails onto Device Storage.
 */
export function installAllGiftsToDeviceCache(
  gifts: GiftItem[] = PREMIUM_ANIMATED_GIFTS,
  options?: { delayMs?: number }
): void {
  if (typeof window === 'undefined') return;

  const map = new Map<string, GiftItem>();
  for (const g of pendingGiftsQueue) {
    if (g?.id) map.set(g.id, g);
  }
  for (const g of gifts) {
    if (g?.id) map.set(g.id, g);
  }
  pendingGiftsQueue = Array.from(map.values());

  if (!onlineListenerRegistered) {
    onlineListenerRegistered = true;
    window.addEventListener('online', () => {
      if (pendingGiftsQueue.length > 0 && !backgroundSyncRunning) {
        void runBackgroundGiftInstaller();
      }
    });
  }

  const start = () => {
    void hydrateGiftCacheFromDeviceStorage().then(() => {
      pendingGiftsQueue.forEach((g) => {
        if (g.thumbnailUrl) cacheGiftThumbnailToDevice(g.thumbnailUrl);
      });
      preloadAllGiftAssets(pendingGiftsQueue, { delayMs: 0 });
      if (!backgroundSyncRunning) {
        void runBackgroundGiftInstaller();
      }
    });
  };

  const delayMs = typeof options?.delayMs === 'number' ? options.delayMs : 350;
  if (delayMs > 0) {
    window.setTimeout(start, delayMs);
  } else {
    start();
  }
}

/**
 * TikTok-Style Dynamic Feature Module Pre-Warmer:
 * Silently pre-loads heavy lazy feature chunks right after startup so opening Party Rooms,
 * Live Streams, Wallet, Store, VIP/Levels, Messages, Profile, or Rankings is instantaneous.
 */
export function warmAppFeatureModules(): void {
  if (featureModulesWarmed || typeof window === 'undefined') return;
  featureModulesWarmed = true;

  const loaders: Array<() => Promise<unknown>> = [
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
    if (idx >= loaders.length) return;
    const run = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void loaders[idx]()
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

export async function getInstalledGiftCacheStats(): Promise<DeviceCacheStats> {
  const db = await openCacheDb();
  if (!db) {
    return { count: 0, totalBytes: 0, formattedSize: '0.0 MB' };
  }
  return new Promise<DeviceCacheStats>((resolve) => {
    let count = 0;
    let totalBytes = 0;
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const rec = cursor.value as CachedDeviceAssetRecord;
          count += 1;
          totalBytes += Number(rec.sizeBytes || rec.blob?.size || 0);
          cursor.continue();
        } else {
          resolve({ count, totalBytes, formattedSize: formatBytes(totalBytes) });
        }
      };
      req.onerror = () => resolve({ count: 0, totalBytes: 0, formattedSize: '0.0 MB' });
    } catch {
      resolve({ count: 0, totalBytes: 0, formattedSize: '0.0 MB' });
    }
  });
}

export async function clearInstalledGiftCache(): Promise<{
  clearedBytes: number;
  formattedFreed: string;
}> {
  const before = await getInstalledGiftCacheStats();
  thumbnailBlobCache.forEach((blobUrl) => {
    if (blobUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {
        // ignore
      }
    }
  });
  thumbnailBlobCache.clear();
  installedKeysInMemory.clear();
  hydrationPromise = null;

  const db = await openCacheDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  return { clearedBytes: before.totalBytes, formattedFreed: before.formattedSize };
}
