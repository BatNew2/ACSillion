import { describe, expect, it } from 'vitest';
import type { Prompt } from '@/game/types';
import { classify } from './classify';
import { damerau, levenshtein, normalize } from './normalize';
import { PROMPTS } from '@/data/prompts';

const prompt: Prompt = {
  id: 't',
  text: 'name a fruit',
  answers: {
    legend: ['durian'],
    rare: ['jackfruit', 'mango'],
    common: ['banana'],
    basic: ['apple', 'mangoes'],
  },
  aliases: { nangka: 'jackfruit' },
};

describe('normalize', () => {
  it('cleans input', () => {
    expect(normalize('  The   Crème, Brûlée! ')).toBe('creme brulee');
    expect(normalize('An Apple')).toBe('apple');
  });
  it('levenshtein', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('abc', 'abc')).toBe(0);
  });
});

describe('classify', () => {
  it('exact', () => expect(classify(prompt, 'Durian', [])).toMatchObject({ tier: 'legend', canonical: 'durian', reason: 'ok', matchKind: 'exact' }));
  it('article + punctuation', () => expect(classify(prompt, 'the Apple!', []).tier).toBe('basic'));
  it('plural', () => expect(classify(prompt, 'bananas', []).tier).toBe('common'));
  it('fuzzy 5+ letters', () => expect(classify(prompt, 'bananna', []).tier).toBe('common'));
  it('no fuzzy for short words', () => expect(classify(prompt, 'appl', []).reason).toBe('unknown'));
  it('alias', () => expect(classify(prompt, 'nangka', [])).toMatchObject({ tier: 'rare', canonical: 'jackfruit' }));
  it('prefers exact over plural/fuzzy', () => expect(classify(prompt, 'mangoes', []).tier).toBe('basic'));
  it('empty', () => expect(classify(prompt, '  ', [])).toEqual({ tier: 'miss', canonical: null, reason: 'empty' }));
  it('unknown', () => expect(classify(prompt, 'brick', [])).toEqual({ tier: 'miss', canonical: null, reason: 'unknown' }));
  it('repeat', () => expect(classify(prompt, 'bananas', ['banana'])).toMatchObject({ tier: 'miss', reason: 'repeat' }));
});

const people: Prompt = {
  id: 'people',
  text: 'name a famous person',
  answers: {
    basic: ['lionel messi', 'cristiano ronaldo'],
    obvious: ['ronaldo nazario', 'david beckham', 'wayne rooney', 'car', 'zico', 'spider-man'],
    common: ['manchester united', 'leeds united', 'newcastle united', 'mount rovers', 'michelle obama', 'nasi goreng'],
    rare: ['barack obama', 'rishi sunak', 'eden hazard'],
  },
  aliases: { cr7: 'cristiano ronaldo' },
};

const hit = (input: string, canonical: string, matchKind: string, tier?: string) => {
  const r = classify(people, input, []);
  expect(r, input).toMatchObject({ canonical, matchKind, reason: 'ok', ...(tier ? { tier } : {}) });
};
const miss = (input: string) => expect(classify(people, input, []), input).toMatchObject({ tier: 'miss', canonical: null });

