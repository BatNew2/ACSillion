import type { Prompt, TierKey } from '@/game/types';
import { TIER_ORDER } from '@/game/tiers';
import { damerau, normalize } from './normalize';

export type MatchKind = 'exact' | 'alias' | 'compact' | 'plural' | 'typo' | 'partial';

export interface Classification {
  tier: TierKey;
  canonical: string | null;
  reason: 'ok' | 'empty' | 'unknown' | 'repeat';
  matchKind?: MatchKind;
}

/** Tokens that never carry a partial match on their own. */
const STOPLIST = new Set([
  'the', 'of', 'and', 'de', 'van', 'mount', 'mt', 'saint', 'st', 'new', 'north', 'south', 'east', 'west',
  'great', 'big', 'little', 'red', 'black', 'white', 'sea', 'lake', 'river', 'island',
  'club', 'crew', 'society', 'technology', 'language',
]);
/** A token shared by this many answers of one prompt is generic for that prompt. */
const GENERIC_MIN_ANSWERS = 3;
const MIN_PARTIAL_TOKEN = 4;

interface Entry {
  canonical: string;
  norm: string;
  rank: number;
  tokens: string[];
  compact: string;
  sorted: string[];
}

interface Index {
  entries: Entry[];
  generic: Set<string>;
  aliases: Map<string, string>;
}

const indexCache = new WeakMap<Prompt, Index>();

function buildIndex(prompt: Prompt): Index {
  const cached = indexCache.get(prompt);
  if (cached) return cached;
  const entries: Entry[] = [];
  const seen = new Set<string>();
  TIER_ORDER.forEach((tier, rank) => {
    if (tier === 'miss') return;
    for (const canonical of prompt.answers[tier] ?? []) {
      const norm = normalize(canonical);
      if (!norm || seen.has(`${rank}:${norm}`)) continue;
      seen.add(`${rank}:${norm}`);
      const tokens = norm.split(' ');
      entries.push({ canonical, norm, rank, tokens, compact: tokens.join(''), sorted: [...tokens].sort() });
    }
  });
  const counts = new Map<string, number>();
  for (const e of entries) for (const t of new Set(e.tokens)) counts.set(t, (counts.get(t) ?? 0) + 1);
  const generic = new Set(STOPLIST);
  // Words from the question itself ("fruit", "animal") are not an answer on their own.
  for (const t of normalize(prompt.text).split(' ')) if (t.length >= MIN_PARTIAL_TOKEN) generic.add(t);
  for (const [t, n] of counts) if (n >= GENERIC_MIN_ANSWERS) generic.add(t);
  const aliases = new Map<string, string>();
  for (const [variant, canon] of Object.entries(prompt.aliases ?? {})) aliases.set(normalize(variant), normalize(canon));
  const index = { entries, generic, aliases };
  indexCache.set(prompt, index);
  return index;
}

function pluralForms(s: string): string[] {
  const out = [s];
  if (s.length > 3 && s.endsWith('s')) out.push(s.slice(0, -1));
  if (s.length > 4 && s.endsWith('es')) out.push(s.slice(0, -2));
  return out;
}

/** Edits allowed for a string of this (compact) length: 0 / 1 / 2 / 3, capped at 25% of the length. */
function allowance(len: number): number {
  const base = len <= 3 ? 0 : len <= 5 ? 1 : len <= 9 ? 2 : 3;
  return Math.min(base, Math.floor(len * 0.25));
}

function sameStart(a: string, b: string): boolean {
  return a[0] === b[0] || (a[0] === b[1] && a[1] === b[0]);
}

/**
 * Edit distance if a and b are within tolerance, else -1.
 * The first letter must survive (typos rarely change it; unless the first two letters are swapped),
 * and 4-letter words may only swap two adjacent letters, so neighbours like bear/pear or
 * golf/wolf stay distinct answers.
 */
function typoDistance(a: string, b: string): number {
  if (a === b) return 0;
  const len = Math.min(a.length, b.length);
  const allow = allowance(len);
  if (allow === 0) return -1;
  if (!sameStart(a, b)) return -1;
  if (len === 4 && (a.length !== b.length || [...a].sort().join('') !== [...b].sort().join(''))) return -1;
  const d = damerau(a, b);
  return d <= allow ? d : -1;
}

/** Token comparison inside partial matches: exact, or a single typo in words of 6+ letters. */
function partialTokenMatch(a: string, b: string): boolean {
  if (a === b) return true;
  return Math.min(a.length, b.length) >= 6 && sameStart(a, b) && damerau(a, b) <= 1;
}

function sumTokenDistance(a: string[], b: string[]): number {
  if (a.length !== b.length) return -1;
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    const d = typoDistance(a[i], b[i]);
    if (d < 0) return -1;
    total += d;
  }
  return total;
}

