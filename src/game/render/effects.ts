import type { TierKey } from '@/game/types';
import { TIERS } from '@/game/tiers';
import { clamp } from '@/game/camera';
import type { View } from './view';
import { CAR_H, CAR_W, EXH_DY } from './car';

/* Tier reward effects. Everything lives in one fixed pool of struct-of-arrays particles, so nothing is
   allocated per frame. Particles are logical (art canvas) pixels; `world` ones scroll with the camera. */

const N = 420;
const RAINBOW = ['#FF5A5A', '#FF9F43', '#FFE16B', '#5FD3A8', '#5BC0FF', '#B48CFF'];
const FW_COLS = ['#F5C542', '#FF6B9D', '#5BC0FF', '#FFFFFF', '#5FD3A8', '#FF9F43'];
/* fire ramps: hot core -> yellow -> orange -> red -> dark smoke. index = particle kind */
const RAMPS: string[][] = [
  [],
  ['#FFFFFF', '#FFE16B', '#FF9F43', '#FF5A36', '#B8341F', '#3A2A2E'],
  ['#F1E4FF', '#C9A8FF', '#FF9F43', '#FF5A36', '#B8341F', '#3A2A2E'],
  ['#FFFFFF', '#FFF3B0', '#F5C542', '#FF9F43', '#FF5A36', '#4A2E26'],
  ['#FFE16B', '#FFB347', '#FF6A3D', '#B8341F'],
  ['#FFE9C8', '#FFD9A0', '#FFC46B'],
  ['#FFB347', '#E0662A', '#8A3418', '#3A2A2E'],
];
const K_FIRE = 1, K_PURPLE = 2, K_GOLD = 3, K_EMBER = 4, K_HEAT = 5, K_BURN = 6;

/* trail per tier: length in car-lengths, particles per column travelled, half-height in rows, pixel size */
const TRAIL: Partial<Record<TierKey, { len: number; d: number; h: number; size: number }>> = {
  basic: { len: 0.25, d: 0.5, h: 1.2, size: 1 },
  obvious: { len: 0.5, d: 0.9, h: 2, size: 2 },
  common: { len: 1, d: 1.2, h: 2.5, size: 2 },
  rare: { len: 2, d: 1.5, h: 3.5, size: 2 },
  deepcut: { len: 3.5, d: 1.8, h: 4.5, size: 3 },
  legend: { len: 5.5, d: 2.2, h: 6, size: 3 },
};
const FW_TIMES = [0, 0.3, 0.62, 0.95, 1.3];
const GHOSTS = 4;

export interface Fx {
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  age: Float32Array;
  life: Float32Array;
  size: Float32Array;
  grav: Float32Array;
  world: Uint8Array;
  on: Uint8Array;
  kind: Uint8Array;
  col: string[];
  head: number;
  tier: TierKey | null;
  /** 0..1 speed-line strength while the car is moving */
  lines: number;
  startAt: number;
  bannerAt: number;
  arriveAt: number;
  fwNext: number;
  sparkleUntil: number;
  shakeAt: number;
  shakeDur: number;
  shakeAmp: number;
  flashAt: number;
  flashKind: 0 | 1 | 2 | 3;
  flashCol: string;
  ringAt: number;
  ringX: number;
  ringY: number;
  ringCol: string;
  wobbleAt: number;
  acc: number;
  acc2: number;
  ghostAcc: number;
  ghostX: Float32Array;
  ghostY: Float32Array;
  ghostA: Float32Array;
  ghostT: Float32Array;
  ghostHead: number;
  rb: number;
}

export function createFx(): Fx {
  return {
    x: new Float32Array(N),
    y: new Float32Array(N),
    vx: new Float32Array(N),
    vy: new Float32Array(N),
    age: new Float32Array(N),
    life: new Float32Array(N),
    size: new Float32Array(N),
    grav: new Float32Array(N),
    world: new Uint8Array(N),
    on: new Uint8Array(N),
    kind: new Uint8Array(N),
    col: new Array<string>(N).fill('#fff'),
    head: 0,
    tier: null,
    lines: 0,
    startAt: -99,
    bannerAt: -99,
    arriveAt: -99,
    fwNext: 99,
    sparkleUntil: -99,
    shakeAt: -99,
    shakeDur: 0,
    shakeAmp: 0,
    flashAt: -99,
    flashKind: 0,
    flashCol: '#fff',
    ringAt: -99,
    ringX: 0,
    ringY: 0,
    ringCol: '#fff',
    wobbleAt: -99,
    acc: 0,
    acc2: 0,
    ghostAcc: 0,
    ghostX: new Float32Array(GHOSTS),
    ghostY: new Float32Array(GHOSTS),
    ghostA: new Float32Array(GHOSTS),
    ghostT: new Float32Array(GHOSTS).fill(-99),
    ghostHead: 0,
    rb: 0,
  };
}

