import type { Zone } from '../types';
import { makePlaceholder, pixelate, type PixelSource } from '../pixelate';
import { PAL, hash2 } from './color';
import { clamp, easeOutCubic } from '../camera';
import { mAtCol, roadY, type View } from './view';
import { PLACEHOLDER_SCENE, ZONE_LEN, zoneIndexAt } from '@/data/zones';

/**
 * Full-bleed zone backgrounds.
 *
 * Each zone photo is cover-cropped and shrunk to a small offscreen canvas (about
 * 120-160 px wide), posterised, then drawn upscaled with smoothing off so the blocks
 * line up with the logical pixel grid. Every size is built once and cached.
 */

/** Target width of the final pixel grid, in photo pixels. */
export const TARGET_W = 170;
/** Coarse widths the photo resolves through on zone entry, before the final grid. */
const COARSE = [48, 64, 88];
const STEP_S = 0.15; // 4 steps, about 600 ms
const LEVELS = COARSE.length + 1;
const POSTER_LEVELS = 28;
/** Extra photo width kept off-screen so it can drift sideways, and how much of the viewport width it drifts per zone. */
const MARGIN = 0.09;
const DRIFT = 0.07;
const TRANS_S = 0.75;
const INTRO_S = 0.8;

export interface ZoneAsset {
  zone: Zone;
  index: number;
  placeholder: boolean;
  source: PixelSource;
  /** pixel-grid canvases (all gw x gh), coarse to final; null until first needed */
  levels: (HTMLCanvasElement | null)[];
  key: string;
  /** clock (s) when the zone became the current one, or null */
  enteredAt: number | null;
}

export interface BgState {
  shown: boolean;
  shownAt: number;
  cur: number;
  prev: number;
  transAt: number;
}

export function createBgState(): BgState {
  return { shown: false, shownAt: 0, cur: 0, prev: -1, transAt: -99 };
}

export function createAsset(zone: Zone, index: number): ZoneAsset {
  return {
    zone,
    index,
    placeholder: true,
    source: makePlaceholder(PLACEHOLDER_SCENE[index] ?? index, zone.palette),
    levels: Array.from({ length: LEVELS }, () => null),
    key: '',
    enteredAt: null,
  };
}

export function setPhoto(asset: ZoneAsset, img: HTMLImageElement): void {
  asset.source = img;
  asset.placeholder = false;
  asset.levels = Array.from({ length: LEVELS }, () => null);
  asset.key = '';
}

export function resetAssets(assets: ZoneAsset[], bg: BgState): void {
  for (const a of assets) a.enteredAt = null;
  bg.shown = false;
  bg.prev = -1;
  bg.transAt = -99;
}

/** Advance which zone is current; starts a pixel dissolve when the car crosses a boundary. */
export function updateBackground(
  bg: BgState,
  assets: ZoneAsset[],
  carM: number,
  title: boolean,
  now: number,
  reduced: boolean,
): void {
  if (title) {
    bg.shown = false;
    return;
  }
  const idx = zoneIndexAt(carM);
  if (!bg.shown) {
    bg.shown = true;
    bg.shownAt = reduced ? -99 : now;
    bg.cur = idx;
    bg.prev = -1;
    assets[idx].enteredAt ??= now;
    return;
  }
  if (idx !== bg.cur) {
    bg.prev = bg.cur;
    bg.cur = idx;
    bg.transAt = reduced ? -99 : now;
    assets[idx].enteredAt ??= now;
  }
}

/* ---------- geometry + caches ---------- */

interface Grid {
  /** logical px per photo pixel */
  n: number;
  gw: number;
  gh: number;
}

function gridOf(v: View): Grid {
  const n = Math.max(1, Math.round(v.lw / TARGET_W));
  return { n, gw: Math.ceil((v.lw * (1 + MARGIN)) / n), gh: Math.ceil(v.lh / n) };
}

