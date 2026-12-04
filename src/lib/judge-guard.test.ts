import { describe, expect, it } from 'vitest';
import { clientKey, createFlightGate, createRateLimiter, sameOrigin } from './judge-guard';

const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });

describe('sameOrigin', () => {
  it('matches origin or referer host to host', () => {
    expect(sameOrigin(h({ host: 'a.com', origin: 'https://a.com' }))).toBe(true);
    expect(sameOrigin(h({ host: 'a.com', referer: 'https://a.com/x' }))).toBe(true);
    expect(sameOrigin(h({ host: 'a.com', origin: 'https://evil.com' }))).toBe(false);
    expect(sameOrigin(h({ host: 'a.com', origin: 'null' }))).toBe(false);
    expect(sameOrigin(h({ host: 'a.com' }))).toBe(true);
  });
});

describe('clientKey', () => {
  it('uses the first forwarded address, else a fallback', () => {
    expect(clientKey(h({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2' }))).toBe('1.1.1.1');
    expect(clientKey(h({}))).toBe('unknown');
  });
});

describe('rate limiter', () => {
  it('allows `limit` hits per window per key, then recovers', () => {
    const rl = createRateLimiter(3, 1000);
    expect([0, 1, 2, 3].map((i) => rl.hit('a', i))).toEqual([true, true, true, false]);
    expect(rl.hit('b', 4)).toBe(true);
    expect(rl.hit('a', 1002)).toBe(true);
  });
});

describe('flight gate', () => {
  it('dedupes identical keys and caps concurrency', async () => {
    const gate = createFlightGate<number>(2);
    let calls = 0;
    let release: (n: number) => void = () => {};
    const slow = () => new Promise<number>((r) => { calls++; release = r; });
    const a = gate.run('k', slow);
    const b = gate.run('k', slow);
    expect(a).toBe(b);
    expect(calls).toBe(1);
    expect(gate.run('k2', () => Promise.resolve(2))).not.toBeNull();
    expect(gate.run('k3', () => Promise.resolve(3))).toBeNull();
    release(1);
    expect(await a).toBe(1);
    expect(gate.size()).toBeLessThanOrEqual(1);
  });
});
