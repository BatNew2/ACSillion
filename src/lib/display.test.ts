import { describe, expect, it } from 'vitest';
import { morphText, needsMorph, shownAnswer, MORPH_END } from './display';

describe('display', () => {
  it('prefers the canonical answer', () => {
    expect(shownAnswer({ answer: 'volleybal', canonical: 'Volleyball Club (Boys)' })).toBe('Volleyball Club (Boys)');
    expect(shownAnswer({ answer: 'nothing' })).toBe('nothing');
  });
  it('only morphs when the text really differs', () => {
    expect(needsMorph('apple', 'Apple')).toBe(false);
    expect(needsMorph('volleybal', 'Volleyball Club (Boys)')).toBe(true);
  });
  it('holds, scrambles, then settles', () => {
    const to = 'Volleyball Club (Boys)';
    expect(morphText('volleybal', to, 0)).toBe('volleybal');
    const mid = morphText('volleybal', to, 0.2);
    expect(mid).toHaveLength(to.length);
    expect(mid).not.toBe(to);
    expect(morphText('volleybal', to, MORPH_END)).toBe(to);
  });
});