export function posterise(c: HTMLCanvasElement): void {
  const g = c.getContext('2d');
  if (!g) return;
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const step = 255 / (POSTER_LEVELS - 1);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.round(d[i] / step) * step;
    d[i + 1] = Math.round(d[i + 1] / step) * step;
    d[i + 2] = Math.round(d[i + 2] / step) * step;
  }
  g.putImageData(img, 0, 0);
}

function levelCanvas(a: ZoneAsset, grid: Grid, i: number): HTMLCanvasElement {
  const key = `${grid.gw}x${grid.gh}`;
  if (a.key !== key) {
    a.levels = Array.from({ length: LEVELS }, () => null);
    a.key = key;
  }
  let c = a.levels[i];
  if (c) return c;
  if (i < COARSE.length && COARSE[i] < grid.gw) {
    const cw = COARSE[i];
    const small = pixelate(a.source, cw, Math.max(1, Math.round((cw * grid.gh) / grid.gw)));
    posterise(small);
    c = document.createElement('canvas');
    c.width = grid.gw;
    c.height = grid.gh;
    const g = c.getContext('2d');
    if (g) {
      g.imageSmoothingEnabled = false;
      g.drawImage(small, 0, 0, grid.gw, grid.gh);
    }
  } else {
    c = pixelate(a.source, grid.gw, grid.gh);
    posterise(c);
  }
  a.levels[i] = c;
  return c;
}

/** Current de-pixelate step: 0 (coarse) .. LEVELS-1 (final). */
function stepOf(a: ZoneAsset, now: number, reduced: boolean): number {
  if (reduced || a.enteredAt === null) return reduced ? LEVELS - 1 : 0;
  return clamp(Math.floor((now - a.enteredAt) / STEP_S), 0, LEVELS - 1);
}

/** Horizontal offset (logical px, <= 0, snapped to whole photo pixels) of a zone's photo: a slow drift as the car crosses the zone. */
function offsetX(v: View, grid: Grid, a: ZoneAsset, carM: number, reduced: boolean): number {
  const extra = grid.gw * grid.n - v.lw;
  const drift = reduced ? 0 : Math.min(extra, DRIFT * v.lw);
  const p = clamp((carM - a.zone.startM) / ZONE_LEN, 0, 1);
  const x = (extra - drift) / 2 + drift * p;
  return -Math.floor(clamp(x, 0, extra) / grid.n) * grid.n;
}

/** Blocky dissolve: a cell shows `src` once `prog` passes its threshold (a right-to-left, noisy wipe: the next zone arrives from ahead). */
function drawDissolve(
  ctx: CanvasRenderingContext2D,
  v: View,
  grid: Grid,
  src: HTMLCanvasElement,
  x0: number,
  prog: number,
): void {
  const C = grid.n * (grid.n > 1 ? 4 : 6);
  const cols = Math.ceil(v.lw / C);
  const rows = Math.ceil(v.lh / C);
  for (let r = 0; r < rows; r++) {
    const dy = r * C;
    for (let c = 0; c < cols; c++) {
      const t = 0.55 * (1 - c / cols) + 0.45 * hash2(c, r + 91);
      if (prog <= t) continue;
      const dx = c * C;
      ctx.drawImage(src, (dx - x0) / grid.n, dy / grid.n, C / grid.n, C / grid.n, dx, dy, C, C);
    }
  }
}

