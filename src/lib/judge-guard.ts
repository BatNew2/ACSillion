/** Pure helpers that keep /api/judge from being a free Claude proxy: origin check, per-client rate limit, in-flight cap + dedupe. */

export function sameOrigin(headers: { get(name: string): string | null }): boolean {
  const host = headers.get('host');
  const source = headers.get('origin') ?? headers.get('referer');
  if (!source) return true; // non-browser or privacy-stripped: the rate limit still applies
  if (!host) return false;
  try {
    return new URL(source).host === host;
  } catch {
    return false;
  }
}

export function clientKey(headers: { get(name: string): string | null }): string {
  const fwd = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return fwd || headers.get('x-real-ip')?.trim() || 'unknown';
}

export interface RateLimiter {
  /** true when the request is allowed (and counted) */
  hit(key: string, now?: number): boolean;
}

export function createRateLimiter(limit: number, windowMs: number, maxKeys = 5000): RateLimiter {
  const hits = new Map<string, number[]>();
  return {
    hit(key, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.delete(key);
      hits.set(key, recent);
      if (hits.size > maxKeys) hits.delete(hits.keys().next().value as string);
      return true;
    },
  };
}

export type Run<T> = () => Promise<T>;

/** Shares one promise between identical in-flight keys; refuses new keys past `max` concurrent runs (returns null). */
export function createFlightGate<T>(max: number) {
  const flying = new Map<string, Promise<T>>();
  return {
    size: () => flying.size,
    run(key: string, fn: Run<T>): Promise<T> | null {
      const existing = flying.get(key);
      if (existing) return existing;
      if (flying.size >= max) return null;
      const p = fn().finally(() => flying.delete(key));
      flying.set(key, p);
      return p;
    },
  };
}
