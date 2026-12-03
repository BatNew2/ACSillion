import { PAL } from './color';
import { easeOutBack, clamp } from '../camera';

/* ---------- sprite: 46x22, low sports coupe, side view, nose pointing right ---------- */

export const CAR_W = 46;
export const CAR_H = 22;
/** exhaust / tail-pipe offset below the sprite centre (logical px) */
export const EXH_DY = 4;

/** wheel centres (sprite px) */
const WHEELS = [10, 35] as const;
const WHEEL_Y = 16;

/** half-widths of a filled disc, indexed by |dy| */
const discSpan = (r: number): number[] => Array.from({ length: r + 1 }, (_, dy) => Math.floor(Math.sqrt(r * r + 1 - dy * dy)));
const TYRE = discSpan(5);
const RIM = discSpan(3);
const HUB = discSpan(2);

function disc(g: CanvasRenderingContext2D, cx: number, cy: number, span: number[], col: string): void {
  g.fillStyle = col;
  for (let dy = -(span.length - 1); dy < span.length; dy++) {
    const hw = span[Math.abs(dy)];
    g.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1);
  }
}

/** big alloy wheel: tyre, silver rim, dark well with five spokes that turn with `spin` */
function paintWheel(g: CanvasRenderingContext2D, cx: number, cy: number, spin: number): void {
  disc(g, cx, cy, TYRE, '#0E0F14');
  disc(g, cx, cy, RIM, '#F0C020');
  disc(g, cx, cy, HUB, '#2A2D3A');
  g.fillStyle = '#FFE680';
  const a0 = spin * 0.5;
  for (let k = 0; k < 5; k++) {
    const a = a0 + (k * Math.PI * 2) / 5;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    g.fillRect(cx + Math.round(c), cy + Math.round(sn), 1, 1);
    g.fillRect(cx + Math.round(c * 2), cy + Math.round(sn * 2), 1, 1);
  }
  g.fillStyle = '#D01830';
  g.fillRect(cx, cy, 1, 1);
}

let sprite: HTMLCanvasElement | null = null;

/* silhouette rows: [y, x0, x1] (inclusive) */
const SIL: [number, number, number][] = [
  [3, 18, 27], [4, 16, 29], [5, 14, 31], [6, 12, 33], [7, 10, 35], [8, 8, 38], [9, 5, 41],
  [10, 2, 44], [11, 1, 45], [12, 1, 45], [13, 1, 45], [14, 1, 45], [15, 1, 45], [16, 1, 45], [17, 2, 44],
];
const GLASS_ROWS: [number, number, number][] = [[4, 19, 27], [5, 17, 29], [6, 15, 31], [7, 13, 33], [8, 11, 35]];

function buildSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = CAR_W;
  c.height = CAR_H;
  const g = c.getContext('2d');
  if (!g) return c;
  const r = (x: number, y: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  /* ACS crest livery, sampled from public/acs-crest.png: royal blue, red, gold */
  const OUT = '#04142E';
  const RED = '#0C4590'; // body blue
  const HI = '#2F82DA';
  const LO = '#073066';
  const DK = '#041E42';
  const STRIPE = '#D01830';
  const GOLD = '#F0C020';
  const GLASS = '#1F2D48';
  // outline, then body fill
  for (const [y, x0, x1] of SIL) r(x0, y, x1 - x0 + 1, 1, OUT);
  for (const [y, x0, x1] of SIL) if (y > 3 && y < 17) r(x0 + 1, y, x1 - x0 - 1, 1, RED);
  // shading: rim light along the hood and roof, glossy band, dark lower flank
  r(21, 4, 6, 1, HI);
  r(6, 10, 18, 1, HI);
  r(24, 10, 20, 1, STRIPE);
  r(8, 11, 30, 1, '#6FB0F0');
  r(40, 11, 3, 1, HI);
  r(2, 15, 43, 1, LO);
  r(3, 16, 41, 1, DK);
  // two-tone racing stripe along the flank
  r(2, 13, 43, 1, STRIPE);
  r(2, 14, 43, 1, GOLD);
  // gold door emblem
  r(16, 10, 3, 3, GOLD);
  r(17, 11, 1, 1, STRIPE);
  // tinted glass with a B pillar, plus glints
  for (const [y, x0, x1] of GLASS_ROWS) r(x0, y, x1 - x0 + 1, 1, GLASS);
  r(22, 4, 2, 5, RED);
  r(22, 4, 2, 1, HI);
  r(27, 5, 1, 1, '#9BE3FF');
  r(26, 6, 1, 1, '#7FD0F0');
  r(25, 7, 1, 1, '#5BA8D8');
  r(19, 5, 1, 1, '#4B6A94');
  // door seam, handle, side mirror
  r(22, 9, 1, 6, LO);
  r(26, 11, 3, 1, '#C9CCD6');
  r(34, 8, 2, 1, DK);
  // wheel arches
  for (const wx of WHEELS) {
    r(wx - 3, 11, 7, 1, '#12141A');
    r(wx - 4, 12, 9, 1, '#12141A');
    r(wx - 5, 13, 11, 4, '#12141A');
  }
  // rear wing on posts
  r(2, 6, 2, 4, '#1B1D26');
  r(0, 4, 9, 2, '#1B1D26');
  r(1, 4, 7, 1, GOLD);
  r(0, 4, 1, 2, STRIPE);
  // tail light strip, tail pipe
  r(1, 11, 3, 2, '#FF2A2A');
  r(1, 11, 1, 1, '#FFB0B0');
  r(0, 15, 2, 1, '#8A90A2');
  // angled headlight, intake, splitter
  r(40, 11, 5, 1, '#FFEFB8');
  r(42, 12, 3, 1, '#FFEFB8');
  r(44, 11, 1, 1, '#FFFFFF');
  r(42, 14, 3, 2, '#1B1D26');
  r(39, 17, 6, 1, '#1B1D26');
  return c;
}

