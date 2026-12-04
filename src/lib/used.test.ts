import { describe, expect, it } from 'vitest';
import { ACS_CLUB_PROMPT, IGCSE_SUBJECT_PROMPT } from '@/data/prompts';
import { classify } from './classify';
import { addUsed, usedFor } from './used';

describe('per-prompt used answers', () => {
  it('lets "Drama" count on the subject prompt after it was used on the club prompt', () => {
    const club = classify(ACS_CLUB_PROMPT, 'Drama', []);
    expect(club.reason).toBe('ok');
    const used = addUsed({}, ACS_CLUB_PROMPT.id, 'Drama', club.canonical ?? '');
    expect(classify(ACS_CLUB_PROMPT, 'Drama', usedFor(used, ACS_CLUB_PROMPT.id)).reason).toBe('repeat');
    expect(classify(IGCSE_SUBJECT_PROMPT, 'Drama', usedFor(used, IGCSE_SUBJECT_PROMPT.id)).reason).toBe('ok');
  });
  it('does not mutate the previous map', () => {
    const a = addUsed({}, 'p', 'x');
    const b = addUsed(a, 'p', 'y');
    expect(a).toEqual({ p: ['x'] });
    expect(b).toEqual({ p: ['x', 'y'] });
  });
});