/** Drop every running effect (title screen, or a new drive taking over). */
export function clearFx(fx: Fx, particles = true): void {
  if (particles) fx.on.fill(0);
  fx.tier = null;
  fx.lines = 0;
  fx.bannerAt = -99;
  fx.arriveAt = -99;
  fx.fwNext = 99;
  fx.sparkleUntil = -99;
  fx.shakeAt = -99;
  fx.flashAt = -99;
  fx.ringAt = -99;
  fx.wobbleAt = -99;
  fx.ghostT.fill(-99);
}

function emit(
  fx: Fx,
  world: boolean,
  x: number,
  y: number,
  vx: number,
  vy: number,
  life: number,
  size: number,
  col: string,
  grav = 0,
  kind = 0,
): void {
  const i = fx.head;
  fx.head = (i + 1) % N;
  fx.on[i] = 1;
  fx.world[i] = world ? 1 : 0;
  fx.x[i] = x;
  fx.y[i] = y;
  fx.vx[i] = vx;
  fx.vy[i] = vy;
  fx.age[i] = 0;
  fx.life[i] = life;
  fx.size[i] = size;
  fx.grav[i] = grav;
  fx.col[i] = col;
  fx.kind[i] = kind;
}

const rnd = () => Math.random();
const spread = (a: number) => (rnd() * 2 - 1) * a;

export interface CarPos {
  /** world column and screen row of the car centre */
  col: number;
  row: number;
}

/** A turn was accepted (or timed out): the drive is starting. */
export function fxStart(fx: Fx, tier: TierKey, now: number, reduced: boolean, car: CarPos): void {
  clearFx(fx, false);
  fx.tier = tier;
  fx.startAt = now;
  const color = TIERS[tier].color;
  if (reduced) {
    // static highlight only
    if (tier === 'rare' || tier === 'deepcut' || tier === 'legend') {
      fx.flashAt = now;
      fx.flashKind = 3;
      fx.flashCol = color;
    }
    return;
  }
  const ex = car.col - CAR_W / 2 - 1;
  if (tier === 'miss') {
    fx.wobbleAt = now;
    for (let i = 0; i < 7; i++) emit(fx, true, ex + spread(1), car.row + EXH_DY + spread(1), -3 - rnd() * 5, -3 - rnd() * 3, 0.9, 3, '#8A90A2', -2);
    return;
  }
  if (tier === 'basic' || tier === 'obvious') {
    for (let i = 0; i < 6; i++) emit(fx, true, ex + 2 + spread(2), car.row + EXH_DY + 3 + spread(1), -4 - rnd() * 6, -2 - rnd() * 2, 0.7, 3, '#D9C9A6', -1);
  }
  if (tier === 'obvious') {
    for (let i = 0; i < 8; i++) emit(fx, true, ex, car.row + EXH_DY, -12 - rnd() * 14, -8 - rnd() * 10, 0.45, 1, i % 2 ? '#F08A4B' : '#FFD36B', 40);
  }
  if (tier === 'rare') {
    fx.flashAt = now;
    fx.flashKind = 2;
    fx.flashCol = color;
  }
  if (tier === 'legend') {
    fx.flashAt = now;
    fx.flashKind = 1;
    fx.flashCol = '#F5C542';
    fx.bannerAt = now + 0.45;
  }
}

