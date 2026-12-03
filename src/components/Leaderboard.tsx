'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { TIERS } from '@/game/tiers';
import { BOARD_SIZE, nameKey, rankBoard, type BoardEntry } from '@/lib/leaderboard';
import { formatDistance } from './Hud';
import styles from './Leaderboard.module.css';

type Tab = 'today' | 'all';
const TABS: { key: Tab; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'all', label: 'All time' },
];
const MEDAL = ['gold', 'silver', 'bronze'] as const;
const MEDAL_NAME = ['gold', 'silver', 'bronze'];

interface Props {
  entries: BoardEntry[];
  /** Jakarta date key of today */
  dateKey: string;
  /** the player whose row is highlighted (when opened from the finish screen) */
  highlight: string | null;
  onClose: () => void;
  onReset: () => void;
}

/** Mounted only while open; shows itself as a modal dialog. */
export default function Leaderboard({ entries, dateKey, highlight, onClose, onReset }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const mineRef = useRef<HTMLTableRowElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const uid = useId();
  const [tab, setTab] = useState<Tab>('today');
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const dlg = ref.current;
    if (dlg && !dlg.open) dlg.showModal();
  }, []);

  const rows = useMemo(
    () => rankBoard(entries, tab === 'today' ? dateKey : null).slice(0, BOARD_SIZE),
    [entries, dateKey, tab],
  );
  const mine = highlight ? nameKey(highlight) : null;

  useEffect(() => {
    mineRef.current?.scrollIntoView({ block: 'nearest' });
  }, [tab]);

  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);

  const onTabKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
    setTab(TABS[next].key);
    tabRefs.current[next]?.focus();
  };

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={`${uid}-title`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className={`frame lift ${styles.frame}`}>
        <div className={`panel lg ${styles.card}`}>
          <div className={styles.head}>
            <h2 id={`${uid}-title`} className={styles.title}>
              Leaderboard
            </h2>
            <div className={styles.tabs} role="tablist" aria-label="Leaderboard range">
              {TABS.map((t, i) => (
                <button
                  key={t.key}
                  ref={(el) => {
                    tabRefs.current[i] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`${uid}-tab-${t.key}`}
                  aria-selected={tab === t.key}
                  aria-controls={`${uid}-panel`}
                  tabIndex={tab === t.key ? 0 : -1}
                  className={`${styles.tab} ${tab === t.key ? styles.tabOn : ''}`}
                  onClick={() => setTab(t.key)}
                  onKeyDown={(e) => onTabKey(e, i)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${tab}`} className={styles.body}>
            {rows.length === 0 ? (
              <p className={styles.empty}>no drives yet. be the first.</p>
            ) : (
              <div className={styles.scroll} tabIndex={0} aria-label="Scores, best run per player">
                <table className={styles.table}>
                  <caption className="sr-only">
                    {tab === 'today' ? "Today's" : 'All-time'} scores, best run per player
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col" className={styles.cRank}>
                        #
                      </th>
                      <th scope="col" className={styles.cName}>
                        Name
                      </th>
                      <th scope="col" className={styles.cNum}>
                        Score
                      </th>
                      <th scope="col" className={styles.cNum}>
                        Dist
                      </th>
                      <th scope="col" className={styles.cBest}>
                        Best answer
                      </th>
                      <th scope="col" className={styles.cStrip}>
                        Drive
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const isMine = mine !== null && nameKey(r.name) === mine;
                      const d = formatDistance(r.entry.distanceM);
                      const tier = TIERS[r.entry.bestTier];
                      return (
                        <tr
                          key={nameKey(r.name)}
                          ref={isMine ? mineRef : undefined}
                          className={isMine ? styles.mine : undefined}
                          aria-current={isMine ? 'true' : undefined}
                        >
                          <td className={styles.cRank}>
                            {r.rank <= 3 ? (
                              <span className={`${styles.medal} ${styles[MEDAL[r.rank - 1]]}`}>
                                <span className="sr-only">{MEDAL_NAME[r.rank - 1]} </span>
                                {r.rank}
                              </span>
                            ) : (
                              <span className={styles.plain}>{r.rank}</span>
                            )}
                          </td>
                          <td className={styles.cName}>
                            <span className={styles.who}>{r.name}</span>
                            <span className={styles.runs}>runs: {r.runs}</span>
                          </td>
                          <td className={`${styles.cNum} ${styles.score}`}>{r.entry.score}</td>
                          <td className={styles.cNum}>
                            {d.value}
                            <span className={styles.unit}>{d.unit}</span>
                          </td>
                          <td className={styles.cBest}>
                            {r.entry.bestAnswer ? (
                              <span className={styles.ans} style={{ color: tier.color }} title={`${r.entry.bestAnswer} · ${tier.label}`}>
                                {r.entry.bestAnswer}
                              </span>
                            ) : (
                              <span className={styles.none}>none</span>
                            )}
                          </td>
                          <td className={styles.cStrip}>
                            <span className={styles.strip} role="img" aria-label={r.entry.tiers.map((t) => TIERS[t].label).join(', ')}>
                              {r.entry.tiers.map((t, i) => (
                                <span key={i} className={styles.sq} style={{ background: TIERS[t].color }} />
                              ))}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <p className="sr-only" role="status" aria-live="polite">
            {rows.length === 0 ? 'No drives yet.' : `${rows.length} ${rows.length === 1 ? 'player' : 'players'} shown.`}
          </p>

          <div className={styles.foot}>
            {confirming ? (
              <div className={styles.confirm}>
                <p className={styles.warn} role="alert">
                  clear all scores? this can&apos;t be undone
                </p>
                <button ref={cancelRef} type="button" className="btn ghost sm" onClick={() => setConfirming(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={`btn sm ${styles.danger}`}
                  onClick={() => {
                    onReset();
                    setConfirming(false);
                  }}
                >
                  Clear
                </button>
              </div>
            ) : (
              <>
                <button type="button" className={styles.reset} onClick={() => setConfirming(true)} disabled={entries.length === 0}>
                  Reset board
                </button>
                <button type="button" className="btn" onClick={onClose}>
                  Close
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
