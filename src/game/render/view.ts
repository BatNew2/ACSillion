import { roadWave } from '../road';
import { WORLD_LENGTH_M } from '@/data/zones';

/** Per-frame render parameters shared by all draw modules. */
export interface View {
  /** low-res canvas size in logical pixels */
  lw: number;
  lh: number;
  /** css pixels per logical pixel */
  px: number;
  /** logical pixels per metre */
  k: number;
  /** first visible world column (rounded logical px) */
  camCol: number;
  /** seconds, animation clock */
  t: number;
  reduced: boolean;
  /** 0 = dusk, 1 = deep night, from camera centre */
  night: number;
  /** road geometry (logical px): centre line of the unwaved road, half width incl. kerbs, wave amplitude */
  roadCy: number;
  half: number;
  amp: number;
}

/** Metres visible across the viewport. */
export const WORLD_VIEW_M = 1000;

export interface RoadLayout {
  half: number;
  amp: number;
  cy: number;
}

/** Road band along the bottom, about a fifth of the viewport height. */
export function roadLayout(lh: number): RoadLayout {
  const half = Math.min(26, Math.max(15, Math.round(lh * 0.1)));
  const amp = Math.max(3, Math.round(half * 0.35));
  return { half, amp, cy: lh - half - amp - 3 };
}

export const colOf = (v: View, m: number): number => Math.round(m * v.k);
export const xOf = (v: View, m: number): number => Math.round(m * v.k) - v.camCol;
export const mAtCol = (v: View, x: number): number => (v.camCol + x) / v.k;
/** Road centre row at distance m (logical px, float). */
export const roadYf = (v: View, m: number): number => v.roadCy + v.amp * roadWave(m);
export const roadY = (v: View, m: number): number => Math.round(roadYf(v, m));
/** Heading (radians, positive leans toward +y, i.e. downhill on screen) at distance m. */
export function roadAngleAt(v: View, m: number): number {
  const e = 2;
  return Math.atan((roadYf(v, m + e) - roadYf(v, m - e)) / (2 * e * v.k));
}
/** Top row of the road band at its highest point. */
export const roadTop = (v: View): number => v.roadCy - v.amp - v.half;

/** Night factor along the world, 0 at the gate, ~1 by the last zones. */
export function nightAt(m: number): number {
  const t = Math.min(1, Math.max(0, (m - 200) / (WORLD_LENGTH_M * 0.85 - 200)));
  return t * t * (3 - 2 * t);
}
