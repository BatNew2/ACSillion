import type { TierKey } from '@/game/types';

/* WebAudio-synthesised blips. Off by default; the AudioContext is created lazily on a user gesture. */

let ctx: AudioContext | null = null;
let enabled = false;
let duckHandler: (() => void) | null = null;

/** The shared AudioContext (null until unlockAudio has run on a gesture); the music uses it too. */
export function getAudioContext(): AudioContext | null {
  return ctx;
}

/** The music registers here so tier sounds can dip it. */
export function setDuckHandler(h: () => void): void {
  duckHandler = h;
}

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

export function setSoundEnabled(on: boolean): void {
  enabled = on;
  if (on) unlockAudio();
}

/** Call from a click/keypress handler. Safe to call repeatedly. */
export function unlockAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

interface Blip {
  freq: number;
  to?: number;
  at?: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
}

function play(blips: Blip[]): void {
  if (!enabled || !ctx || ctx.state !== 'running') return;
  const c = ctx;
  const now = c.currentTime;
  for (const b of blips) {
    const t0 = now + (b.at ?? 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = b.type ?? 'square';
    osc.frequency.setValueAtTime(b.freq, t0);
    if (b.to) osc.frequency.exponentialRampToValueAtTime(b.to, t0 + b.dur);
    const vol = b.vol ?? 0.05;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + b.dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + b.dur + 0.02);
  }
}

export function playTick(): void {
  play([{ freq: 520, dur: 0.06, vol: 0.035 }]);
}

export function playGo(): void {
  play([{ freq: 520, dur: 0.07, vol: 0.04 }, { freq: 780, at: 0.08, dur: 0.12, vol: 0.045 }]);
}

export function playSubmit(): void {
  play([{ freq: 330, to: 660, dur: 0.09, vol: 0.045 }]);
}

export function playReject(): void {
  play([{ freq: 180, to: 120, dur: 0.1, type: 'triangle', vol: 0.05 }]);
}

export function playEngine(): void {
  play([
    { freq: 70, to: 150, dur: 0.5, type: 'sawtooth', vol: 0.04 },
    { freq: 140, to: 260, dur: 0.5, type: 'square', vol: 0.015 },
  ]);
}

const TIER_NOTES: Record<TierKey, number[]> = {
  legend: [523, 659, 784, 1047, 784, 1047, 1319],
  deepcut: [440, 554, 659, 880, 1108],
  rare: [392, 494, 587, 784],
  common: [392, 494, 587],
  obvious: [330, 392],
  basic: [262],
  miss: [196, 147],
};

/** Tier-scaled reward: a single blip for basic up to a fanfare for a legend answer. */
export function playTier(tier: TierKey): void {
  const notes = TIER_NOTES[tier];
  if (enabled) duckHandler?.();
  const blips: Blip[] = notes.map((freq, i) => ({
    freq,
    at: tier === 'legend' ? (i < 4 ? i * 0.08 : 0.32 + (i - 4) * 0.14) : i * 0.09,
    dur: tier === 'miss' ? 0.22 : tier === 'legend' && i >= 4 ? 0.2 : 0.12,
    type: tier === 'miss' ? ('sawtooth' as const) : ('square' as const),
    vol: tier === 'basic' ? 0.03 : 0.045,
  }));
  if (tier === 'legend') {
    // held major chord under the last notes, plus a glittery top line
    for (const f of [523, 659, 784]) blips.push({ freq: f, at: 0.6, dur: 0.7, type: 'triangle', vol: 0.04 });
    for (let i = 0; i < 5; i++) blips.push({ freq: 1568 + i * 262, at: 0.7 + i * 0.07, dur: 0.1, type: 'sine', vol: 0.025 });
  } else if (tier === 'deepcut') {
    blips.push({ freq: 1760, at: 0.45, dur: 0.12, type: 'sine', vol: 0.025 });
  }
  play(blips);
}

export function playBeep(): void {
  play([{ freq: 880, dur: 0.07, vol: 0.04 }]);
}
