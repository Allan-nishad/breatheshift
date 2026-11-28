interface CacheEntry<T> {
  value: T;
  createdAt: number;
  expiresAt: number;
}

export class BoundedTtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();

  constructor(
    private readonly maxEntries = 100,
    private readonly defaultTtlMs = 15 * 60 * 1000
  ) {}

  get(key: string): { value: T; isStale: boolean } | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    const isStale = Date.now() > entry.expiresAt;
    return { value: entry.value, isStale };
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    const now = Date.now();
    this.store.set(key, {
      value,
      createdAt: now,
      expiresAt: now + ttlMs,
    });
  }

  async getOrFetch(
    key: string,
    fetcher: () => Promise<T>,
    ttlMs = this.defaultTtlMs
  ): Promise<{ value: T; cacheStatus: "hit" | "miss" }> {
    const cached = this.get(key);
    if (cached && !cached.isStale) {
      return { value: cached.value, cacheStatus: "hit" };
    }

    const existingPromise = this.inFlight.get(key);
    if (existingPromise) {
      const value = await existingPromise;
      return { value, cacheStatus: "hit" };
    }

    const promise = fetcher()
      .then((val) => {
        this.set(key, val, ttlMs);
        return val;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    const value = await promise;
    return { value, cacheStatus: "miss" };
  }

  clear(): void {
    this.store.clear();
    this.inFlight.clear();
  }

  size(): number {
    return this.store.size;
  }
}
