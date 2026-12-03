import { PAL } from './color';
import { easeOutBack, clamp } from '../camera';

/* ---------- sprite: 26x14, side view, nose pointing right ---------- */

export const CAR_W = 26;
export const CAR_H = 14;

/** wheel centres (sprite px) and the ring of pixels a spoke travels around */
const WHEELS = [5, 20] as const;
const WHEEL_Y = 11;
const RING: [number, number][] = [
  [0, -2], [1, -1], [2, 0], [1, 1], [0, 2], [-1, 1], [-2, 0], [-1, -1],
];

let sprite: HTMLCanvasElement | null = null;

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
  const OUT = '#3A0E15';
  const RED = '#D93F43';
  const HI = '#F4685E';
  const LO = '#A02A35';
  const GLASS = '#2A3A58';
  // silhouette (outline colour), stepped cabin on a long body
  r(9, 0, 7, 1, OUT);
  r(8, 1, 9, 1, OUT);
  r(7, 2, 11, 1, OUT);
  r(6, 3, 14, 2, OUT);
  r(1, 5, 24, 7, OUT);
  // cabin fill
  r(9, 1, 7, 1, RED);
  r(8, 2, 9, 1, RED);
  r(7, 3, 12, 1, RED);
  // body fill + shading
  r(2, 6, 22, 5, RED);
  r(2, 6, 22, 1, HI);
  r(2, 10, 22, 1, LO);
  // windows: rear, pillar, front
  r(8, 2, 3, 3, GLASS);
  r(9, 2, 1, 1, '#4B6A94');
  r(12, 2, 5, 3, GLASS);
  r(12, 2, 2, 1, '#7FB7D8');
  r(17, 3, 2, 2, GLASS);
  // door seam and handle
  r(12, 6, 1, 4, LO);
  r(14, 7, 2, 1, HI);
  // wheel arches
  r(2, 9, 7, 3, '#14161C');
  r(17, 9, 7, 3, '#14161C');
  // lamps and bumpers
  r(24, 6, 2, 2, '#FFEFB8');
  r(25, 6, 1, 1, '#FFFFFF');
  r(24, 9, 2, 2, '#C9CCD6');
  r(0, 6, 2, 2, '#FF4D4D');
  r(0, 9, 2, 2, '#8A90A2');
  return c;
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
}

export function drawCar(ctx: CanvasRenderingContext2D, c: CarDraw): void {
  if (!sprite) sprite = buildSprite();
  const x = Math.round(c.x + (c.jx ?? 0));
  const y = Math.round(c.y);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(c.angle);

  // headlamp cone: three stepped tiers pointing right
  if (c.lights > 0.02) {
    const tiers: [number, number, number][] = [
      [0.2, 3, 9],
      [0.12, 4, 12],
      [0.07, 5, 15],
    ];
    let xx = CAR_W / 2;
    ctx.fillStyle = '#FFE9A8';
    for (const [a, hh, len] of tiers) {
      ctx.globalAlpha = a * c.lights;
      for (let i = 0; i < len; i++) {
        const h = Math.round(hh * 0.8 + (i / len) * (hh * 0.5));
        ctx.fillRect(xx + i, -CAR_H / 2 + 7 - h, 1, h * 2);
      }
      xx += len;
    }
    ctx.globalAlpha = 1;
  }

  // contact shadow (hard-edged, offset)
  ctx.fillStyle = 'rgba(4,6,10,0.38)';
  ctx.fillRect(-CAR_W / 2 + 1, CAR_H / 2 - 1, CAR_W - 1, 2);

  ctx.drawImage(sprite, -CAR_W / 2, -CAR_H / 2);

  // wheels: dark tyre, light hub, one spoke pair that turns with the road
  for (const wx of WHEELS) {
    const cx = -CAR_W / 2 + wx;
    const cy = -CAR_H / 2 + WHEEL_Y;
    ctx.fillStyle = '#101116';
    ctx.fillRect(cx - 3, cy - 2, 7, 5);
    ctx.fillRect(cx - 2, cy - 3, 5, 7);
    ctx.fillStyle = '#262833';
    ctx.fillRect(cx - 2, cy - 2, 5, 5);
    ctx.fillStyle = '#9AA0B0';
    ctx.fillRect(cx, cy, 1, 1);
    const i = ((c.spin % 8) + 8) % 8;
    const [ax, ay] = RING[i];
    const [bx, by] = RING[(i + 4) % 8];
    ctx.fillStyle = '#C9CCD6';
    ctx.fillRect(cx + ax, cy + ay, 1, 1);
    ctx.fillRect(cx + bx, cy + by, 1, 1);
  }

  if (c.brake) {
    ctx.fillStyle = '#FF2A2A';
    ctx.fillRect(-CAR_W / 2, -CAR_H / 2 + 6, 2, 3);
    ctx.fillStyle = 'rgba(255,60,60,0.35)';
    ctx.fillRect(-CAR_W / 2 - 3, -CAR_H / 2 + 5, 3, 5);
  }
  ctx.restore();
}

/* ---------- hi-res overlays: beep bubble and answer sign ---------- */

export function drawBeep(ctx: CanvasRenderingContext2D, font: string, cx: number, cy: number, age: number): void {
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
  ctx.translate(Math.round(cx), Math.round(cy - 58 - lift));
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
  const ay = s.cy - 7 * s.px - 14;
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
