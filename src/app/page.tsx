'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { gameReducer, initialState } from '@/game/reducer';
import { TIERS, pickFlavor } from '@/game/tiers';
import type { Prompt, TierKey } from '@/game/types';
import { PROMPTS } from '@/data/prompts';
import World from '@/components/World';
import TitleScreen from '@/components/TitleScreen';
import Hud from '@/components/Hud';
import PromptCard from '@/components/PromptCard';
import AnswerBar, { type AnswerRejection } from '@/components/AnswerBar';
import ResultCard, { type ResultReason } from '@/components/ResultCard';
import FinishScreen, { type RankInfo } from '@/components/FinishScreen';
import Leaderboard from '@/components/Leaderboard';
import HowToPlay from '@/components/HowToPlay';
import { classify, type Classification } from '@/lib/classify';
import { JUDGE_CLIENT_TIMEOUT_MS, fetchJudge } from '@/lib/judge';
import { shownAnswer } from '@/lib/display';
import { addUsed, usedFor, type UsedAnswers } from '@/lib/used';
import { hashString, jakartaDateKey, pickDrive } from '@/lib/daily';
import { cleanName, makeEntry, nameKey, rankBoard, type BoardEntry } from '@/lib/leaderboard';
import { addBoardEntry, loadBoard, saveName, setMusicPref, setSoundPref } from '@/lib/storage';
import {
  playEngine,
  playGo,
  playReject,
  playSubmit,
  playTick,
  playTier,
  setSoundEnabled,
  unlockAudio,
} from '@/lib/sound';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSoundPref } from '@/hooks/useSoundPref';
import { useMusicPref } from '@/hooks/useMusicPref';
import { setMusicEnabled, setMusicMode, stopMusic } from '@/lib/music';
import { useStoredName } from '@/hooks/useStoredName';
import styles from './game.module.css';

const ANSWER_SECONDS = 25;

const MISS_FLAVOR: Record<Exclude<ResultReason, 'ok'>, string[]> = {
  timeout: ['the clock ran out. the car stays put.', 'too slow. the light went green without you.'],
  empty: ['nothing typed. the engine just idled.', 'a blank answer. no fuel, no distance.'],
  unknown: ['that road is not on any map we have.', 'no such turn. the car stays put.'],
  repeat: ['you already took that road this drive.', 'same exit twice. the car stays put.'],
};

interface TurnView {
  reason: ResultReason;
  flavor: string;
}

