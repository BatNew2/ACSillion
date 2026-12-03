'use client';

import { useEffect, useState } from 'react';
import type { GameState, TierKey, Turn } from '@/game/types';
import { TIERS } from '@/game/tiers';
import { shownAnswer } from '@/lib/display';
import { formatDistance } from './Hud';
import styles from './FinishScreen.module.css';

const GLYPH: Record<TierKey, string> = {
  legend: '▇',
  deepcut: '▆',
  rare: '▅',
  common: '▄',
  obvious: '▃',
  basic: '▂',
  miss: '▁',
};

function bestTurn(turns: Turn[]): Turn | null {
  let best: Turn | null = null;
  for (const t of turns) {
    if (t.tier === 'miss') continue;
    if (!best || t.pts > best.pts) best = t;
  }
  return best;
}

export function buildShareText(state: GameState, name: string): string {
  const d = formatDistance(state.distanceM);
  const head = `ACSILLION · ${name}`;
  const strip = state.turns.map((t) => GLYPH[t.tier]).join('');
  const best = bestTurn(state.turns);
  const lines = [head, `${d.value}${d.unit} · ${state.score} pts`, strip];
  if (best) lines.push(`best: ${TIERS[best.tier].label.toLowerCase()}`);
  return lines.join('\n');
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export interface RankInfo {
  rank: number;
  total: number;
}

interface Props {
  state: GameState;
  name: string;
  /** the player's standing today, null if it could not be worked out */
  today: RankInfo | null;
  onBoard: () => void;
  onNextPlayer: () => void;
  onAgain: () => void;
}

export default function FinishScreen({ state, name, today, onBoard, onNextPlayer, onAgain }: Props) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const d = formatDistance(state.distanceM);
  const best = bestTurn(state.turns);

  useEffect(() => {
    if (copied === 'idle') return;
    const id = window.setTimeout(() => setCopied('idle'), 2200);
    return () => window.clearTimeout(id);
  }, [copied]);

  const onCopy = async () => {
    const ok = await copyText(buildShareText(state, name));
    setCopied(ok ? 'ok' : 'fail');
  };

  return (
    <section className={styles.screen} aria-labelledby="finish-title">
      <div className={`frame lift ${styles.frame}`}>
        <div className={`panel lg ${styles.card}`}>
          <p className="label" id="finish-title">
            Drive complete
          </p>
          <p className={styles.who}>
            <span className={styles.name}>{name}</span>
            {today && (
              <span className={styles.rank}>
                #{today.rank} of {today.total} today
              </span>
            )}
          </p>

          <div className={styles.totals}>
            <div>
              <div className="label">Distance</div>
              <div className={styles.big}>
                {d.value}
                <span className={styles.unit}>{d.unit}</span>
              </div>
            </div>
            <div>
              <div className="label">Score</div>
              <div className={`${styles.big} ${styles.amber}`}>{state.score}</div>
            </div>
          </div>

          <ol className={styles.strip} aria-label="Result by prompt" style={{ ['--n' as string]: state.turns.length }}>
            {state.turns.map((t, i) => (
              <li
                key={i}
                className={styles.cell}
                style={{ background: TIERS[t.tier].color, ['--i' as string]: i }}
                title={`${i + 1}: ${TIERS[t.tier].label}`}
                aria-label={`${i + 1}: ${TIERS[t.tier].label}`}
              />
            ))}
          </ol>

          <ul className={styles.list}>
            {state.turns.map((t, i) => (
              <li key={i} className={styles.row}>
                <span className={styles.dot} style={{ background: TIERS[t.tier].color }} aria-hidden="true" />
                <span className={styles.ans}>{shownAnswer(t) ? `"${shownAnswer(t)}"` : '(no answer)'}</span>
                <span className={styles.pts} style={{ color: TIERS[t.tier].color }}>
                  +{t.pts}
                </span>
              </li>
            ))}
          </ul>

          <p className={styles.best}>
            {best ? (
              <>
                best answer <span style={{ color: TIERS[best.tier].color }}>&ldquo;{shownAnswer(best)}&rdquo;</span>
                <span className={styles.bestTier}> {TIERS[best.tier].label}</span>
              </>
            ) : (
              'no best answer this time. the road is long.'
            )}
          </p>

          <div className={styles.actions}>
            <button type="button" className="btn" onClick={onBoard} autoFocus>
              Leaderboard
            </button>
            <button type="button" className="btn" onClick={onNextPlayer}>
              Next player
            </button>
            <button type="button" className="btn ghost" onClick={onAgain}>
              Play again
            </button>
            <button type="button" className="btn ghost" onClick={onCopy}>
              {copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Copy failed' : 'Copy result'}
            </button>
          </div>
          <span className={`${styles.copyNote} ${copied === 'fail' ? styles.fail : ''}`} role="status" aria-live="polite">
            {copied === 'ok' ? 'copied to clipboard' : copied === 'fail' ? 'copy failed. select the text manually' : ''}
          </span>
        </div>
      </div>
    </section>
  );
}
