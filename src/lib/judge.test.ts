import { describe, expect, it } from 'vitest';
import { parseJudgeResponse } from './judge';

describe('parseJudgeResponse', () => {
  it('is a tri-state', () => {
    expect(parseJudgeResponse(true, { match: 'late arrival' })).toEqual({ status: 'match', match: 'late arrival' });
    expect(parseJudgeResponse(true, { match: null })).toEqual({ status: 'none' });
    expect(parseJudgeResponse(true, { match: '' })).toEqual({ status: 'none' });
    expect(parseJudgeResponse(true, null)).toEqual({ status: 'none' });
    expect(parseJudgeResponse(false, { match: 'x' })).toEqual({ status: 'offline' });
  });
});
