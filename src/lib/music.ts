import { getAudioContext, setDuckHandler } from './sound';

/*
 * Original chiptune loop, synthesised live with WebAudio (pulse lead, triangle bass, pulse arpeggio, noise hats).
 * 16 bars of 4/4 at 116 BPM (about 33 s): an 8-bar A section (C Am F G, twice) and an 8-bar B section
 * (F G Em Am, F Dm G G7) that falls back into the top. Notes are scheduled a short way ahead from a
 * timer, so the music does not drift or stutter when the tab is busy.
 */

export type MusicMode = 'title' | 'full';

const BPM = 116;
const STEP_S = 60 / BPM / 4; // one sixteenth
const BARS = 16;
const STEPS = BARS * 16;
const LOOKAHEAD_S = 0.25;
const TICK_MS = 40;
const LEVEL = 0.5; // music bus, kept well under the effects
const DUCK_TO = 0.6; // 40% quieter while a tier sound plays
const DUCK_HOLD_S = 1.2;

/* chords per bar: bass root (MIDI) and whether the third is minor */
const CHORDS: [number, boolean][] = [
  [48, false], [45, true], [41, false], [43, false],
  [48, false], [45, true], [41, false], [43, false],
  [41, false], [43, false], [40, true], [45, true],
  [41, false], [50, true], [43, false], [43, false],
];

/* lead, eight eighth-notes per bar: MIDI note, 0 = rest, -1 = hold the previous note */
const LEAD: number[][] = [
  [76, 0, 79, 76, 72, 0, 74, 76],
  [72, 76, 81, -1, 79, 76, 72, 0],
  [77, 0, 81, 77, 74, 0, 72, 69],
  [71, 74, 79, -1, 77, 74, 71, 0],
  [76, 0, 79, 76, 84, -1, 79, 76],
  [81, -1, 76, 72, 69, 72, 76, 0],
  [77, 81, 84, -1, 81, 77, 72, 0],
  [74, 0, 79, -1, 83, -1, 79, 74],
  [81, -1, 77, 81, 84, -1, 81, 77],
  [79, -1, 74, 79, 83, -1, 79, 74],
  [76, 79, 83, -1, 79, 76, 71, 0],
  [81, -1, 76, 0, 72, 76, 81, -1],
  [84, -1, 81, 77, 81, -1, 77, 72],
  [74, 77, 81, -1, 77, 74, 77, 0],
  [79, 83, 86, -1, 83, 79, 74, 0],
  [77, -1, 74, 71, 74, -1, 79, 0],
];

const ARP = [0, 2, 1, 2, 0, 2, 1, 3, 0, 2, 1, 2, 0, 2, 3, 2]; // chord-tone index per sixteenth
const BASS: Record<number, number> = { 0: 0, 4: 7, 8: 0, 10: 12, 12: 7 }; // step -> semitones over the root

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

let ctx: AudioContext | null = null;
let bus: GainNode | null = null; // mode level + on/off
let duckGain: GainNode | null = null;
let noise: AudioBuffer | null = null;
let pulse: PeriodicWave | null = null;
let timer: number | null = null;
let nextTime = 0;
let step = 0;
let mode: MusicMode = 'full';
let wanted = false;
let paused = false;
let hooked = false;

function modeLevel(): number {
  return mode === 'title' ? 0.7 : 1;
}

function build(): boolean {
  if (bus) return true;
  ctx = getAudioContext();
  if (!ctx) return false;
  bus = ctx.createGain();
  bus.gain.value = 0;
  duckGain = ctx.createGain();
  bus.connect(duckGain).connect(ctx.destination);
  // 25% pulse wave
  const n = 32;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);
  pulse = ctx.createPeriodicWave(real, imag);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return true;
}

