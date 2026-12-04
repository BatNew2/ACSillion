export type TierKey = 'legend' | 'deepcut' | 'rare' | 'common' | 'obvious' | 'basic' | 'miss';
export type AnswerTier = Exclude<TierKey, 'miss'>;

export interface Tier {
  key: TierKey;
  label: string;
  pts: number;
  /** metres driven for this tier */
  distance: number;
  color: string;
  flavor: string[];
}

export interface Prompt {
  id: string;
  text: string;
  answers: Partial<Record<AnswerTier, string[]>>;
  /** variant -> canonical answer */
  aliases?: Record<string, string>;
  /** When the local classifier misses, ask the server-side judge whether the answer means one of the answers. */
  semanticJudge?: true;
}

export interface Zone {
  id: number;
  file: string;
  side: 'left' | 'right';
  startM: number;
  palette: [string, string, string, string];
}

export interface Turn {
  promptId: string;
  answer: string;
  /** The answer it was counted as, when a fuzzy match resolved it. */
  canonical?: string;
  tier: TierKey;
  pts: number;
  distance: number;
}

export type Phase = 'title' | 'intro' | 'countdown' | 'answering' | 'driving' | 'result' | 'finish';

export interface GameState {
  phase: Phase;
  prompts: Prompt[];
  index: number;
  turns: Turn[];
  distanceM: number;
  score: number;
}

export type GameAction =
  | { type: 'START'; prompts: Prompt[] }
  | { type: 'BEGIN_COUNTDOWN' }
  | { type: 'BEGIN_ANSWERING' }
  | { type: 'SUBMIT'; turn: Turn }
  | { type: 'ARRIVED' }
  | { type: 'NEXT' }
  | { type: 'TO_TITLE' };
