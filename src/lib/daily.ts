import type { Prompt } from '@/game/types';
import {
  ACS_ANTHEM_PROMPT,
  ACS_HOF_PROMPT,
  ACS_BRANCH_PROMPT,
  ACS_CLUB_PROMPT,
  ACS_STAFF_PROMPT,
  ACS_TEACHER_PROMPT,
  IGCSE_SUBJECT_PROMPT,
  IB_SUBJECT_PROMPT,
  SCHOOL_OFFENCE_PROMPT,
  SRC_EVENT_PROMPT,
} from '@/data/prompts';

const TZ = 'Asia/Jakarta';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
});

export function jakartaDateKey(date: Date): string {
  const parts = fmt.formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic, distinct selection (seeded Fisher-Yates). */
export function pickPrompts(pool: Prompt[], seedKey: string, n = 7): Prompt[] {
  const rand = mulberry32(hashString(seedKey));
  const arr = [...pool];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, Math.min(n, arr.length));
}

/** Number of prompts in a drive: the ten fixed prompts, no random picks. */
export const DRIVE_LENGTH = 10;

/** A drive: school-offence, acs-club, igcse-subject, ib-subject, acs-branch, acs-anthem, acs-staff, acs-teacher, src-event, acs-hof first, then n-10 distinct seeded picks from the rest of the pool. */
export function pickDrive(pool: Prompt[], seedKey: string, n = DRIVE_LENGTH): Prompt[] {
  const fixed = [SCHOOL_OFFENCE_PROMPT, ACS_CLUB_PROMPT, IGCSE_SUBJECT_PROMPT, IB_SUBJECT_PROMPT, ACS_BRANCH_PROMPT, ACS_ANTHEM_PROMPT, ACS_STAFF_PROMPT, ACS_TEACHER_PROMPT, SRC_EVENT_PROMPT, ACS_HOF_PROMPT];
  const rest = pool.filter((p) => !fixed.some((f) => f.id === p.id));
  return [...fixed, ...pickPrompts(rest, seedKey, Math.max(0, n - fixed.length))];
}
