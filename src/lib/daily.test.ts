import { describe, expect, it } from 'vitest';
import type { Prompt } from '@/game/types';
import {
  ACS_ANTHEM_PROMPT,
  ACS_BRANCH_PROMPT,
  ACS_CLUB_PROMPT,
  ACS_STAFF_PROMPT,
  ACS_TEACHER_PROMPT,
  IGCSE_SUBJECT_PROMPT,
  SCHOOL_OFFENCE_PROMPT,
  SRC_EVENT_PROMPT,
} from '@/data/prompts';
import { DRIVE_LENGTH, jakartaDateKey, pickDrive, pickPrompts } from './daily';

const pool: Prompt[] = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}`, text: `t${i}`, answers: {} }));

describe('daily', () => {
  it('uses Jakarta date', () => {
    expect(jakartaDateKey(new Date('2026-11-30T17:00:00Z'))).toBe('2026-12-01');
    expect(jakartaDateKey(new Date('2026-11-30T16:59:00Z'))).toBe('2026-11-30');
  });
  it('pickPrompts is deterministic and distinct', () => {
    const a = pickPrompts(pool, '2026-12-01');
    const b = pickPrompts(pool, '2026-12-01');
    expect(a.map((p) => p.id)).toEqual(b.map((p) => p.id));
    expect(new Set(a.map((p) => p.id)).size).toBe(7);
    expect(pickPrompts(pool, '2026-12-02').map((p) => p.id)).not.toEqual(a.map((p) => p.id));
  });
  it('pickDrive returns the 8 fixed prompts in order, then n-8 distinct seeded picks', () => {
    const fixed = [
      SCHOOL_OFFENCE_PROMPT,
      ACS_CLUB_PROMPT,
      IGCSE_SUBJECT_PROMPT,
      ACS_BRANCH_PROMPT,
      ACS_ANTHEM_PROMPT,
      ACS_STAFF_PROMPT,
      ACS_TEACHER_PROMPT,
      SRC_EVENT_PROMPT,
    ];
    expect(DRIVE_LENGTH).toBe(8);
    const full = [...fixed, ...pool];
    const a = pickDrive(full, '2026-12-01');
    expect(a).toHaveLength(DRIVE_LENGTH);
    a.forEach((p, i) => expect(p).toBe(fixed[i]));
    expect(pickDrive(pool, '2026-12-01').map((p) => p.id)).toEqual(fixed.map((p) => p.id));

    const b = pickDrive(full, '2026-12-01', 10);
    expect(b).toHaveLength(10);
    b.slice(0, 8).forEach((p, i) => expect(p).toBe(fixed[i]));
    const extra = b.slice(8).map((p) => p.id);
    expect(new Set(extra).size).toBe(2);
    for (const f of fixed) expect(extra).not.toContain(f.id);
    expect(pickDrive(full, '2026-12-01', 10).map((p) => p.id)).toEqual(b.map((p) => p.id));
    expect(pickDrive(full, '2026-12-02', 10).slice(8).map((p) => p.id)).not.toEqual(extra);
    expect(pickDrive(pool.slice(0, 2), 'x', 13)).toHaveLength(10);
  });
});
