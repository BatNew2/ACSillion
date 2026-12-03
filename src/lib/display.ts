import { useEffect, useState } from 'react';
import { normalize } from './normalize';

/** The text to show for an accepted answer: the full canonical form, else what was typed. */
export function shownAnswer(t: { answer: string; canonical?: string }): string {
  return t.canonical ?? t.answer;
}

/** True when the typed text is visibly different from its canonical form (a typo, partial, alias, plural...). */
export function needsMorph(typed: string, canonical: string): boolean {
  return typed !== '' && normalize(typed) !== normalize(canonical);
}

const HOLD_S = 0.12;
const STEP_S = 0.06;
const STEPS = 5;
/** seconds until the morph has fully settled on the canonical text */
export const MORPH_END = HOLD_S + STEP_S * STEPS;
const GLYPHS = 'abcdefghkmnoprstuvwxyz#%*+=';

/** Stepped, pixel-style fix-up: the typed text holds, scrambles left to right into the canonical text, then settles. */
export function morphText(typed: string, canonical: string, t: number): string {
  if (!needsMorph(typed, canonical) || t >= MORPH_END) return canonical;
  if (t < HOLD_S) return typed;
  const step = Math.min(STEPS - 1, Math.floor((t - HOLD_S) / STEP_S));
  const done = Math.round((canonical.length * (step + 1)) / STEPS);
  let out = '';
  for (let i = 0; i < canonical.length; i++) {
    const c = canonical[i];
    out += i < done || c === ' ' ? c : GLYPHS[(i * 7 + step * 13 + c.charCodeAt(0)) % GLYPHS.length];
  }
  return out;
}

/** The text to render now: morphs from `typed` into `canonical` over ~0.4s, or shows `canonical` straight away. */
export function useMorph(typed: string, canonical: string, reduced: boolean): string {
  const skip = reduced || !needsMorph(typed, canonical);
  const [t, setT] = useState(0);
  useEffect(() => {
    if (skip) return;
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const s = (performance.now() - t0) / 1000;
      setT(s);
      if (s >= MORPH_END) window.clearInterval(id);
    }, STEP_S * 1000);
    return () => window.clearInterval(id);
  }, [skip]);
  return skip ? canonical : morphText(typed, canonical, t);
}
