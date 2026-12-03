import { PAL } from './color';
import { ZONES, WORLD_LENGTH_M } from '@/data/zones';
import { roadTop, xOf, type View } from './view';

const STEP = 500;
/** how far above the road the marker lines reach, logical px */
const LINE_UP = 14;

function visibleMarkers(v: View): number[] {
  const first = Math.max(STEP, Math.ceil((v.camCol / v.k - 20) / STEP) * STEP);
  const last = (v.camCol + v.lw) / v.k + 20;
  const out: number[] = [];
  for (let m = first; m <= last && m <= WORLD_LENGTH_M; m += STEP) out.push(m);
  return out;
}

/** Vertical dashed lines crossing the road (art canvas). */
export function drawMarkerLines(ctx: CanvasRenderingContext2D, v: View, carM: number): void {
  const top = Math.max(0, roadTop(v) - LINE_UP);
  for (const m of visibleMarkers(v)) {
    const x = xOf(v, m);
    if (x < 0 || x >= v.lw) continue;
    const passed = carM >= m;
    ctx.fillStyle = passed ? 'rgba(255,181,71,0.55)' : 'rgba(237,234,227,0.34)';
    for (let y = top; y < v.lh; y += 8) ctx.fillRect(x, y, 1, 4);
  }
}

/** Marker labels, just above where each line meets the road (hi-res canvas). */
export function drawMarkerLabels(ctx: CanvasRenderingContext2D, v: View, font: string, carM: number): void {
  ctx.font = `18px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const y = (roadTop(v) - LINE_UP) * v.px - 2;
  for (const m of visibleMarkers(v)) {
    const x = xOf(v, m) * v.px;
    if (x < 30 || x > v.lw * v.px - 30) continue;
    const passed = carM >= m;
    const label = m % 1000 === 0 ? `${m / 1000}km` : `${m}m`;
    const w = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(11,13,20,0.72)';
    ctx.fillRect(x - w / 2 - 5, y - 18, w + 10, 19);
    ctx.fillStyle = passed ? PAL.amber : PAL.muted;
    ctx.fillText(label, x, y - 1);
  }
}

export interface RulerBox {
  left: number;
  right: number;
  y: number;
}

/** Thin horizontal progress track with km ticks and the YOU marker riding along it. */
export function drawRuler(ctx: CanvasRenderingContext2D, box: RulerBox, font: string, carM: number): void {
  const { left, right, y } = box;
  const w = right - left;
  const at = (m: number) => Math.round(left + (m / WORLD_LENGTH_M) * w);
  const youX = at(Math.min(carM, WORLD_LENGTH_M));

  ctx.save();
  ctx.fillStyle = 'rgba(11,13,20,0.55)';
  ctx.fillRect(left - 6, y - 5, w + 12, 11);
  ctx.fillStyle = 'rgba(237,234,227,0.18)';
  ctx.fillRect(left, y, w, 1);
  ctx.fillStyle = PAL.amber;
  ctx.fillRect(left, y, Math.max(0, youX - left), 1);
  // zone starts
  for (const z of ZONES) {
    ctx.fillStyle = carM >= z.startM ? PAL.amber : 'rgba(237,234,227,0.5)';
    ctx.fillRect(at(z.startM), y - 2, 1, 5);
  }
  // ticks every 500m, longer each km, labels every 2km
  ctx.font = `14px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let m = 0; m <= WORLD_LENGTH_M; m += 500) {
    const tx = at(m);
    const major = m % 1000 === 0;
    ctx.fillStyle = major ? 'rgba(237,234,227,0.7)' : 'rgba(237,234,227,0.35)';
    ctx.fillRect(tx, y + 1, 1, major ? 4 : 2);
    if (major && m > 0 && m % 2000 === 0 && Math.abs(tx - youX) > 40) {
      ctx.fillStyle = 'rgba(138,144,162,0.9)';
      ctx.fillText(`${m / 1000}k`, tx, y + 8);
    }
  }
  // YOU marker: amber tab under the track, arrow pointing up at the line
  ctx.font = `18px ${font}`;
  const label = '▲ YOU';
  const tw = Math.ceil(ctx.measureText(label).width);
  const bx = Math.round(Math.min(Math.max(youX - tw / 2 - 6, left - 6), right + 6 - tw - 12));
  ctx.fillStyle = PAL.amber;
  ctx.fillRect(youX - 1, y - 3, 3, 7);
  ctx.fillStyle = PAL.night;
  ctx.fillRect(bx - 2, y + 4, tw + 16, 24);
  ctx.fillStyle = PAL.amber;
  ctx.fillRect(bx, y + 6, tw + 12, 20);
  ctx.fillStyle = PAL.night;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, bx + 6, y + 17);
  ctx.restore();
}