/** Static sprite with wheels, for the title scene's parked car. */
export function paintCarSprite(g: CanvasRenderingContext2D): void {
  if (!sprite) sprite = buildSprite();
  g.imageSmoothingEnabled = false;
  g.drawImage(sprite, 0, 0);
  for (const wx of WHEELS) paintWheel(g, wx, WHEEL_Y, 0);
}

export interface CarDraw {
  /** logical px centre */
  x: number;
  y: number;
  /** radians, positive leans toward +y (downhill on screen) */
  angle: number;
  brake: boolean;
  /** 0..1 headlamp strength */
  lights: number;
  /** extra 1px stall jitter */
  jx?: number;
  /** wheel phase, any integer; advances as the car travels */
  spin: number;
  /** -1..1: positive = accelerating (rear squats, nose lifts), negative = braking (nose dips) */
  pitch?: number;
  /** 0..1 strength of the underglow; defaults to 1 */
  glow?: number;
}

export function drawCar(ctx: CanvasRenderingContext2D, c: CarDraw): void {
  if (!sprite) sprite = buildSprite();
  const x = Math.round(c.x + (c.jx ?? 0));
  const y = Math.round(c.y);
  const pitch = c.pitch ?? 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(c.angle - pitch * 0.05);

  // underglow on the road
  const glow = c.glow ?? 1;
  if (glow > 0.02) {
    ctx.fillStyle = '#F0C020';
    ctx.globalAlpha = 0.14 * glow;
    ctx.fillRect(-CAR_W / 2 - 1, CAR_H / 2 - 2, CAR_W + 2, 5);
    ctx.globalAlpha = 0.3 * glow;
    ctx.fillRect(-CAR_W / 2 + 5, CAR_H / 2 - 1, CAR_W - 10, 3);
    ctx.globalAlpha = 1;
  }

  // headlamp cone: stepped tiers pointing right and slightly down
  if (c.lights > 0.02) {
    const tiers: [number, number, number][] = [
      [0.2, 4, 12],
      [0.12, 5, 16],
      [0.07, 6, 20],
    ];
    let xx = CAR_W / 2;
    let drift = 0;
    ctx.fillStyle = '#FFE9A8';
    for (const [a, hh, len] of tiers) {
      ctx.globalAlpha = a * c.lights;
      for (let i = 0; i < len; i++) {
        const h = Math.round(hh * 0.8 + (i / len) * (hh * 0.5));
        ctx.fillRect(xx + i, -CAR_H / 2 + 11 - h + Math.round((drift + i) * 0.15), 1, h * 2);
      }
      xx += len;
      drift += len;
    }
    ctx.globalAlpha = 1;
  }

  // contact shadow (hard-edged, offset)
  ctx.fillStyle = 'rgba(4,6,10,0.38)';
  ctx.fillRect(-CAR_W / 2 + 2, CAR_H / 2 - 1, CAR_W - 3, 2);

  ctx.drawImage(sprite, -CAR_W / 2, -CAR_H / 2);

  for (const wx of WHEELS) paintWheel(ctx, -CAR_W / 2 + wx, -CAR_H / 2 + WHEEL_Y, c.spin);

  if (c.brake) {
    ctx.fillStyle = '#FF2A2A';
    ctx.fillRect(-CAR_W / 2, -CAR_H / 2 + 11, 3, 3);
    ctx.fillStyle = 'rgba(255,60,60,0.35)';
    ctx.fillRect(-CAR_W / 2 - 4, -CAR_H / 2 + 10, 4, 5);
  }
  ctx.restore();
}

