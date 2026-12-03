'use client';

import { useEffect, useRef } from 'react';
import { TIERS, TIER_ORDER } from '@/game/tiers';
import styles from './HowToPlay.module.css';

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function HowToPlay({ open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="how-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className={`frame lift ${styles.frame}`}>
        <div className={`panel lg ${styles.card}`}>
          <h2 id="how-title" className={styles.title}>
            How to play
          </h2>
          <ol className={styles.steps}>
            <li>A drive is a run of prompts. Each one asks you to name one thing.</li>
            <li>You get 25 seconds per prompt. Type an answer and press Enter.</li>
            <li>The rarer your answer, the further the car drives along the road.</li>
            <li>You cannot repeat an answer in one drive. Wrong or repeated answers cost nothing: try again until the clock runs out. Run out of time and the engine stalls.</li>
            <li>Enter your name first. Everyone plays the same prompts that day, so scores are fair to compare. Play as often as you like and pass the keyboard on: your best run lands on the leaderboard.</li>
          </ol>
          <ul className={styles.tiers} aria-label="Answer tiers, rarest first">
            {TIER_ORDER.map((k) => {
              const t = TIERS[k];
              return (
                <li key={k} className={styles.tier}>
                  <span className={styles.swatch} style={{ background: t.color }} aria-hidden="true" />
                  <span className={styles.name} style={{ color: t.color }}>
                    {t.label}
                  </span>
                  <span className={styles.nums}>
                    {t.pts} pts · {t.distance}m
                  </span>
                </li>
              );
            })}
          </ul>
          <button type="button" className="btn" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </dialog>
  );
}
