"use client";

type CacheEntry<T> = {
  data: T;
  timestamp: number;
};

const memoryCache = new Map<string, CacheEntry<unknown>>();
const DEFAULT_TTL_MS = 3 * 60 * 1000;

export function getCached<T>(key: string, ttlMs = DEFAULT_TTL_MS): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > ttlMs) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setCached<T>(key: string, data: T): void {
  memoryCache.set(key, { data, timestamp: Date.now() });
}

export function invalidateCache(prefixes?: string[]): void {
  if (!prefixes || prefixes.length === 0) {
    memoryCache.clear();
    return;
  }
  const keys = Array.from(memoryCache.keys());
  for (const key of keys) {
    if (prefixes.some((prefix) => key.startsWith(prefix))) {
      memoryCache.delete(key);
    }
  }
}

export async function gasFetch<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {},
  options?: {
    cacheKey?: string;
    forceRefresh?: boolean;
    ttlMs?: number;
  }
): Promise<T & { ok: boolean; error?: string; code?: string }> {
  if (options?.cacheKey && !options.forceRefresh) {
    const hit = getCached<T & { ok: boolean; error?: string }>(
      options.cacheKey,
      options.ttlMs
    );
    if (hit) return hit;
  }

  const res = await fetch("/api/gas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, payload }),
  });

  const data = (await res.json()) as T & {
    ok: boolean;
    error?: string;
    code?: string;
  };

  if (res.status === 401 && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("prms:unauthorized"));
  }

  if (!data.ok) {
    throw new Error(data.error || "Operasi gagal diproses oleh server.");
  }

  if (options?.cacheKey) {
    setCached(options.cacheKey, data);
  }

  return data;
}