/** The zone photo(s) on the low-res canvas, filling the whole viewport. */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  v: View,
  bg: BgState,
  assets: ZoneAsset[],
  carM: number,
  now: number,
): void {
  if (!bg.shown) return;
  const grid = gridOf(v);
  ctx.imageSmoothingEnabled = false;
  const cur = assets[bg.cur];
  const curImg = levelCanvas(cur, grid, stepOf(cur, now, v.reduced));
  const curX = offsetX(v, grid, cur, carM, v.reduced);
  const full = (img: HTMLCanvasElement, x: number) =>
    ctx.drawImage(img, 0, 0, grid.gw, grid.gh, x, 0, grid.gw * grid.n, grid.gh * grid.n);

  const tp = clamp((now - bg.transAt) / TRANS_S, 0, 1);
  if (bg.prev >= 0 && tp < 1) {
    const prev = assets[bg.prev];
    full(levelCanvas(prev, grid, LEVELS - 1), offsetX(v, grid, prev, carM, v.reduced));
    drawDissolve(ctx, v, grid, curImg, curX, tp);
    return;
  }
  const sp = clamp((now - bg.shownAt) / INTRO_S, 0, 1);
  if (sp < 1) {
    // first reveal over the dusk title scene, already drawn beneath
    drawDissolve(ctx, v, grid, curImg, curX, sp);
    return;
  }
  full(curImg, curX);
}

/** Subtle stepped darkening behind the road so kerbs, car and markers read over any photo. */
export function drawRoadBand(ctx: CanvasRenderingContext2D, v: View): void {
  const steps: [number, number][] = [
    [v.half + 12, 0.06],
    [v.half + 8, 0.08],
    [v.half + 4, 0.14],
  ];
  for (const [half, a] of steps) {
    ctx.fillStyle = `rgba(8,10,18,${a})`;
    for (let x = 0; x < v.lw; x++) {
      const cy = roadY(v, mAtCol(v, x));
      ctx.fillRect(x, cy - half, 1, half * 2 + 8);
    }
  }
}

/** Captions and tags on the hi-res canvas, over a dark backing chip. */
export function drawBackgroundUi(
  ctx: CanvasRenderingContext2D,
  bg: BgState,
  assets: ZoneAsset[],
  font: string,
  now: number,
  W: number,
  top: number,
): void {
  if (!bg.shown) return;
  const a = assets[bg.cur];
  const since = Math.min(now - bg.transAt, now - bg.shownAt - INTRO_S * 0.4);
  const k = easeOutCubic(clamp(since / 0.45, 0, 1));
  if (k <= 0) return;
  const compact = W < 560;
  const GUT = compact ? 12 : 20;
  // stay in the free space left of the centred prompt / result stage (about 640 wide)
  const maxW = compact ? W - GUT * 2 - 56 : Math.max(180, (W - 660) / 2 - GUT - 20);
  const slide = Math.round((1 - k) * -14);

  const n = a.index + 1;
  const tag = `0${n} · ${a.zone.label}`;
  ctx.font = `14px ${font}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const tw = Math.min(maxW, ctx.measureText(tag).width);
  const ty = top;
  ctx.globalAlpha = k;
  ctx.fillStyle = 'rgba(11,13,20,0.78)';
  ctx.fillRect(GUT + slide, ty, tw + 14, 22);
  ctx.fillStyle = PAL.amber;
  ctx.fillRect(GUT + slide, ty, 3, 22);
  ctx.fillStyle = PAL.muted;
  ctx.fillText(tag, GUT + slide + 10, ty + 12, maxW);

  // two short lines (split at the comma) so the caption stays clear of the centred cards
  const comma = a.zone.caption.indexOf(', ');
  const lines = comma < 0 ? [a.zone.caption] : [a.zone.caption.slice(0, comma + 1), a.zone.caption.slice(comma + 2)];
  let size = compact ? 18 : 22;
  ctx.font = `${size}px ${font}`;
  while (size > 14 && lines.some((l) => ctx.measureText(l).width > maxW - 20)) {
    size -= 1;
    ctx.font = `${size}px ${font}`;
  }
  lines.forEach((line, i) => {
    const cw = Math.min(maxW, ctx.measureText(line).width);
    const cy = ty + 28 + i * (size + 14);
    ctx.fillStyle = 'rgba(11,13,20,0.78)';
    ctx.fillRect(GUT + slide, cy, cw + 20, size + 14);
    ctx.fillStyle = PAL.text;
    ctx.fillText(line, GUT + slide + 10, cy + (size + 14) / 2 + 1, maxW);
  });
  ctx.globalAlpha = 1;
}
