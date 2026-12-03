import type { GameAction, GameState } from './types';

export const initialState: GameState = {
  phase: 'title',
  prompts: [],
  index: 0,
  turns: [],
  distanceM: 0,
  score: 0,
};

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START':
      if (state.phase !== 'title' || action.prompts.length === 0) return state;
      return {
        ...initialState,
        prompts: action.prompts,
        phase: 'intro',
      };
    case 'BEGIN_COUNTDOWN':
      return state.phase === 'intro' ? { ...state, phase: 'countdown' } : state;
    case 'BEGIN_ANSWERING':
      return state.phase === 'countdown' ? { ...state, phase: 'answering' } : state;
    case 'SUBMIT':
      if (state.phase !== 'answering') return state;
      return {
        ...state,
        phase: 'driving',
        turns: [...state.turns, action.turn],
        score: state.score + action.turn.pts,
        distanceM: state.distanceM + action.turn.distance,
      };
    case 'ARRIVED':
      return state.phase === 'driving' ? { ...state, phase: 'result' } : state;
    case 'NEXT': {
      if (state.phase !== 'result') return state;
      const next = state.index + 1;
      if (next >= state.prompts.length) return { ...state, phase: 'finish' };
      return { ...state, index: next, phase: 'intro' };
    }
    case 'TO_TITLE':
      return initialState;
  }
}
