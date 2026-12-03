import { describe, expect, it } from 'vitest';
import { cleanName, makeEntry, rankBoard, type BoardEntry } from './leaderboard';

let n = 0;
function e(name: string, score: number, distanceM: number, finishedAt: number, dateKey = '2026-12-01'): BoardEntry {
  return { id: `e${n++}`, name, score, distanceM, bestAnswer: 'x', bestTier: 'rare', dateKey, finishedAt, tiers: [] };
}

describe('leaderboard', () => {
  it('cleans names', () => {
    expect(cleanName('  Ayu   Putri  ')).toBe('Ayu Putri');
    expect(cleanName('x'.repeat(40))).toHaveLength(16);
  });
  it('ranks by score, then distance, then earlier finish', () => {
    const rows = rankBoard([e('A', 100, 900, 5), e('B', 100, 1200, 9), e('C', 100, 1200, 3), e('D', 300, 100, 1)]);
    expect(rows.map((r) => r.name)).toEqual(['D', 'C', 'B', 'A']);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
  });
  it('keeps each player best run, case-insensitive, latest casing, counts runs', () => {
    const rows = rankBoard([e('ayu', 500, 2000, 1), e('AYU', 200, 800, 2), e('Budi', 300, 1000, 3), e('Ayu', 100, 100, 4)]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: 'Ayu', runs: 3 });
    expect(rows[0].entry.score).toBe(500);
    expect(rows[1]).toMatchObject({ name: 'Budi', runs: 1 });
  });
  it('filters by date key', () => {
    const rows = rankBoard([e('A', 100, 1, 1, '2026-12-01'), e('B', 50, 1, 2, '2026-12-02')], '2026-12-02');
    expect(rows.map((r) => r.name)).toEqual(['B']);
  });
  it('builds an entry with best answer and tiers', () => {
    const turns = [
      { answer: 'a', tier: 'common' as const, pts: 30 },
      { answer: 'b', tier: 'legend' as const, pts: 100 },
      { answer: '', tier: 'miss' as const, pts: 0 },
    ];
    const en = makeEntry(' Zed ', turns, 130, 900, '2026-12-01', 42);
    expect(en).toMatchObject({ name: 'Zed', bestAnswer: 'b', bestTier: 'legend', finishedAt: 42 });
    expect(en.tiers).toEqual(['common', 'legend', 'miss']);
  });
});