describe('classify stages', () => {
  it('damerau counts a transposition as one edit', () => {
    expect(damerau('ab', 'ba')).toBe(1);
    expect(levenshtein('ab', 'ba')).toBe(2);
    expect(damerau('cristiano', 'cristaino')).toBe(1);
  });

  it('1 exact and alias', () => {
    hit('Lionel Messi', 'lionel messi', 'exact', 'basic');
    hit('cr7', 'cristiano ronaldo', 'alias', 'basic');
  });

  it('2 compact: spacing, hyphens and word order', () => {
    hit('nasigoreng', 'nasi goreng', 'compact');
    hit('spiderman', 'spider-man', 'compact');
    hit('spider man', 'spider-man', 'exact');
    hit('messi lionel', 'lionel messi', 'compact');
    hit('Beckham, David', 'david beckham', 'compact');
    hit('lionelmessi', 'lionel messi', 'compact');
  });

  it('3 plural', () => {
    hit('cars', 'car', 'plural');
    hit('david beckhams', 'david beckham', 'plural');
  });

  it('4 typo, including transpositions and per-token typos', () => {
    hit('christiano ronaldo', 'cristiano ronaldo', 'typo');
    hit('cristaino ronaldo', 'cristiano ronaldo', 'typo');
    hit('lionel mesii', 'lionel messi', 'typo');
    hit('wayne rooeny', 'wayne rooney', 'typo');
    hit('rishi sunack', 'rishi sunak', 'typo');
    hit('ronaldo cristaino', 'cristiano ronaldo', 'typo');
    hit('zcio', 'zico', 'typo');
  });

  it('typo tolerance scales with length and stays strict for short words', () => {
    expect(classify(people, 'cat', [])).toMatchObject({ tier: 'miss', reason: 'unknown' });
    miss('cab');
    miss('rico'); // 4 letters: only a swap is allowed
    miss('zipo');
    expect(classify(prompt, 'appl', []).reason).toBe('unknown');
    expect(classify(prompt, 'banan', []).tier).toBe('common');
  });

  it('5 partial: a missing first or last name', () => {
    hit('messi', 'lionel messi', 'partial', 'basic');
    hit('lionel', 'lionel messi', 'partial');
    hit('nazario', 'ronaldo nazario', 'partial', 'obvious');
    hit('hazard', 'eden hazard', 'partial', 'rare');
    hit('barack', 'barack obama', 'partial', 'rare');
    hit('sunak', 'rishi sunak', 'partial');
  });

  it('5 partial: input has extra words', () => {
    hit('prime minister rishi sunak', 'rishi sunak', 'partial');
    hit('president barack obama', 'barack obama', 'partial');
    hit('mr david beckham', 'david beckham', 'partial');
  });

  it('5 partial: typo on a token', () => {
    hit('christiano', 'cristiano ronaldo', 'partial');
    hit('beckhem', 'david beckham', 'partial');
  });

  it('ambiguous partials pick the most common tier', () => {
    // ronaldo: cristiano ronaldo (basic) vs ronaldo nazario (obvious)
    hit('ronaldo', 'cristiano ronaldo', 'partial', 'basic');
    // obama: barack (rare) vs michelle (common)
    hit('obama', 'michelle obama', 'partial', 'common');
  });

  it('an exact answer is never redirected by a partial match', () => {
    hit('ronaldo nazario', 'ronaldo nazario', 'exact', 'obvious');
    hit('barack obama', 'barack obama', 'exact', 'rare');
  });

  it('generic tokens never match alone', () => {
    miss('mount');
    miss('united'); // appears in 3 answers
  });

  it('nonsense and different answers miss', () => {
    miss('zzqx');
    miss('asdf');
    miss('lionel ronaldo');
    miss('ronaldo messi');
    miss('the');
    miss('of');
  });

  it('partial match resolves to the canonical so repeats are caught', () => {
    expect(classify(people, 'messi', ['lionel messi'])).toMatchObject({ tier: 'miss', reason: 'repeat', canonical: 'lionel messi' });
    expect(classify(people, 'lionel messi', ['messi', 'lionel messi'])).toMatchObject({ reason: 'repeat' });
  });
});

describe('classify against real PROMPTS', () => {
  const real = (id: string) => {
    const p = PROMPTS.find((x) => x.id === id);
    if (!p) throw new Error(id);
    return p;
  };
  const cases: [string, string, string, string][] = [
    ['indonesian-dish', 'nasigoreng', 'nasi goreng', 'compact'],
    ['indonesian-dish', 'goreng nasi', 'nasi goreng', 'compact'],
    ['indonesian-dish', 'rendeng', 'rendang', 'typo'],
    ['indonesian-dish', 'bakos', 'bakso', 'typo'],
    ['indonesian-dish', 'lilit', 'sate lilit', 'partial'],
    ['superhero', 'blackpanther', 'black panther', 'compact'],
    ['superhero', 'america captain', 'captain america', 'compact'],
    ['superhero', 'strange', 'doctor strange', 'partial'],
    ['mountain', 'kilimajaro', 'kilimanjaro', 'typo'],
    ['mountain', 'rinjain', 'rinjani', 'typo'],
    ['asian-capital', 'newdelhi', 'new delhi', 'compact'],
    ['asian-capital', 'kuala', 'kuala lumpur', 'partial'],
    ['asian-capital', 'lumpur kuala', 'kuala lumpur', 'compact'],
    ['indonesian-city', 'bukitinggi', 'bukittinggi', 'typo'],
  ];
  it.each(cases)('%s: "%s" counts as "%s" (%s)', (id, input, canonical, matchKind) => {
    expect(classify(real(id), input, [])).toMatchObject({ canonical, matchKind, reason: 'ok' });
  });

  it('ambiguous real partial resolves to the more common tier', () => {
    // soto betawi (rare) vs asinan betawi (deepcut)
    expect(classify(real('indonesian-dish'), 'betawi', [])).toMatchObject({ canonical: 'soto betawi', tier: 'rare' });
  });

  it('generic and nonsense inputs miss on real data', () => {
    expect(classify(real('mountain'), 'mount', []).tier).toBe('miss');
    expect(classify(real('indonesian-dish'), 'nasi', []).tier).toBe('miss');
    for (const p of PROMPTS) {
      expect(classify(p, 'zzqx', []).tier, p.id).toBe('miss');
      expect(classify(p, 'asdf', []).tier, p.id).toBe('miss');
    }
  });
});
