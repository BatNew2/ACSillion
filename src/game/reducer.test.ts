import { describe, expect, it } from 'vitest';
import type { Prompt, Turn } from './types';
import { gameReducer, initialState } from './reducer';

const prompts: Prompt[] = [
  { id: 'a', text: 'a', answers: {} },
  { id: 'b', text: 'b', answers: {} },
];
const turn: Turn = { promptId: 'a', answer: 'x', tier: 'common', pts: 30, distance: 300 };

describe('gameReducer', () => {
  it('runs the full loop', () => {
    let s = gameReducer(initialState, { type: 'START', prompts });
    expect(s.phase).toBe('intro');
    s = gameReducer(s, { type: 'BEGIN_COUNTDOWN' });
    s = gameReducer(s, { type: 'BEGIN_ANSWERING' });
    s = gameReducer(s, { type: 'SUBMIT', turn });
    expect(s).toMatchObject({ phase: 'driving', score: 30, distanceM: 300 });
    s = gameReducer(s, { type: 'ARRIVED' });
    s = gameReducer(s, { type: 'NEXT' });
    expect(s).toMatchObject({ phase: 'intro', index: 1 });
    s = gameReducer(gameReducer(gameReducer(s, { type: 'BEGIN_COUNTDOWN' }), { type: 'BEGIN_ANSWERING' }), { type: 'SUBMIT', turn });
    s = gameReducer(gameReducer(s, { type: 'ARRIVED' }), { type: 'NEXT' });
    expect(s.phase).toBe('finish');
    expect(s.turns).toHaveLength(2);
    expect(gameReducer(s, { type: 'TO_TITLE' })).toEqual(initialState);
  });
  it('ignores invalid transitions', () => {
    expect(gameReducer(initialState, { type: 'SUBMIT', turn })).toBe(initialState);
    expect(gameReducer(initialState, { type: 'NEXT' })).toBe(initialState);
  });
});
