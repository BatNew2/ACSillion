export type RGB = [number, number, number];

const cache = new Map<string, RGB>();

export function hex(c: string): RGB {
  const hit = cache.get(c);
  if (hit) return hit;
  const h = c.replace('#', '');
  const v = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  const out: RGB = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  cache.set(c, out);
  return out;
}

export function rgb(c: RGB): string {
  return `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
}

export function mix(a: string, b: string, t: number): string {
  const x = hex(a);
  const y = hex(b);
  return rgb([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

/** Multi-stop ramp. stops are [t, colour] ascending. */
export function ramp(stops: [number, string][], t: number): string {
  if (t <= stops[0][0]) return mix(stops[0][1], stops[0][1], 0);
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      return mix(c0, c1, (t - t0) / (t1 - t0));
    }
  }
  const last = stops[stops.length - 1][1];
  return mix(last, last, 0);
}

/** Deterministic integer hash to [0,1). */
export function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 100000) / 100000;
}

export const PAL = {
  asphalt: '#14161C',
  night: '#0B0D14',
  text: '#EDEAE3',
  muted: '#8A90A2',
  amber: '#FFB547',
  sky: '#59C3FF',
  duskTop: '#2A2D4F',
  duskMid: '#7E5AA2',
  duskLow: '#F6A26B',
} as const;