/** The car has stopped at its new distance. */
export function fxArrive(fx: Fx, tier: TierKey, now: number, reduced: boolean, car: CarPos, v: View): void {
  fx.arriveAt = now;
  fx.lines = 0;
  if (reduced || tier === 'miss' || tier === 'basic' || tier === 'obvious') return;
  const sx = car.col - v.camCol;
  const color = TIERS[tier].color;
  const count = tier === 'common' ? 14 : tier === 'rare' ? 28 : tier === 'deepcut' ? 38 : 64;
  for (let i = 0; i < count; i++) {
    const c = tier === 'legend' ? RAINBOW[i % RAINBOW.length] : i % 3 === 0 ? '#FFFFFF' : color;
    const a = -Math.PI / 2 + spread(tier === 'legend' ? 1.3 : 1);
    const sp = 18 + rnd() * (tier === 'common' ? 14 : 26);
    emit(fx, false, sx + spread(4), car.row - 8, Math.cos(a) * sp, Math.sin(a) * sp, 0.9 + rnd() * 0.5, 2, c, 42);
  }
  if (tier === 'rare' || tier === 'deepcut' || tier === 'legend') {
    fx.shakeAt = now;
    fx.shakeDur = tier === 'rare' ? 0.2 : tier === 'deepcut' ? 0.3 : 0.4;
    fx.shakeAmp = tier === 'rare' ? 4 : tier === 'deepcut' ? 7 : 9;
  }
  if (tier === 'deepcut' || tier === 'legend') {
    fx.ringAt = now;
    fx.ringX = sx;
    fx.ringY = car.row;
    fx.ringCol = tier === 'legend' ? '#F5C542' : color;
  }
  if (tier === 'legend') {
    fx.fwNext = 0;
    fx.sparkleUntil = now + 2;
  }
}

/** Continuous effects + particle integration. */
export function fxUpdate(fx: Fx, dt: number, now: number, v: View, car: CarPos, moving: boolean, speed: number, reduced: boolean): void {
  if (reduced) return;
  const t = fx.tier;
  const ex = car.col - CAR_W / 2 - 1;
  fx.lines = clamp(fx.lines + ((moving && t && t !== 'basic' && t !== 'obvious' && t !== 'miss' ? 1 : 0) - fx.lines) * Math.min(1, dt * 8), 0, 1);
  if (moving && t) {
    const cfg = TRAIL[t];
    if (cfg) {
      // fire streams out of the exhaust and is left behind in world space, so it forms a trail
      const moved = v.k * speed * dt;
      fx.acc += moved * cfg.d;
      const n = Math.min(60, Math.floor(fx.acc));
      fx.acc -= Math.floor(fx.acc);
      const life = clamp((cfg.len * CAR_W) / Math.max(30, v.k * speed), 0.12, 1.5);
      const row = car.row + EXH_DY;
      for (let j = 0; j < n; j++) {
        const x = ex - rnd() * moved;
        const off = (rnd() + rnd() - 1) * cfg.h;
        const core = Math.abs(off) < cfg.h * 0.4;
        const kind = t === 'legend' && core ? K_GOLD : t === 'deepcut' && core ? K_PURPLE : K_FIRE;
        emit(fx, true, x, row + off, spread(1.5), -2 - rnd() * 3, life * (0.75 + rnd() * 0.5), cfg.size, '', -3, kind);
        if (cfg.len >= 2 && rnd() < (t === 'rare' ? 0.15 : t === 'deepcut' ? 0.25 : 0.4)) {
          emit(fx, true, x, row + off - 1, -4 - rnd() * 6, -14 - rnd() * 14, 0.5 + rnd() * 0.5, 1, '', -6, K_EMBER);
        }
        if (cfg.len >= 3.5 && rnd() < 0.12) emit(fx, true, x, row - cfg.h - 2, spread(3), -6 - rnd() * 4, 0.55, 1, '', 0, K_HEAT);
        if (t === 'legend') {
          // fire core, rainbow edge
          if (rnd() < 0.35) {
            emit(fx, true, x, row + (rnd() < 0.5 ? -1 : 1) * (cfg.h + 1), 0, 0, life, 2, RAINBOW[fx.rb], 0);
            fx.rb = (fx.rb + 1) % RAINBOW.length;
          }
          if (rnd() < 0.45) emit(fx, true, x, car.row + CAR_H / 2 - 1, 0, 0, 1.5, 3, '', 0, K_BURN);
        }
      }
    }
    if (t === 'deepcut') {
      fx.ghostAcc += dt;
      if (fx.ghostAcc >= 0.055) {
        fx.ghostAcc = 0;
        const g = fx.ghostHead;
        fx.ghostHead = (g + 1) % GHOSTS;
        fx.ghostX[g] = car.col;
        fx.ghostY[g] = car.row;
        fx.ghostT[g] = now;
      }
    }
  }
  if (now < fx.sparkleUntil) {
    if (Math.random() < dt * 34) emit(fx, false, rnd() * v.lw, -2, spread(2), 10 + rnd() * 10, 1.1, 1, rnd() < 0.5 ? '#FFFFFF' : '#F5C542');
  }
  while (fx.fwNext < FW_TIMES.length && now >= fx.arriveAt + FW_TIMES[fx.fwNext]) {
    const cx = v.lw * (0.15 + rnd() * 0.7);
    const cy = v.lh * (0.12 + rnd() * 0.3);
    const base = fx.fwNext;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const sp = 14 + (i % 2) * 8;
      emit(fx, false, cx, cy, Math.cos(a) * sp, Math.sin(a) * sp, 0.9 + rnd() * 0.4, 2, i % 5 === 0 ? '#FFFFFF' : FW_COLS[(base + (i % 2)) % FW_COLS.length], 12);
    }
    fx.fwNext++;
  }
  for (let i = 0; i < N; i++) {
    if (!fx.on[i]) continue;
    fx.age[i] += dt;
    if (fx.age[i] >= fx.life[i]) {
      fx.on[i] = 0;
      continue;
    }
    fx.vy[i] += fx.grav[i] * dt;
    fx.x[i] += fx.vx[i] * dt;
    fx.y[i] += fx.vy[i] * dt;
  }
}