function tone(t: number, freq: number, dur: number, vol: number, type: OscillatorType | 'pulse'): void {
  if (!ctx || !bus) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  if (type === 'pulse' && pulse) o.setPeriodicWave(pulse);
  else o.type = type === 'pulse' ? 'square' : type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.setValueAtTime(vol, t + Math.max(0.01, dur - 0.04));
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function hit(t: number, dur: number, vol: number, kind: 'hat' | 'snare'): void {
  if (!ctx || !bus || !noise) return;
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = kind === 'hat' ? 'highpass' : 'bandpass';
  f.frequency.value = kind === 'hat' ? 7000 : 1800;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(bus);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
}

function scheduleStep(i: number, t: number): void {
  const bar = Math.floor(i / 16);
  const s = i % 16;
  const [root, minor] = CHORDS[bar];
  const full = mode === 'full';

  // bass
  const off = BASS[s];
  if (off !== undefined) tone(t, hz(root + off), STEP_S * (s === 0 ? 3.6 : 1.8), full ? 0.2 : 0.16, 'triangle');

  // arpeggio, an octave and a half above the bass
  const tones = [root + 24, root + 24 + (minor ? 3 : 4), root + 24 + 7, root + 36];
  tone(t, hz(tones[ARP[s]]), STEP_S * 0.9, full ? 0.05 : 0.03, 'pulse');

  // lead on the eighths
  if (s % 2 === 0) {
    const n = LEAD[bar][s / 2];
    if (n > 0) {
      let len = 1;
      while (s / 2 + len < 8 && LEAD[bar][s / 2 + len] === -1) len++;
      tone(t, hz(n), STEP_S * 2 * len * 0.92, full ? 0.07 : 0.04, full ? 'square' : 'triangle');
    }
  }

  // light percussion, full mode only
  if (full) {
    if (s % 2 === 0) hit(t, 0.03, s % 4 === 2 ? 0.1 : 0.05, 'hat');
    if (s === 4 || s === 12) hit(t, 0.09, 0.09, 'snare');
  }
}

function tick(): void {
  if (!ctx) return;
  if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05; // after a long stall, skip ahead rather than burst
  while (nextTime < ctx.currentTime + LOOKAHEAD_S) {
    scheduleStep(step, nextTime);
    nextTime += STEP_S;
    step = (step + 1) % STEPS;
  }
}

function startTimer(): void {
  if (!ctx || !bus || timer !== null) return;
  nextTime = ctx.currentTime + 0.06;
  timer = window.setInterval(tick, TICK_MS);
  bus.gain.cancelScheduledValues(ctx.currentTime);
  bus.gain.setTargetAtTime(LEVEL * modeLevel(), ctx.currentTime, 0.15);
}

function stopTimer(): void {
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  if (ctx && bus) {
    bus.gain.cancelScheduledValues(ctx.currentTime);
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  }
}

function onVisibility(): void {
  if (!ctx) return;
  if (document.hidden) {
    paused = true;
    stopTimer();
    void ctx.suspend();
  } else if (paused) {
    paused = false;
    void ctx.resume().then(() => {
      if (wanted) startTimer();
    });
  }
}

/** Turn the music on or off. Needs a user gesture to have happened (it uses the shared AudioContext). */
export function setMusicEnabled(on: boolean): void {
  if (typeof window === 'undefined') return;
  wanted = on;
  if (!on) {
    stopTimer();
    return;
  }
  if (!build() || !ctx) return;
  if (!hooked) {
    hooked = true;
    document.addEventListener('visibilitychange', onVisibility);
  }
  if (document.hidden) {
    paused = true;
    return;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  startTimer();
}

/** title: calmer (no drums, softer lead); full: the whole arrangement. */
export function setMusicMode(next: MusicMode): void {
  mode = next;
  if (ctx && bus && timer !== null) bus.gain.setTargetAtTime(LEVEL * modeLevel(), ctx.currentTime, 0.3);
}

/** Dip the music about 40% for ~1.2s so a sound effect punches through. */
function duck(): void {
  if (!ctx || !duckGain || timer === null) return;
  const t = ctx.currentTime;
  duckGain.gain.cancelScheduledValues(t);
  duckGain.gain.setTargetAtTime(DUCK_TO, t, 0.03);
  duckGain.gain.setTargetAtTime(1, t + DUCK_HOLD_S, 0.25);
}
setDuckHandler(duck);

/** Stop for good (component unmount). The shared AudioContext stays open for the effects. */
export function stopMusic(): void {
  wanted = false;
  stopTimer();
  if (hooked) {
    document.removeEventListener('visibilitychange', onVisibility);
    hooked = false;
  }
  paused = false;
}