export default function Page() {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  const [targetM, setTargetM] = useState(0);
  const [driveId, setDriveId] = useState(0);
  const [driveTier, setDriveTier] = useState<TierKey | null>(null);
  const [liveM, setLiveM] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  /* the name field's text; null until the player edits it (then the remembered name shows) */
  const [draft, setDraft] = useState<string | null>(null);
  /* the name of the current drive's driver */
  const [player, setPlayer] = useState('');
  const [board, setBoard] = useState<BoardEntry[]>([]);
  const [boardOpen, setBoardOpen] = useState(false);
  const [today, setToday] = useState<RankInfo | null>(null);
  const [rejectNote, setRejectNote] = useState<{ text: string; n: number } | null>(null);
  const [view, setView] = useState<TurnView>({ reason: 'ok', flavor: '' });

  const soundOn = useSoundPref();
  const musicOn = useMusicPref();
  /* browsers block autoplay: the music only starts after the first click or keypress */
  const [armed, setArmed] = useState(false);
  const reduced = useReducedMotion();
  const remembered = useStoredName();
  const nameText = draft ?? remembered;

  /* answers taken this drive, kept per prompt: the same word may be used again on a different prompt */
  const usedRef = useRef<UsedAnswers>({});
  const judgeBusyRef = useRef(false);
  /* the timer ran out while a judge check was still in flight: that check settles the turn */
  const graceRef = useRef(false);
  const lockRef = useRef(false);
  const judgeRef = useRef(0);
  const judgeAbortRef = useRef<AbortController | null>(null);
  const dateKeyRef = useRef('');
  const savedRef = useRef(false);
  const latest = useRef({ state, soundOn });
  useEffect(() => {
    latest.current = { state, soundOn };
  });
  useEffect(() => {
    setSoundEnabled(soundOn);
  }, [soundOn]);
  useEffect(() => {
    const go = () => {
      unlockAudio();
      setArmed(true);
    };
    window.addEventListener('pointerdown', go, { once: true });
    window.addEventListener('keydown', go, { once: true });
    return () => {
      window.removeEventListener('pointerdown', go);
      window.removeEventListener('keydown', go);
    };
  }, []);
  useEffect(() => {
    setMusicEnabled(armed && musicOn);
  }, [armed, musicOn]);
  useEffect(() => () => stopMusic(), []);
  useEffect(() => () => judgeAbortRef.current?.abort(), []);

  /* intro card -> countdown */
  useEffect(() => {
    if (state.phase !== 'intro') return;
    const id = window.setTimeout(() => dispatch({ type: 'BEGIN_COUNTDOWN' }), reduced ? 900 : 1200);
    return () => window.clearTimeout(id);
  }, [state.phase, state.index, reduced]);

  /* safety net: never leave the player stuck in "driving" */
  useEffect(() => {
    if (state.phase !== 'driving') return;
    const id = window.setTimeout(() => dispatch({ type: 'ARRIVED' }), 9000);
    return () => window.clearTimeout(id);
  }, [state.phase, driveId]);

  const startGame = useCallback((rawName: string) => {
    const name = cleanName(rawName);
    if (!name) return;
    unlockAudio();
    saveName(name);
    setPlayer(name);
    const key = jakartaDateKey(new Date());
    dateKeyRef.current = key;
    savedRef.current = false;
    usedRef.current = {};
    judgeBusyRef.current = false;
    graceRef.current = false;
    lockRef.current = false;
    setToday(null);
    setTargetM(0);
    setLiveM(0);
    dispatch({ type: 'START', prompts: pickDrive(PROMPTS, key) });
  }, []);

  /* a finished drive goes on this device's leaderboard; works out where the player stands today */
  const finishDrive = useCallback(() => {
    const s = latest.current.state;
    if (savedRef.current) return;
    savedRef.current = true;
    const key = dateKeyRef.current;
    const entry = makeEntry(player, s.turns, s.score, s.distanceM, key, Date.now());
    const next = addBoardEntry(entry);
    setBoard(next);
    const rows = rankBoard(next, key);
    const row = rows.find((r) => nameKey(r.name) === nameKey(entry.name));
    setToday(row ? { rank: row.rank, total: rows.length } : null);
  }, [player]);

  const onNext = useCallback(() => {
    const s = latest.current.state;
    if (s.phase === 'result' && s.index + 1 >= s.prompts.length) finishDrive();
    dispatch({ type: 'NEXT' });
  }, [finishDrive]);

  const openBoard = () => {
    setBoard(loadBoard());
    setBoardOpen(true);
  };

  const reject = useCallback((why: AnswerRejection): AnswerRejection => {
    playReject();
    const text = why === 'repeat' ? 'Already used' : why === 'offline' ? 'Judge offline' : 'Not on our map';
    setRejectNote((r) => ({ text, n: (r?.n ?? 0) + 1 }));
    return why;
  }, []);

  /* Commits the turn: `answer` is what the player typed, `result` how it was classified. */
  const accept = useCallback((prompt: Prompt, answer: string, result: Classification, timedOut: boolean) => {
    const s = latest.current.state;
    lockRef.current = true;
    setRejectNote(null);
    const tier = TIERS[result.tier];
    if (result.tier !== 'miss') {
      usedRef.current = addUsed(usedRef.current, prompt.id, answer, ...(result.canonical ? [result.canonical] : []));
    }
    const reason: ResultReason = result.reason === 'ok' ? 'ok' : timedOut ? 'timeout' : result.reason;
    const seed = hashString(`${prompt.id}:${answer}`);
    const flavor =
      reason === 'ok' ? pickFlavor(result.tier, seed) : MISS_FLAVOR[reason][seed % MISS_FLAVOR[reason].length];
    setView({ reason, flavor });
    setDriveTier(result.tier);
    setDriveId((d) => d + 1);
    setTargetM(s.distanceM + tier.distance);
    dispatch({
      type: 'SUBMIT',
      turn: {
        promptId: prompt.id,
        answer,
        ...(result.tier !== 'miss' && result.canonical ? { canonical: result.canonical } : {}),
        tier: result.tier,
        pts: tier.pts,
        distance: tier.distance,
      },
    });
    playSubmit();
    window.setTimeout(playEngine, 160);
  }, []);

  /* A local miss on a semantic-judge prompt: ask the server. A match is classified as if the player had typed
     that canonical answer; no match is an ordinary wrong answer; an unreachable judge is reported as offline.
     If the timer runs out while the check is in flight (graceRef), the check still settles the turn: a match
     is accepted, anything else is a timeout miss. */
  const judge = useCallback(
    async (prompt: Prompt, answer: string, index: number): Promise<AnswerRejection | null> => {
      const ticket = ++judgeRef.current;
      const controller = new AbortController();
      judgeAbortRef.current = controller;
      judgeBusyRef.current = true;
      const timer = window.setTimeout(() => controller.abort(), JUDGE_CLIENT_TIMEOUT_MS);
      const verdict = await fetchJudge(prompt.id, answer, controller.signal);
      window.clearTimeout(timer);
      if (ticket !== judgeRef.current) return null;
      judgeBusyRef.current = false;
      const grace = graceRef.current;
      graceRef.current = false;
      const s = latest.current.state;
      /* the turn ended (new prompt, restart) while we waited: the late result is ignored */
      if (lockRef.current || s.phase !== 'answering' || s.index !== index) return null;
      const used = usedFor(usedRef.current, prompt.id);
      const result = verdict.status === 'match' ? classify(prompt, verdict.match, used) : null;
      if (result && result.reason === 'ok') {
        accept(prompt, answer, result, false);
        return null;
      }
      if (grace) {
        accept(prompt, answer, classify(prompt, answer, used), true);
        return null;
      }
      return reject(verdict.status === 'offline' ? 'offline' : result?.reason === 'repeat' ? 'repeat' : 'unknown');
    },
    [accept, reject],
  );

  /* Returns the rejection reason when the attempt is not accepted (no turn is submitted, the clock keeps
     running); null when the turn was submitted; a promise while the judge is checking. On timeout the text
     is classified once and always submits (unless a judge check is in flight: see judge). */
  const submit = useCallback((raw: string, timedOut = false): AnswerRejection | null | Promise<AnswerRejection | null> => {
    const s = latest.current.state;
    if (s.phase !== 'answering' || lockRef.current) return null;
    const prompt = s.prompts[s.index];
    const answer = raw.trim();
    if (timedOut && judgeBusyRef.current) {
      graceRef.current = true;
      return null;
    }
    const used = usedFor(usedRef.current, prompt.id);
    const result = classify(prompt, answer, used);
    if (!timedOut && result.reason !== 'ok') {
      if (!answer) return 'empty';
      /* nothing letter-like to compare (punctuation, emoji, other scripts): refused, never sent to the judge */
      if (result.reason === 'empty') return reject('unknown');
      if (result.reason === 'unknown' && prompt.semanticJudge) return judge(prompt, answer, s.index);
      return reject(result.reason === 'repeat' ? 'repeat' : 'unknown');
    }
    accept(prompt, answer, result, timedOut);
    return null;
  }, [accept, judge, reject]);

  const onTimeout = useCallback((raw: string) => {
    submit(raw, true);
  }, [submit]);

  const onArrived = useCallback(() => {
    const s = latest.current.state;
    const last = s.turns[s.turns.length - 1];
    if (s.phase !== 'driving') return;
    if (last) playTier(last.tier);
    dispatch({ type: 'ARRIVED' });
  }, []);

  const onDistance = useCallback((m: number) => setLiveM(Math.round(m)), []);

  const onCountdownDone = useCallback(() => {
    lockRef.current = false;
    judgeBusyRef.current = false;
    graceRef.current = false;
    setRejectNote(null);
    playGo();
    dispatch({ type: 'BEGIN_ANSWERING' });
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    unlockAudio();
    setSoundPref(next);
    setSoundEnabled(next);
    if (next) window.setTimeout(playTick, 60);
  };

  const toggleMusic = () => {
    unlockAudio();
    setMusicPref(!musicOn);
  };

  const toTitle = () => {
    setTargetM(0);
    setLiveM(0);
    dispatch({ type: 'TO_TITLE' });
  };

  const nextPlayer = () => {
    setDraft('');
    toTitle();
  };

  const playAgain = () => {
    toTitle();
    window.setTimeout(() => startGame(player), 0);
  };

  const { phase } = state;
  useEffect(() => {
    setMusicMode(phase === 'title' ? 'title' : 'full');
  }, [phase]);
  const turn = state.turns[state.turns.length - 1];
  const prompt = state.prompts[state.index];
  const inRound = phase !== 'title' && phase !== 'finish';
  const lastPts = phase === 'driving' && turn ? turn.pts : 0;
  const shownDistance = phase === 'driving' ? Math.max(liveM, state.distanceM - (turn?.distance ?? 0)) : state.distanceM;
  const sign =
    (phase === 'driving' || phase === 'result') && turn
      ? { text: shownAnswer(turn) || 'no answer', from: turn.canonical ? turn.answer : undefined, color: TIERS[turn.tier as TierKey].color }
      : null;

  let announce = '';
  if (phase === 'answering' && prompt) announce = `Prompt ${state.index + 1} of ${state.prompts.length}: ${prompt.text}. Type one answer.`;
  if (phase === 'answering' && rejectNote) announce = `${rejectNote.text}${rejectNote.n % 2 ? '.' : ''} Try again.`;
  if (phase === 'result' && turn) {
    const why = view.reason === 'ok' ? '' : ` ${view.reason === 'repeat' ? 'Already used.' : view.reason === 'unknown' ? 'Not on our map.' : view.reason === 'timeout' ? 'Out of time.' : 'No answer.'}`;
    announce = `${TIERS[turn.tier].label}.${shownAnswer(turn) ? ` ${shownAnswer(turn)}.` : ''}${why} Plus ${turn.pts} points, ${turn.distance} metres. ${view.flavor}`;
  }
  if (phase === 'finish')
    announce = `Drive complete, ${player}. ${state.score} points over ${state.distanceM} metres.${today ? ` Number ${today.rank} of ${today.total} today.` : ''}`;

  return (
    <>
      <div className={styles.world}>
        <World
          targetM={targetM}
          driveId={driveId}
          phase={phase}
          sign={sign}
          driveTier={driveTier}
          reducedMotion={reduced}
          onArrived={onArrived}
          onDistance={onDistance}
        />
      </div>

      {inRound && prompt && (
        <div className={styles.shell}>
          <Hud
            player={player}
            distanceM={shownDistance}
            score={state.score - lastPts}
            pop={phase === 'result' && turn && (turn.tier === 'deepcut' || turn.tier === 'legend') ? { key: state.index, color: TIERS[turn.tier].color } : null}
            index={state.index}
            total={state.prompts.length}
            turns={phase === 'driving' ? state.turns.slice(0, -1) : state.turns}
            soundOn={soundOn}
            onToggleSound={toggleSound}
            musicOn={musicOn}
            onToggleMusic={toggleMusic}
            onHelp={() => setHelpOpen(true)}
          />
          <div className={styles.stage}>
            {(phase === 'intro' || phase === 'countdown' || phase === 'answering') && (
              <PromptCard
                key={`prompt-${state.index}`}
                text={prompt.text}
                index={state.index}
                total={state.prompts.length}
                phase={phase}
                onCountdownDone={onCountdownDone}
                onCountdownStep={playTick}
              />
            )}
            {(phase === 'countdown' || phase === 'answering') && (
              <AnswerBar
                key={`answer-${state.index}`}
                active={phase === 'answering'}
                seconds={ANSWER_SECONDS}
                onSubmit={(raw) => submit(raw)}
                onTimeout={onTimeout}
              />
            )}
            {phase === 'result' && turn && (
              <ResultCard
                key={`result-${state.index}`}
                turn={turn}
                reason={view.reason}
                flavor={view.flavor}
                last={state.index + 1 >= state.prompts.length}
                onNext={onNext}
              />
            )}
          </div>
        </div>
      )}

      {phase === 'finish' && (
        <FinishScreen state={state} name={player} today={today} onBoard={openBoard} onNextPlayer={nextPlayer} onAgain={playAgain} />
      )}
      {phase === 'title' && (
        <TitleScreen
          name={nameText}
          remembered={remembered}
          onName={setDraft}
          onStart={startGame}
          onBoard={openBoard}
          musicOn={musicOn}
          onToggleMusic={toggleMusic}
          onHelp={() => setHelpOpen(true)}
        />
      )}

      {boardOpen && (
        <Leaderboard
          entries={board}
          dateKey={jakartaDateKey(new Date())}
          highlight={phase === 'finish' ? player : null}
          onClose={() => setBoardOpen(false)}
        />
      )}
      <HowToPlay open={helpOpen} onClose={() => setHelpOpen(false)} />
      <div className="sr-only" aria-live="polite" role="status">
        {announce}
      </div>
      <div className="scanlines" aria-hidden="true" />
    </>
  );
}
