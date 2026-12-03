import { hash2, mix, PAL, ramp } from './color';
import { roadTop, type View } from './view';

/* ---------- sky (pre-rendered, dithered bands) ---------- */

let skyCache: { key: string; canvas: HTMLCanvasElement } | null = null;

function buildSky(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return c;
  const BAND = 6;
  const span = Math.max(60, Math.min(h, 150));
  const col = (b: number) =>
    ramp(
      [
        [0, PAL.duskLow],
        [0.42, PAL.duskMid],
        [1, PAL.duskTop],
      ],
      Math.min(1, (b * BAND) / span),
    );
  const bands = Math.ceil(h / BAND);
  for (let b = 0; b < bands; b++) {
    // band index 0 sits at the bottom (horizon)
    const yBottom = h - b * BAND;
    const y0 = yBottom - BAND;
    g.fillStyle = col(b);
    g.fillRect(0, y0, w, BAND);
    // checker dither where the next (higher) band begins
    g.fillStyle = col(b + 1);
    for (let r = 0; r < 2; r++) {
      for (let x = (r % 2); x < w; x += 2) g.fillRect(x, y0 + r, 1, 1);
    }
  }
  // a few early stars in the dark top
  g.fillStyle = '#EDEAE3';
  for (let i = 0; i < Math.floor(w / 9); i++) {
    const sx = Math.floor(hash2(i, 7) * w);
    const sy = Math.floor(hash2(i, 13) * h * 0.4);
    if (hash2(i, 31) > 0.45) {
      g.globalAlpha = 0.35 + hash2(i, 5) * 0.45;
      g.fillRect(sx, sy, 1, 1);
    }
  }
  g.globalAlpha = 1;
  return c;
}

/* ---------- sun ---------- */

function drawSun(ctx: CanvasRenderingContext2D, cx: number, hy: number, r: number) {
  // soft dithered halo ring
  ctx.fillStyle = 'rgba(255,200,140,0.22)';
  for (let dy = -r - 5; dy <= 0; dy++) {
    const hw = Math.floor(Math.sqrt(Math.max(0, (r + 5) * (r + 5) - dy * dy)));
    for (let x = -hw; x <= hw; x++) if (((x + dy) & 1) === 0) ctx.fillRect(cx + x, hy + dy - 4, 1, 1);
  }
  for (let dy = -r; dy <= r; dy++) {
    const yy = hy - 4 + dy;
    if (yy >= hy) break;
    // retro cut stripes in the lower half
    if (dy > r * 0.15 && (dy + r) % 5 < Math.floor((dy / r) * 3)) continue;
    const hw = Math.floor(Math.sqrt(r * r - dy * dy));
    ctx.fillStyle = mix('#FFE7B8', '#FF9A66', (dy + r) / (2 * r));
    ctx.fillRect(cx - hw, yy, hw * 2, 1);
  }
}

/* ---------- clouds ---------- */

const CLOUD_A: [number, number, number, number][] = [
  [4, 0, 10, 3], [0, 3, 22, 3], [3, 6, 16, 2],
];
const CLOUD_B: [number, number, number, number][] = [
  [8, 0, 8, 2], [2, 2, 20, 3], [0, 5, 26, 3], [5, 8, 15, 2],
];

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, shape: [number, number, number, number][]) {
  const last = shape[shape.length - 1];
  for (const [dx, dy, w, h] of shape) {
    const bottom = dy === last[1];
    ctx.fillStyle = bottom ? '#B77AA0' : '#FFC8A0';
    ctx.fillRect(x + dx, y + dy, w, h);
    // lit upper edge
    if (!bottom) {
      ctx.fillStyle = '#FFE3C4';
      ctx.fillRect(x + dx, y + dy, w, 1);
    }
  }
}

/* ---------- public ---------- */

export function drawSky(ctx: CanvasRenderingContext2D, v: View): void {
  const hy = roadTop(v);
  const key = `${v.lw}x${v.lh}`;
  if (!skyCache || skyCache.key !== key) skyCache = { key, canvas: buildSky(v.lw, v.lh) };
  ctx.drawImage(skyCache.canvas, 0, hy - v.lh);
  ctx.fillStyle = '#1D3A30';
  ctx.fillRect(0, hy, v.lw, v.lh - hy);
  const sr = Math.max(12, Math.min(22, Math.floor(v.lw * 0.05)));
  drawSun(ctx, Math.round(v.lw * 0.62), hy, sr);

  // clouds: slow drift, wrap
  const span = v.lw + 60;
  const drift = v.reduced ? 0 : v.t;
  const clouds: [number, number, number, [number, number, number, number][]][] = [
    [0.1, 34, 2.2, CLOUD_A],
    [0.55, 58, 1.4, CLOUD_B],
    [0.85, 24, 1.8, CLOUD_A],
    [0.3, 80, 1.0, CLOUD_B],
  ];
  for (const [fx, up, spd, shape] of clouds) {
    const x = ((Math.round(fx * span + drift * spd) % span) + span) % span - 30;
    drawCloud(ctx, x, hy - up - 28, shape);
  }
}
