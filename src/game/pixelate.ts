import { mix } from './render/color';

export type PixelSource = HTMLImageElement | HTMLCanvasElement;

/** Panel aspect: photos are centre-cropped to 4:3. */
export const PANEL_W = 56;
export const PANEL_H = 42;

/**
 * Quietly load an image. Resolves null if the file is missing or undecodable;
 * never logs and never rejects. SSR-safe: returns null when there is no DOM.
 */
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function sizeOf(src: PixelSource): [number, number] {
  if (src instanceof HTMLImageElement) return [src.naturalWidth || src.width, src.naturalHeight || src.height];
  return [src.width, src.height];
}

/**
 * Centre-crop `src` to the output aspect (4:3 unless `hOut` is given) and shrink it to an offscreen canvas `w` wide.
 * Steps down by halves first so the few remaining pixels are true averages,
 * not aliased samples. Draw the result upscaled with smoothing disabled.
 */
export function pixelate(src: PixelSource, w: number, hOut?: number): HTMLCanvasElement {
  const h = Math.max(1, hOut ?? Math.round((w * 3) / 4));
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const g = out.getContext('2d');
  if (!g) return out;
  const [sw, sh] = sizeOf(src);
  if (!sw || !sh) return out;
  // cover crop to the output aspect, centred
  const aspect = w / h;
  let cw = sw;
  let ch = sw / aspect;
  if (ch > sh) {
    ch = sh;
    cw = sh * aspect;
  }
  const cx = (sw - cw) / 2;
  const cy = (sh - ch) / 2;

  let cur: CanvasImageSource = src;
  let sx = cx;
  let sy = cy;
  let sW = cw;
  let sH = ch;
  while (sW / 2 > w * 1.5) {
    const nw = Math.max(w, Math.floor(sW / 2));
    const nh = Math.max(h, Math.floor(sH / 2));
    const step = document.createElement('canvas');
    step.width = nw;
    step.height = nh;
    const sg = step.getContext('2d');
    if (!sg) break;
    sg.imageSmoothingEnabled = true;
    sg.imageSmoothingQuality = 'high';
    sg.drawImage(cur, sx, sy, sW, sH, 0, 0, nw, nh);
    cur = step;
    sx = 0;
    sy = 0;
    sW = nw;
    sH = nh;
  }
  // upscaling (tiny placeholders) stays blocky; downscaling is averaged
  g.imageSmoothingEnabled = sW > w;
  g.imageSmoothingQuality = 'high';
  g.drawImage(cur, sx, sy, sW, sH, 0, 0, w, h);
  return out;
}

/* ------------------------------------------------------------------ */
/* Procedural placeholders: one pixel scene per zone, 4 colours each.  */
/* ------------------------------------------------------------------ */

type Pal = [string, string, string, string];

function disc(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, col: string) {
  g.fillStyle = col;
  for (let dy = -r; dy <= r; dy++) {
    const hw = Math.floor(Math.sqrt(r * r + 0.5 - dy * dy));
    g.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1);
  }
}

function skyBands(g: CanvasRenderingContext2D, h: number, a: string, b: string, w: number) {
  const n = 6;
  for (let i = 0; i < n; i++) {
    g.fillStyle = mix(a, b, i / (n - 1));
    g.fillRect(0, Math.floor((h * i) / n), w, Math.ceil(h / n) + 1);
  }
}

