import type { TierKey } from '@/game/types';

export const MAX_NAME = 16;
export const MAX_ENTRIES = 500;
export const BOARD_SIZE = 50;

export interface BoardEntry {
  id: string;
  name: string;
  score: number;
  distanceM: number;
  /** the highest-scoring answer of the drive, '' when there was none */
  bestAnswer: string;
  /** tier of bestAnswer, 'miss' when there was none */
  bestTier: TierKey;
  /** Jakarta date key of the drive */
  dateKey: string;
  finishedAt: number;
  tiers: TierKey[];
}

export interface BoardRow {
  rank: number;
  /** the player's best run */
  entry: BoardEntry;
  /** display name, taken from the player's latest run */
  name: string;
  runs: number;
}

/** trimmed, inner whitespace collapsed, capped at MAX_NAME characters */
export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim();
}

export function nameKey(name: string): string {
  return cleanName(name).toLowerCase();
}

/** score desc, then distance desc, then earlier finish first */
export function compareEntries(a: BoardEntry, b: BoardEntry): number {
  return b.score - a.score || b.distanceM - a.distanceM || a.finishedAt - b.finishedAt;
}

/** One row per player (names compared case-insensitively): their best run, ranked. */
export function rankBoard(entries: BoardEntry[], dateKey: string | null = null): BoardRow[] {
  const byPlayer = new Map<string, { best: BoardEntry; latest: BoardEntry; runs: number }>();
  for (const e of entries) {
    if (dateKey !== null && e.dateKey !== dateKey) continue;
    const k = nameKey(e.name);
    const cur = byPlayer.get(k);
    if (!cur) {
      byPlayer.set(k, { best: e, latest: e, runs: 1 });
      continue;
    }
    cur.runs += 1;
    if (compareEntries(e, cur.best) < 0) cur.best = e;
    if (e.finishedAt >= cur.latest.finishedAt) cur.latest = e;
  }
  return [...byPlayer.values()]
    .sort((a, b) => compareEntries(a.best, b.best))
    .map((p, i) => ({ rank: i + 1, entry: p.best, name: p.latest.name, runs: p.runs }));
}

export function makeEntry(
  name: string,
  turns: { answer: string; canonical?: string; tier: TierKey; pts: number }[],
  score: number,
  distanceM: number,
  dateKey: string,
  now: number,
): BoardEntry {
  let best: { answer: string; canonical?: string; tier: TierKey; pts: number } | null = null;
  for (const t of turns) {
    if (t.tier === 'miss') continue;
    if (!best || t.pts > best.pts) best = t;
  }
  return {
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: cleanName(name),
    score,
    distanceM,
    bestAnswer: best ? (best.canonical ?? best.answer) : '',
    bestTier: best?.tier ?? 'miss',
    dateKey,
    finishedAt: now,
    tiers: turns.map((t) => t.tier),
  };
}
