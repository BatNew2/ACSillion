import type { View } from './view';

export interface Particle {
  /** world column (logical px, float) */
  x: number;
  /** screen row (logical px, float) */
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  kind: 'exhaust' | 'smoke' | 'dust';
}

export const MAX_PARTICLES = 90;

export function spawn(list: Particle[], p: Particle): void {
  if (list.length >= MAX_PARTICLES) list.shift();
  list.push(p);
}

export function updateParticles(list: Particle[], dt: number): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.age += dt;
    if (p.age >= p.life) {
      list.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.97;
    p.vy *= 0.98;
  }
}

const COLORS: Record<Particle['kind'], [string, string, string]> = {
  exhaust: ['#C9CCD6', '#8A90A2', '#4A5568'],
  smoke: ['#6B7080', '#3E4350', '#232632'],
  dust: ['#D9C9A6', '#A8977A', '#6E6350'],
};

/** Blocky puffs: three age stages, square pixels, checker-dithered when old. */
export function drawParticles(ctx: CanvasRenderingContext2D, v: View, list: Particle[]): void {
  for (const p of list) {
    const f = p.age / p.life;
    const stage = f < 0.34 ? 0 : f < 0.7 ? 1 : 2;
    const s = Math.max(1, Math.round(p.size * (0.6 + f * 0.9)));
    const x = Math.round(p.x - v.camCol - s / 2);
    const y = Math.round(p.y - s / 2);
    if (x < -8 || x > v.lw + 8) continue;
    ctx.fillStyle = COLORS[p.kind][stage];
    ctx.globalAlpha = stage === 2 ? 0.55 : 0.85;
    if (stage === 2 && s > 2) {
      // dithered tail: only half the pixels
      for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) if ((i + j) % 2 === 0) ctx.fillRect(x + i, y + j, 1, 1);
    } else {
      ctx.fillRect(x, y, s, s);
    }
  }
  ctx.globalAlpha = 1;
}
