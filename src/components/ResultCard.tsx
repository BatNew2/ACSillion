'use client';

import { useEffect, useRef } from 'react';
import type { Turn } from '@/game/types';
import { TIERS } from '@/game/tiers';
import TierIcon from './TierIcon';
import { shownAnswer, useMorph } from '@/lib/display';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import styles from './ResultCard.module.css';

export type ResultReason = 'ok' | 'empty' | 'unknown' | 'repeat' | 'timeout';

const REASON_TEXT: Record<Exclude<ResultReason, 'ok'>, string> = {
  repeat: 'already used',
  unknown: 'not on our map',
  empty: 'no answer given',
  timeout: 'out of time',
};

interface Props {
  turn: Turn;
  reason: ResultReason;
  flavor: string;
  last: boolean;
  onNext: () => void;
}

export default function ResultCard({ turn, reason, flavor, last, onNext }: Props) {
  const tier = TIERS[turn.tier];
  const full = shownAnswer(turn);
  /* a late Enter from answering must not skip the card: ignore activation right after it appears */
  const shownAt = useRef(Infinity);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);
  const next = () => {
    if (performance.now() - shownAt.current < 400) return;
    onNext();
  };
  const frame = useMorph(turn.canonical ? turn.answer : '', full, useReducedMotion());
  return (
    <div className={`${styles.wrap} ${turn.tier === 'legend' ? styles.glow : ''}`}>
      <div className={`frame lift ${styles.frame}`}>
        <div className={`panel lg ${styles.card}`} style={{ ['--tier' as string]: tier.color }}>
          <div className={styles.head}>
            <span className={styles.icon}>
              <TierIcon tier={turn.tier} cell="5px" />
            </span>
            <div className={styles.titles}>
              <h2 className={styles.tier}>{tier.label}</h2>
              <p className={styles.answer}>
                {full ? (
                  <>
                    &ldquo;
                    <span className={styles.morph}>
                      <span className={styles.sizer} aria-hidden="true">
                        {full}
                      </span>
                      <span className={styles.frame} aria-hidden="true">
                        {frame}
                      </span>
                      <span className="sr-only">{full}</span>
                    </span>
                    &rdquo;
                  </>
                ) : (
                  <span className={styles.none}>no answer</span>
                )}
                {reason !== 'ok' && <span className={styles.reason}>{REASON_TEXT[reason]}</span>}
              </p>
            </div>
          </div>
          <p className={styles.stats}>
            +{turn.pts} PTS <span aria-hidden="true">·</span> drive {turn.distance}m
          </p>
          <p className={styles.flavor}>{flavor}</p>
          <button type="button" className={`btn ${styles.next}`} onClick={next} autoFocus>
            {last ? 'See results' : 'Next turn'} <span aria-hidden="true">►</span>
          </button>
        </div>
      </div>
    </div>
  );
}