/* ---------- hi-res overlays: beep bubble and answer sign ---------- */

export function drawBeep(ctx: CanvasRenderingContext2D, font: string, cx: number, cy: number, age: number, px = 4): void {
  const life = 1.1;
  if (age > life) return;
  const pop = clamp(age / 0.14, 0, 1);
  const out = clamp((age - 0.85) / 0.25, 0, 1);
  const s = easeOutBack(pop);
  const w = 76;
  const h = 34;
  const lift = Math.round(8 * pop);
  ctx.save();
  ctx.globalAlpha = 1 - out;
  ctx.translate(Math.round(cx), Math.round(cy - (CAR_H / 2) * px - 30 - lift));
  ctx.scale(s, s);
  // hard offset shadow, then body
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(-w / 2 + 4, -h / 2 + 4, w, h);
  ctx.fillStyle = PAL.text;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = PAL.night;
  ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
  // tail pointing at the car
  ctx.fillStyle = PAL.text;
  ctx.fillRect(-4, h / 2, 8, 4);
  ctx.fillStyle = PAL.night;
  ctx.fillRect(-2, h / 2 - 2, 4, 4);
  ctx.font = `24px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PAL.amber;
  ctx.fillText('beep!', 0, 1);
  ctx.restore();
}

export interface SignDraw {
  text: string;
  color: string;
  /** seconds since the sign appeared */
  age: number;
  /** css px of car centre */
  cx: number;
  cy: number;
  /** viewport css size */
  vw: number;
  px: number;
  /** extra scale on top of the pop-in (tier effects) */
  pulse?: number;
}

export function drawSign(ctx: CanvasRenderingContext2D, font: string, s: SignDraw): void {
  const pop = easeOutBack(clamp(s.age / 0.28, 0, 1));
  if (pop <= 0) return;
  const size = s.vw < 520 ? 20 : 24;
  ctx.font = `${size}px ${font}`;
  const maxText = Math.min(280, s.vw * 0.4);
  let inner = s.text.replace(/^[\s"'“‘]+|[\s"'”’]+$/g, '');
  let text = `“${inner}”`;
  while (ctx.measureText(text).width > maxText && inner.length > 1) {
    inner = inner.slice(0, -1).trimEnd();
    text = `“${inner}…”`;
  }
  const tw = Math.ceil(ctx.measureText(text).width);
  const w = tw + 28;
  const h = size + 22;
  // card floats above the car with an arrow pointing down at it
  const ax = clamp(s.cx, w / 2 + 16, s.vw - w / 2 - 16);
  const ay = s.cy - (CAR_H / 2) * s.px - 14;
  ctx.save();
  ctx.translate(Math.round(ax), Math.round(ay));
  const sc = pop * (1 + (s.pulse ?? 0));
  ctx.scale(sc, sc);
  ctx.translate(0, -h / 2 - 12);
  // arrow
  const arrowX = Math.round(clamp(s.cx - ax, -w / 2 + 14, w / 2 - 14));
  ctx.fillStyle = s.color;
  ctx.fillRect(arrowX - 8, h / 2, 16, 4);
  ctx.fillRect(arrowX - 6, h / 2 + 4, 12, 4);
  ctx.fillRect(arrowX - 4, h / 2 + 8, 8, 4);
  ctx.fillRect(arrowX - 2, h / 2 + 12, 4, 4);
  ctx.rotate(-0.03);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(-w / 2 + 4, -h / 2 + 4, w, h);
  ctx.fillStyle = s.color;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = '#10121A';
  ctx.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6);
  // rivets
  ctx.fillStyle = s.color;
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) ctx.fillRect(dx * (w / 2 - 7) - 1, dy * (h / 2 - 7) - 1, 2, 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PAL.text;
  ctx.fillText(text, 0, 1);
  ctx.restore();
}