function typoScore(inputCompact: string, inputTokens: string[], e: Entry): number {
  const scores: number[] = [];
  const whole = typoDistance(inputCompact, e.compact);
  if (whole >= 0) scores.push(whole);
  if (e.tokens.length > 1 && inputTokens.length === e.tokens.length) {
    const inOrder = sumTokenDistance(inputTokens, e.tokens);
    if (inOrder >= 0) scores.push(inOrder);
    const sorted = sumTokenDistance([...inputTokens].sort(), e.sorted);
    if (sorted >= 0) scores.push(sorted);
  }
  return scores.length ? Math.min(...scores) : -1;
}

/** Match each token of `small` to a distinct token of `big`; true if the match is accepted by the guards. */
function subsetMatch(small: string[], big: string[], generic: Set<string>): boolean {
  const used = new Set<number>();
  let significant = 0;
  for (const s of small) {
    let at = big.findIndex((b, i) => !used.has(i) && b === s);
    if (at < 0) at = big.findIndex((b, i) => !used.has(i) && partialTokenMatch(s, b));
    if (at < 0) return false;
    used.add(at);
    const b = big[at];
    if (generic.has(s) || generic.has(b)) continue;
    if (s.length < MIN_PARTIAL_TOKEN || b.length < MIN_PARTIAL_TOKEN) return false;
    significant++;
  }
  return significant > 0;
}

export function classify(prompt: Prompt, rawAnswer: string, usedAnswers: string[]): Classification {
  const input = normalize(rawAnswer);
  if (!input) return { tier: 'miss', canonical: null, reason: 'empty' };

  const { entries, generic, aliases } = buildIndex(prompt);
  const aliased = aliases.get(input);
  const inputs = aliased && aliased !== input ? [input, aliased] : [input];
  const tokens = input.split(' ');
  const compact = tokens.join('');

  let best: { kind: MatchKind; rank: number; canonical: string } | null = null;
  const consider = (kind: MatchKind, e: Entry) => {
    if (!best || e.rank < best.rank) best = { kind, rank: e.rank, canonical: e.canonical };
  };

  // Stages 1-3 are exact-ish: a stronger stage always wins, then the rarest tier.
  const simple: { kind: MatchKind; test: (e: Entry, inp: string, idx: number) => boolean }[] = [
    { kind: 'exact', test: (e, inp, idx) => idx === 0 && inp === e.norm },
    { kind: 'alias', test: (e, inp, idx) => idx > 0 && inp === e.norm },
    {
      kind: 'compact',
      test: (e, inp) => {
        const t = inp.split(' ');
        return t.join('') === e.compact || (t.length > 1 && t.length === e.tokens.length && [...t].sort().join(' ') === e.sorted.join(' '));
      },
    },
    {
      kind: 'plural',
      test: (e, inp) => {
        const fe = pluralForms(e.norm);
        return pluralForms(inp).some((x) => fe.includes(x));
      },
    },
  ];
  for (const stage of simple) {
    inputs.forEach((inp, idx) => {
      for (const e of entries) if (stage.test(e, inp, idx)) consider(stage.kind, e);
    });
    if (best) break;
  }

  // Stage 4: typo tolerance, closest first then rarest.
  if (!best) {
    let bestDist = Infinity;
    for (const e of entries) {
      const d = typoScore(compact, tokens, e);
      if (d < 0) continue;
      if (d < bestDist) {
        bestDist = d;
        best = null;
      }
      if (d === bestDist) consider('typo', e);
    }
  }

  // Stage 5: partial names. Ambiguous matches resolve to the most common tier.
  if (!best) {
    let pick: Entry | null = null;
    for (const e of entries) {
      const hit =
        (e.tokens.length > tokens.length && subsetMatch(tokens, e.tokens, generic)) ||
        (e.tokens.length > 1 && tokens.length > e.tokens.length && subsetMatch(e.tokens, tokens, generic));
      if (hit && (!pick || e.rank > pick.rank)) pick = e;
    }
    if (pick) best = { kind: 'partial', rank: pick.rank, canonical: pick.canonical };
  }

  const used = new Set(usedAnswers.map(normalize));
  if (!best) {
    if (used.has(input)) return { tier: 'miss', canonical: null, reason: 'repeat' };
    return { tier: 'miss', canonical: null, reason: 'unknown' };
  }
  const hit = best as { kind: MatchKind; rank: number; canonical: string };
  if (used.has(normalize(hit.canonical)) || used.has(input)) {
    return { tier: 'miss', canonical: hit.canonical, reason: 'repeat', matchKind: hit.kind };
  }
  return { tier: TIER_ORDER[hit.rank], canonical: hit.canonical, reason: 'ok', matchKind: hit.kind };
}
