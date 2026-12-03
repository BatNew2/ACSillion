/**
 * The road's gentle vertical wave, as a pure function of the distance m (metres).
 * Returns -1..1; the renderer scales it to a few logical pixels. Straight at the
 * start so the first stretch is calm.
 */

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const L1 = 760;
const L2 = 330;

export function roadWave(m: number): number {
  const k = smooth(0, 300, m);
  return k * (0.72 * Math.sin((m / L1) * Math.PI * 2 + 0.6) + 0.28 * Math.sin((m / L2) * Math.PI * 2 + 1.9));
}
