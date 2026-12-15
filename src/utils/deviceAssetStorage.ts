/**
 * Persistent Device Asset Storage (IndexedDB) for Lenzo Party
 *
 * Mirrors TikTok-style background feature & gift asset installation on Android WebView & Web:
 * - Persists gift animations (WebM, MP4, SVGA, WebP, GIF), thumbnails, and media blobs
 *   directly in the app's device storage so they survive app restarts and play at 0ms.
 * - Enforces a safe 250 MB LRU storage cap so device storage is never exhausted.
 * - Requests persistent storage (`navigator.storage.persist()`) silently so Android OS
 *   retains installed gift assets between sessions.
 * - Gracefully falls back to no-op if IndexedDB is unavailable.
 */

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

export function formatCacheBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
}

export function requestPersistentDeviceStorage(): void {
  if (persistenceRequested || typeof navigator === 'undefined') return;
  persistenceRequested = true;
  try {
    const storageApi = (navigator as any).storage;
    if (storageApi && typeof storageApi.persist === 'function') {
      void storageApi.persist().catch(() => {});
    }
  } catch {
    // Ignore storage persistence errors on unsupported browsers
  }
}

function openAssetCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('lastUsedAt', 'lastUsedAt', { unique: false });
          store.createIndex('category', 'category', { unique: false });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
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
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

export async function readAssetFromDeviceCache(
  key: string
): Promise<CachedDeviceAssetRecord | null> {
  if (!key) return null;
  const db = await openAssetCacheDb();
  if (!db) return null;

  return new Promise<CachedDeviceAssetRecord | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const rec = req.result as CachedDeviceAssetRecord | undefined;
        if (rec && rec.blob instanceof Blob && rec.blob.size > 0) {
          // Best-effort touch lastUsedAt in background if older than 1 hour
          if (Date.now() - (rec.lastUsedAt || 0) > 3600_000) {
            void touchAssetLastUsed(key);
          }
          resolve(rec);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function touchAssetLastUsed(key: string): Promise<void> {
  const db = await openAssetCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => {
      const rec = req.result as CachedDeviceAssetRecord | undefined;
      if (rec) {
        rec.lastUsedAt = Date.now();
        store.put(rec);
      }
    };
  } catch {
    // ignore touch errors
  }
}

export async function writeAssetToDeviceCache(
  record: Omit<CachedDeviceAssetRecord, 'cachedAt' | 'lastUsedAt' | 'sizeBytes'> & {
    sizeBytes?: number;
  }
): Promise<void> {
  if (!record.key || !(record.blob instanceof Blob) || record.blob.size === 0) return;
  const db = await openAssetCacheDb();
  if (!db) return;

  const now = Date.now();
  const fullRecord: CachedDeviceAssetRecord = {
    key: record.key,
    blob: record.blob,
    mimeType: record.mimeType || record.blob.type || 'application/octet-stream',
    sizeBytes: record.sizeBytes ?? record.blob.size,
    category: record.category,
    cachedAt: now,
    lastUsedAt: now,
  };

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(fullRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });

  // Periodically trim oldest entries if total size exceeds soft cap
  void enforceDeviceCacheQuota();
}

let quotaCheckRunning = false;
let writesSinceQuotaCheck = 0;

async function enforceDeviceCacheQuota(): Promise<void> {
  writesSinceQuotaCheck += 1;
  if (quotaCheckRunning || writesSinceQuotaCheck < 8) return;
  writesSinceQuotaCheck = 0;
  quotaCheckRunning = true;

  try {
    const db = await openAssetCacheDb();
    if (!db) return;

    const entries = await new Promise<Array<{ key: string; sizeBytes: number; lastUsedAt: number }>>(
      (resolve) => {
        const list: Array<{ key: string; sizeBytes: number; lastUsedAt: number }> = [];
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const cursorReq = store.openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (cursor) {
              const val = cursor.value as CachedDeviceAssetRecord;
              list.push({
                key: val.key,
                sizeBytes: Number(val.sizeBytes || val.blob?.size || 0),
                lastUsedAt: Number(val.lastUsedAt || val.cachedAt || 0),
              });
              cursor.continue();
            } else {
              resolve(list);
            }
          };
          cursorReq.onerror = () => resolve(list);
        } catch {
          resolve(list);
        }
      }
    );

    let totalBytes = entries.reduce((sum, e) => sum + e.sizeBytes, 0);
    if (totalBytes <= MAX_CACHE_BYTES) return;

    // Evict least-recently-used entries until we are at 85% of cap
    const targetBytes = Math.floor(MAX_CACHE_BYTES * 0.85);
    entries.sort((a, b) => a.lastUsedAt - b.lastUsedAt);
    const keysToDelete: string[] = [];
    for (const item of entries) {
      if (totalBytes <= targetBytes) break;
      keysToDelete.push(item.key);
      totalBytes -= item.sizeBytes;
    }

    if (keysToDelete.length > 0) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          for (const k of keysToDelete) {
            store.delete(k);
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
  } finally {
    quotaCheckRunning = false;
  }
}

/**
 * Bulk-hydrates all cached gift blobs from Device Storage into RAM on app boot
 * so every already-installed gift animation & thumbnail plays at 0ms with zero network I/O.
 */
export async function hydrateAllAssetsFromDeviceCache(
  onEntry: (record: CachedDeviceAssetRecord) => void
): Promise<number> {
  const db = await openAssetCacheDb();
  if (!db) return 0;

  return new Promise<number>((resolve) => {
    let hydratedCount = 0;
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const rec = cursor.value as CachedDeviceAssetRecord;
          if (rec && rec.key && rec.blob instanceof Blob && rec.blob.size > 0) {
            try {
              onEntry(rec);
              hydratedCount += 1;
            } catch {
              // ignore individual hydration errors
            }
          }
          cursor.continue();
        } else {
          resolve(hydratedCount);
        }
      };
      req.onerror = () => resolve(hydratedCount);
    } catch {
      resolve(hydratedCount);
    }
  });
}

export async function getDeviceCacheStats(): Promise<DeviceCacheStats> {
  const db = await openAssetCacheDb();
  if (!db) {
    return { count: 0, totalBytes: 0, formattedSize: '0.0 MB' };
  }

  return new Promise<DeviceCacheStats>((resolve) => {
    let count = 0;
    let totalBytes = 0;
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const rec = cursor.value as CachedDeviceAssetRecord;
          count += 1;
          totalBytes += Number(rec.sizeBytes || rec.blob?.size || 0);
          cursor.continue();
        } else {
          resolve({
            count,
            totalBytes,
            formattedSize: formatCacheBytes(totalBytes),
          });
        }
      };
      req.onerror = () => resolve({ count: 0, totalBytes: 0, formattedSize: '0.0 MB' });
    } catch {
      resolve({ count: 0, totalBytes: 0, formattedSize: '0.0 MB' });
    }
  });
}

export async function clearDeviceAssetCache(): Promise<{
  clearedBytes: number;
  formattedFreed: string;
}> {
  const before = await getDeviceCacheStats();
  const db = await openAssetCacheDb();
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
  return {
    clearedBytes: before.totalBytes,
    formattedFreed: before.formattedSize,
  };
}
