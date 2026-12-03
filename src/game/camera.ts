export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t: number): number => t * t * t;
export const easeOutBack = (t: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Frame-rate independent exponential approach. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/** Seconds for a drive of `distanceM` metres: 1.2 s (small) to 2.2 s (1000m+). */
export function driveDuration(distanceM: number, reduced: boolean): number {
  const f = clamp(distanceM / 1000, 0, 1);
  return reduced ? 0.3 + 0.3 * f : 1.2 + 1.0 * f;
}

/** Length in ms of the stalled sputter before a 0m drive resolves. */
export function stallDuration(reduced: boolean): number {
  return reduced ? 450 : 900;
}

/** Where the car sits horizontally (fraction of viewport width): about a third in while driving. */
export function carScreenFraction(title: boolean): number {
  return title ? 0.16 : 0.32;
}
