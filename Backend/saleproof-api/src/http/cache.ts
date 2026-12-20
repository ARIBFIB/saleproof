// A very small memory cache for what saleproof-client reads (shops, data sets, live site settings).
// - An entry lives for a few seconds, so many visitors cost one database read instead of hundreds.
// - Visitors who ask at the same moment share one database read.
// - Any change made through the API calls clear(), so an edit shows up at once, not after the time runs out.
// - "big" entries (whole data sets) have their own, smaller limit so memory stays small.
// It lives inside one server process. With several processes, an edit can take up to the cache time to show on the others.

export type PublicCache = {
  get<T>(key: string, load: () => Promise<T>, big?: boolean): Promise<T>;
  clear(): void;
  size(): number;
};

export type CacheOptions = { seconds: number; max?: number; maxBig?: number; now?: () => number };

type Entry = { value: unknown; until: number };

export function createPublicCache(opts: CacheOptions): PublicCache {
  const ttl = Math.max(0, opts.seconds) * 1000;
  const max = opts.max ?? 500;
  const maxBig = opts.maxBig ?? 20;
  const now = opts.now ?? Date.now;
  const small = new Map<string, Entry>();
  const large = new Map<string, Entry>();
  const pending = new Map<string, Promise<unknown>>();
  // Goes up on every clear(), so an answer that was still being read before a change is not kept.
  let generation = 0;

  function get<T>(key: string, load: () => Promise<T>, big = false): Promise<T> {
    if (ttl <= 0) return load();
    const store = big ? large : small;
    const hit = store.get(key);
    if (hit) {
      if (hit.until > now()) {
        store.delete(key);
        store.set(key, hit); // the most recently used entry goes last
        return Promise.resolve(hit.value as T);
      }
      store.delete(key);
    }
    const waiting = pending.get(key);
    if (waiting) return waiting as Promise<T>;
    const startedIn = generation;
    const p: Promise<T> = (async () => load())()
      .then((value) => {
        if (startedIn === generation) {
          store.set(key, { value, until: now() + ttl });
          const limit = big ? maxBig : max;
          while (store.size > limit) {
            const oldest = store.keys().next().value;
            if (oldest === undefined) break;
            store.delete(oldest);
          }
        }
        return value;
      })
      .finally(() => {
        if (pending.get(key) === p) pending.delete(key);
      });
    pending.set(key, p);
    return p;
  }

  function clear(): void {
    generation++;
    small.clear();
    large.clear();
    pending.clear();
  }

  return { get, clear, size: () => small.size + large.size };
}