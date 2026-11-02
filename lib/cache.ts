import { getDb } from "./db";

export interface CacheEntry<T = any> {
  _id: string; // The cache key
  data: T;
  updatedAt: Date;
}

// In-memory cache for ultra-fast (sub-millisecond) response
const memoryCache = (globalThis as any).__wyzMemoryCache || new Map<string, { data: any; updatedAt: number }>();
(globalThis as any).__wyzMemoryCache = memoryCache;

// Concurrency lock map: deduplicates concurrent fetch executions across simultaneous users
const ongoingFetches = (globalThis as any).__wyzOngoingFetches || new Map<string, Promise<any>>();
(globalThis as any).__wyzOngoingFetches = ongoingFetches;

const DEFAULT_TTL_HOURS = 5; // 5 hours global TTL as per specifications

/**
 * Checks if a cached timestamp is still valid according to the 5-hour TTL.
 */
export function isCacheValid(updatedAtMs: number, ttlHours = DEFAULT_TTL_HOURS): boolean {
  const now = Date.now();
  const maxAgeMs = ttlHours * 60 * 60 * 1000;
  return now - updatedAtMs < maxAgeMs;
}

/**
 * Retrieves a cached item if valid (within 5 hours). Returns null if expired or missing.
 */
export async function getCache<T>(key: string, ttlHours = DEFAULT_TTL_HOURS): Promise<T | null> {
  // 1. Verifica no cache em memória (instantâneo)
  const memEntry = memoryCache.get(key);
  if (memEntry && isCacheValid(memEntry.updatedAt, ttlHours)) {
    return memEntry.data as T;
  }

  // 2. Verifica no MongoDB com timeout de segurança
  try {
    const dbPromise = getDb();
    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
    
    const db = await Promise.race([dbPromise, timeoutPromise]);
    if (!db) return memEntry?.data || null;

    const collection = db.collection<CacheEntry<T>>("cache");
    const entry = await collection.findOne({ _id: key });

    if (!entry || !entry.updatedAt) return null;

    const entryTime = new Date(entry.updatedAt).getTime();
    if (!isCacheValid(entryTime, ttlHours)) {
      return null;
    }

    // Salva em memória para próximas chamadas instantâneas
    memoryCache.set(key, { data: entry.data, updatedAt: entryTime });

    return entry.data;
  } catch (err) {
    return memEntry?.data || null;
  }
}

/**
 * Saves or refreshes data in the cache with the current timestamp.
 */
export async function setCache<T>(key: string, data: T): Promise<void> {
  const now = new Date();
  memoryCache.set(key, { data, updatedAt: now.getTime() });

  getDb()
    .then((db) => {
      const collection = db.collection<CacheEntry<T>>("cache");
      return collection.updateOne(
        { _id: key },
        { $set: { data, updatedAt: now } },
        { upsert: true }
      );
    })
    .catch(() => {
      // Background write error caught gracefully
    });
}

/**
 * Lock Mechanism (Requirement 20 & 21):
 * When cache expires after 5 hours, only 1 request executes the update.
 * Other concurrent requests await the ongoing update or receive the previous cache if API fails.
 */
export async function getOrFetchWithLock<T>(
  key: string,
  fetchFn: () => Promise<T>,
  ttlHours = DEFAULT_TTL_HOURS
): Promise<T> {
  // 1. If valid cache exists, return immediately
  const cached = await getCache<T>(key, ttlHours);
  if (cached !== null && cached !== undefined) {
    return cached;
  }

  // 2. If another request is currently updating this key, wait for it
  if (ongoingFetches.has(key)) {
    try {
      return await ongoingFetches.get(key);
    } catch {
      // If the ongoing fetch failed, try stale memory cache fallback
      const stale = memoryCache.get(key);
      if (stale?.data) return stale.data as T;
    }
  }

  // 3. This request takes the lock and performs the fetch
  const fetchPromise = (async () => {
    try {
      const freshData = await fetchFn();
      await setCache(key, freshData);
      return freshData;
    } catch (err) {
      console.error(`[Cache Lock] Fetch failed for ${key}, falling back to stale data:`, err);
      const stale = memoryCache.get(key);
      if (stale?.data) return stale.data as T;
      throw err;
    } finally {
      ongoingFetches.delete(key);
    }
  })();

  ongoingFetches.set(key, fetchPromise);
  return fetchPromise;
}

/**
 * Deletes a single key from memory and MongoDB cache.
 */
export async function deleteCache(key: string): Promise<void> {
  memoryCache.delete(key);
  try {
    const db = await getDb();
    await db.collection<CacheEntry>("cache").deleteOne({ _id: key });
  } catch (err) {
    console.error(`[Cache Delete Error] ${key}:`, err);
  }
}

/**
 * Deletes all keys matching a regex or substring from memory and MongoDB cache.
 */
export async function clearCachePattern(pattern: string | RegExp): Promise<number> {
  const regex = typeof pattern === "string" ? new RegExp(pattern) : pattern;
  
  // Clear memory cache keys
  for (const k of Array.from(memoryCache.keys() as Iterable<string>)) {
    if (regex.test(k)) {
      memoryCache.delete(k);
    }
  }

  // Clear Mongo DB cache keys
  try {
    const db = await getDb();
    const result = await db.collection<CacheEntry>("cache").deleteMany({
      _id: { $regex: regex.source, $options: regex.flags } as any,
    });
    return result.deletedCount || 0;
  } catch (err) {
    console.error(`[Cache Clear Pattern Error] ${regex}:`, err);
    return 0;
  }
}

/**
 * Clears all cache in memory and MongoDB.
 */
export async function clearAllCache(): Promise<void> {
  memoryCache.clear();
  try {
    const db = await getDb();
    await db.collection<CacheEntry>("cache").deleteMany({});
  } catch (err) {
    console.error("[Cache Clear All Error]:", err);
  }
}