function drawScene(i: number, g: CanvasRenderingContext2D, p: Pal, w: number, h: number) {
  const [bg, main, acc, dark] = p;
  const light = mix(bg, '#FFFFFF', 0.35);
  const mid = mix(main, dark, 0.45);
  const R = (x: number, y: number, rw: number, rh: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(x, y, rw, rh);
  };
  switch (i) {
    case 0: {
      // front gate: sun, pillars, arch, path
      skyBands(g, 28, dark, bg, w);
      R(0, 28, w, h - 28, main);
      disc(g, 38, 22, 7, acc);
      R(0, 24, w, 4, mid);
      R(14, 10, 7, 24, dark);
      R(35, 10, 7, 24, dark);
      R(13, 8, 9, 3, mid);
      R(34, 8, 9, 3, mid);
      R(14, 14, 28, 3, dark);
      R(24, 10, 8, 4, dark);
      R(26, 11, 4, 2, acc);
      for (let x = 0; x < 13; x += 3) R(x, 20, 1, 10, dark);
      for (let x = 44; x < w; x += 3) R(x, 20, 1, 10, dark);
      R(22, 34, 12, 8, acc);
      R(24, 34, 8, 8, light);
      break;
    }
    case 1: {
      // drop-off loop: ring road, two cars, kerb
      R(0, 0, w, h, main);
      for (let y = 0; y < h; y += 4) R(0, y, w, 1, mid);
      g.fillStyle = dark;
      for (let a = 0; a < 360; a += 2) {
        const x = Math.round(28 + Math.cos((a * Math.PI) / 180) * 21);
        const y = Math.round(21 + Math.sin((a * Math.PI) / 180) * 13);
        g.fillRect(x - 3, y - 2, 6, 4);
      }
      for (let a = 0; a < 360; a += 12) {
        const x = Math.round(28 + Math.cos((a * Math.PI) / 180) * 21);
        const y = Math.round(21 + Math.sin((a * Math.PI) / 180) * 13);
        R(x, y, 2, 1, acc);
      }
      R(18, 18, 20, 8, bg);
      R(20, 20, 16, 4, light);
      R(10, 27, 5, 3, acc);
      R(9, 26, 7, 1, dark);
      R(41, 14, 5, 3, '#D94242');
      R(40, 17, 7, 1, dark);
      R(2, 36, 52, 2, acc);
      break;
    }
    case 2: {
      // courtyard: tiles, tree, benches
      for (let y = 0; y < h; y += 6)
        for (let x = 0; x < w; x += 6) R(x, y, 6, 6, ((x + y) / 6) % 2 === 0 ? bg : light);
      R(0, 0, w, 6, main);
      disc(g, 28, 20, 11, dark);
      disc(g, 26, 18, 9, main);
      disc(g, 23, 15, 4, mix(main, '#FFFFFF', 0.3));
      R(9, 33, 14, 3, acc);
      R(9, 36, 14, 1, dark);
      R(35, 33, 14, 3, acc);
      R(35, 36, 14, 1, dark);
      break;
    }
    case 3: {
      // library: shelves of books
      R(0, 0, w, h, dark);
      for (let row = 0; row < 3; row++) {
        const y = 3 + row * 13;
        R(2, y + 9, w - 4, 3, main);
        let x = 3;
        let n = row * 7 + 1;
        while (x < w - 6) {
          const bw = 2 + (n % 3);
          const bh = 5 + ((n * 5) % 5);
          R(x, y + 9 - bh, bw, bh, n % 3 === 0 ? acc : n % 3 === 1 ? bg : mix(main, bg, 0.5));
          x += bw + (n % 4 === 0 ? 2 : 0);
          n += 1;
        }
      }
      R(0, 0, 2, h, main);
      R(w - 2, 0, 2, h, main);
      break;
    }
    case 4: {
      // canteen: windows, tables with trays
      R(0, 0, w, h, bg);
      R(0, 0, w, 12, dark);
      for (let x = 3; x < w - 6; x += 12) {
        R(x, 2, 9, 8, light);
        R(x + 4, 2, 1, 8, dark);
      }
      for (const y of [18, 31]) {
        R(4, y, w - 8, 5, main);
        R(4, y + 5, w - 8, 1, dark);
        for (let x = 8; x < w - 12; x += 11) {
          R(x, y + 1, 6, 3, acc);
          R(x + 1, y + 1, 4, 1, light);
        }
        for (let x = 6; x < w - 8; x += 11) R(x, y + 7, 3, 2, dark);
      }
      break;
    }
    case 5: {
      // sports field: stripes, lines, goal
      for (let x = 0; x < w; x += 8) R(x, 0, 8, h, (x / 8) % 2 === 0 ? main : mix(main, dark, 0.28));
      R(2, 2, w - 4, 1, acc);
      R(2, h - 3, w - 4, 1, acc);
      R(2, 2, 1, h - 4, acc);
      R(w - 3, 2, 1, h - 4, acc);
      R(w / 2, 2, 1, h - 4, acc);
      g.fillStyle = acc;
      for (let a = 0; a < 360; a += 8)
        g.fillRect(Math.round(28 + Math.cos((a * Math.PI) / 180) * 8), Math.round(21 + Math.sin((a * Math.PI) / 180) * 8), 1, 1);
      R(2, 15, 3, 12, dark);
      R(w - 5, 15, 3, 12, dark);
      R(2, 15, 2, 1, acc);
      R(26, 20, 3, 3, '#EDEAE3');
      break;
    }
    case 6: {
      // auditorium: stage, curtains, seat rows, spotlight
      R(0, 0, w, h, dark);
      R(6, 4, w - 12, 14, main);
      R(6, 18, w - 12, 3, mix(main, '#FFFFFF', 0.2));
      for (let x = 6; x < 18; x += 3) R(x, 4, 2, 14, mix(acc, dark, 0.5));
      for (let x = w - 18; x < w - 6; x += 3) R(x, 4, 2, 14, mix(acc, dark, 0.5));
      g.fillStyle = mix(acc, dark, 0.35);
      for (let y = 6; y < 18; y++) {
        const half = Math.floor((y - 6) * 0.9) + 2;
        g.fillRect(28 - half, y, half * 2, 1);
      }
      for (let r = 0; r < 4; r++)
        for (let x = 4 + (r % 2) * 3; x < w - 5; x += 6) R(x, 25 + r * 4, 4, 3, mix(bg, dark, 0.35 + r * 0.1));
      break;
    }
    default: {
      // rooftop: skyline at night, water tank, rail
      skyBands(g, h, dark, bg, w);
      for (let x = 0; x < w; x += 7) {
        const bh = 8 + ((x * 7) % 13);
        R(x, 24 - bh + 6, 6, bh + 12, dark);
        for (let y = 24 - bh + 8; y < 28; y += 3) if (((x + y) * 3) % 5 < 2) R(x + 2, y, 2, 1, acc);
      }
      R(0, 30, w, 12, main);
      R(0, 30, w, 1, mix(main, '#FFFFFF', 0.25));
      R(36, 14, 12, 9, mid);
      R(36, 14, 12, 2, main);
      R(38, 23, 1, 7, dark);
      R(46, 23, 1, 7, dark);
      R(2, 26, w - 4, 1, acc);
      for (let x = 2; x < w - 2; x += 5) R(x, 26, 1, 5, acc);
      disc(g, 12, 8, 3, '#EDEAE3');
      break;
    }
  }
  // paper-grain scatter so every placeholder reads as a "picture"
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let k = 0; k < 40; k++) g.fillRect((k * 37) % w, (k * 53) % h, 1, 1);
}

export function makePlaceholder(index: number, palette: Pal): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = PANEL_W;
  c.height = PANEL_H;
  const g = c.getContext('2d');
  if (g) {
    g.imageSmoothingEnabled = false;
    drawScene(index, g, palette, PANEL_W, PANEL_H);
  }
  return c;
}