export function fxDrawArt(ctx: CanvasRenderingContext2D, v: View, fx: Fx, now: number, font: string, reduced: boolean): void {
  if (reduced) return;
  // speed lines streak past the photo while the car is moving
  if (fx.lines > 0.05 && fx.tier) {
    const n = fx.tier === 'common' ? 6 : fx.tier === 'rare' ? 10 : fx.tier === 'deepcut' ? 14 : 18;
    const top = v.lh * 0.14;
    const span = Math.max(10, v.roadCy - v.half - top - 4);
    ctx.fillStyle = fx.tier === 'legend' ? '#FFF3B0' : '#FFFFFF';
    ctx.globalAlpha = 0.34 * fx.lines;
    for (let i = 0; i < n; i++) {
      const h = (i * 0.6180339) % 1;
      const len = 10 + ((i * 7) % 5) * 5;
      const sp = 150 + ((i * 13) % 7) * 30;
      const x = v.lw - ((now * sp + h * 997) % (v.lw + len + 20)) + 10;
      ctx.fillRect(Math.round(x), Math.round(top + ((i * 0.7548776) % 1) * span), len, 1);
    }
    ctx.globalAlpha = 1;
  }
  // particles
  const tick = (now * 16) | 0;
  for (let i = 0; i < N; i++) {
    if (!fx.on[i]) continue;
    const f = fx.age[i] / fx.life[i];
    const kind = fx.kind[i];
    let s = Math.max(1, Math.round(fx.size[i]));
    let color = fx.col[i];
    let alpha = f > 0.6 ? clamp((1 - f) / 0.4, 0, 1) : 1;
    let w = 0;
    if (kind === K_BURN) {
      color = RAMPS[kind][Math.min(3, (f * 4) | 0)];
      alpha = 0.6 * (1 - f);
      w = 6;
      s = 2;
    } else if (kind === K_HEAT) {
      color = RAMPS[kind][(i + tick) % 3];
      alpha = 0.35 * (1 - f);
    } else if (kind > 0) {
      const ramp = RAMPS[kind];
      const flick = (i * 13 + tick) % 5 === 0 ? 0.8 : 0;
      color = ramp[clamp(Math.floor(f * ramp.length - flick), 0, ramp.length - 1)];
      if (kind !== K_EMBER) {
        s = Math.max(1, Math.round(s * (1 - f * 0.45)));
        alpha = f > 0.7 ? clamp((1 - f) / 0.3, 0, 1) : 1;
      }
    }
    const x = Math.round(fx.x[i] - (fx.world[i] ? v.camCol : 0) - (w || s) / 2);
    if (x < -8 || x > v.lw + 8) continue;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x, Math.round(fx.y[i] - s / 2), w || s, s);
  }
  ctx.globalAlpha = 1;
  // shockwave ring
  const rt = now - fx.ringAt;
  if (rt >= 0 && rt < 0.8) {
    const r = 4 + rt * v.lw * 0.7;
    ctx.fillStyle = fx.ringCol;
    ctx.globalAlpha = 1 - rt / 0.8;
    const steps = Math.min(120, Math.max(24, Math.round(r * 1.2)));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      ctx.fillRect(Math.round(fx.ringX + Math.cos(a) * r), Math.round(fx.ringY + Math.sin(a) * r * 0.6), 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // giant banner crossing the screen (legend)
  const bt = now - fx.bannerAt;
  if (bt >= 0 && bt < 1.7) {
    const size = clamp(Math.round(v.lw * 0.07), 12, 22);
    ctx.font = `bold ${size}px ${font}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const text = TIERS.legend.label;
    const w = ctx.measureText(text).width;
    const x = Math.round(v.lw + 6 - (bt / 1.7) * (v.lw + w + 12));
    const y = Math.round(v.lh * 0.4);
    ctx.fillStyle = '#10121A';
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [2, 2]]) ctx.fillText(text, x + dx, y + dy);
    ctx.fillStyle = '#F5C542';
    ctx.fillText(text, x, y);
  }
}

/** Afterimages of the car (deepcut). Returns how many were drawn via the callback. */
export function fxGhosts(fx: Fx, now: number, draw: (col: number, row: number, alpha: number) => void): void {
  for (let g = 0; g < GHOSTS; g++) {
    const a = 1 - (now - fx.ghostT[g]) / 0.3;
    if (a > 0) draw(fx.ghostX[g], fx.ghostY[g], a * 0.3);
  }
}

/** Full-viewport flashes, drawn on the hi-res layer beneath the DOM cards. */
export function fxDrawUi(ctx: CanvasRenderingContext2D, fx: Fx, now: number, W: number, H: number): void {
  const t = now - fx.flashAt;
  if (fx.flashKind === 0 || t < 0) return;
  if (fx.flashKind === 1 && t < 0.45) {
    ctx.fillStyle = fx.flashCol;
    ctx.globalAlpha = 0.6 * (1 - t / 0.45) ** 2;
    ctx.fillRect(0, 0, W, H);
  } else if (fx.flashKind === 2 && t < 0.4) {
    const a = 1 - t / 0.4;
    ctx.fillStyle = fx.flashCol;
    for (let i = 0; i < 8; i++) {
      ctx.globalAlpha = 0.45 * a * (1 - i / 8);
      const s = i * 8;
      ctx.fillRect(0, s, W, 8);
      ctx.fillRect(0, H - s - 8, W, 8);
      ctx.fillRect(s, 0, 8, H);
      ctx.fillRect(W - s - 8, 0, 8, H);
    }
  } else if (fx.flashKind === 3 && t < 0.7) {
    // reduced motion: a still coloured frame, no movement
    ctx.fillStyle = fx.flashCol;
    ctx.globalAlpha = 0.4;
    ctx.fillRect(0, 0, W, 8);
    ctx.fillRect(0, H - 8, W, 8);
    ctx.fillRect(0, 0, 8, H);
    ctx.fillRect(W - 8, 0, 8, H);
  }
  ctx.globalAlpha = 1;
}

/** Whole-scene shake offset in css px (integers). */
export function fxShake(fx: Fx, now: number, out: { x: number; y: number }): boolean {
  const t = now - fx.shakeAt;
  if (t < 0 || t >= fx.shakeDur) {
    out.x = 0;
    out.y = 0;
    return false;
  }
  const a = fx.shakeAmp * (1 - t / fx.shakeDur);
  out.x = Math.round(spread(a));
  out.y = Math.round(spread(a));
  return true;
}

/** Extra scale on the answer sign: a soft pop for basic, a repeating pulse for deepcut and legend. */
export function signPulse(tier: TierKey | null, age: number): number {
  if (tier === 'basic') return 0.1 * Math.max(0, 1 - age / 0.4);
  if ((tier === 'deepcut' || tier === 'legend') && age < 1.8) return 0.08 * Math.abs(Math.sin(age * 7)) * (1 - age / 1.8);
  return 0;
}
