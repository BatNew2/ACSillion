import { mix } from './color';
import { nightAt, roadY, xOf, type View } from './view';
import { WORLD_LENGTH_M } from '@/data/zones';

/* ---------- street lamps along the top kerb ---------- */

const LAMP_EVERY = 260;
const LAMP_FIRST = 120;
const LAMP_H = 16;

function lampList(v: View): number[] {
  const m0 = Math.max(LAMP_FIRST, Math.floor((v.camCol / v.k - 30) / LAMP_EVERY) * LAMP_EVERY + LAMP_FIRST);
  const m1 = (v.camCol + v.lw) / v.k + 30;
  const out: number[] = [];
  for (let m = m0; m <= m1 && m < WORLD_LENGTH_M; m += LAMP_EVERY) out.push(m);
  return out;
}

/** Lamp posts standing on the top kerb, each with a short arm and a lit head. */
export function drawLampPosts(ctx: CanvasRenderingContext2D, v: View): void {
  for (const m of lampList(v)) {
    const x = xOf(v, m);
    const y = roadY(v, m) - v.half; // top kerb
    const n = nightAt(m);
    ctx.fillStyle = 'rgba(5,8,12,0.4)';
    ctx.fillRect(x + 1, y - LAMP_H + 1, 3, LAMP_H);
    ctx.fillStyle = '#1B1D26';
    ctx.fillRect(x - 1, y - LAMP_H, 3, LAMP_H + 1);
    ctx.fillRect(x - 1, y - LAMP_H, 6, 1);
    ctx.fillStyle = mix('#FFE3A8', '#FFC468', n);
    ctx.fillRect(x + 3, y - LAMP_H + 1, 3, 3);
    ctx.fillStyle = '#FFF4D6';
    ctx.fillRect(x + 4, y - LAMP_H + 2, 1, 1);
  }
}
