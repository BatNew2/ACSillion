import { hash2, mix, PAL } from './color';
import { mAtCol, roadY, type View } from './view';

const KERB_A = '#C9473F';
const KERB_B = '#E4DFD3';

/** The horizontal road: kerbs top and bottom, asphalt, edge lines, dashed centre line. */
export function drawRoad(ctx: CanvasRenderingContext2D, v: View): void {
  const night = v.night;
  const kerbA = mix(KERB_A, '#4A1E26', night * 0.6);
  const kerbB = mix(KERB_B, '#6A6F80', night * 0.65);
  const asphalt = mix('#2B2E38', PAL.asphalt, 0.35 + night * 0.65);
  const speck = mix('#1D2028', '#0B0D14', night);
  const edge = mix('#CFCABD', '#7C8194', night * 0.6);
  const dash = mix('#E8C86A', '#B3913E', night * 0.5);
  const H = v.half;
  for (let x = 0; x < v.lw; x++) {
    const wc = v.camCol + x;
    const m = mAtCol(v, x);
    const cy = roadY(v, m);
    const y0 = cy - H;
    // kerbs (stripe every 6 columns)
    ctx.fillStyle = Math.floor(wc / 6) % 2 === 0 ? kerbA : kerbB;
    ctx.fillRect(x, y0, 1, 2);
    ctx.fillRect(x, cy + H - 2, 1, 2);
    // asphalt
    ctx.fillStyle = asphalt;
    ctx.fillRect(x, y0 + 2, 1, H * 2 - 4);
    // edge lines
    ctx.fillStyle = edge;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x, y0 + 4, 1, 1);
    ctx.fillRect(x, cy + H - 5, 1, 1);
    ctx.globalAlpha = 1;
    // dashed centre line
    if (Math.floor(wc / 8) % 2 === 0) {
      ctx.fillStyle = dash;
      ctx.fillRect(x, cy - 1, 1, 2);
    }
    // asphalt specks
    if (hash2(wc, 17) < 0.07) {
      ctx.fillStyle = speck;
      ctx.fillRect(x, y0 + 6 + Math.floor(hash2(wc, 4) * (H * 2 - 14)), 1, 2);
    }
    // start line, checkered, just behind the parked car
    if (m > -40 && m < -34) {
      const cell = Math.floor((wc + 1000) / 2);
      for (let i = 0; i < H - 2; i++) {
        ctx.fillStyle = (i + cell) % 2 === 0 ? '#EDEAE3' : '#14161C';
        ctx.fillRect(x, y0 + 2 + i * 2, 1, 2);
      }
    }
  }
}
