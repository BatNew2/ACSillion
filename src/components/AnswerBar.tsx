'use client';

import { useEffect, useId, useRef, useState } from 'react';
import styles from './AnswerBar.module.css';

export type AnswerRejection = 'unknown' | 'repeat' | 'offline' | 'empty';

const REJECT_TEXT: Record<Exclude<AnswerRejection, 'empty'>, string> = {
  unknown: 'not on our map',
  repeat: 'already used',
  offline: 'judge offline · try an exact answer',
};

interface Props {
  /** false during the countdown: the bar is shown but locked */
  active: boolean;
  seconds: number;
  /** returns a rejection when the attempt was refused (the clock keeps running), null when accepted;
      a promise means the answer is being checked (the box locks until it settles) */
  onSubmit: (raw: string) => AnswerRejection | null | Promise<AnswerRejection | null>;
  /** time ran out: receives whatever is in the box, which the parent classifies once */
  onTimeout: (raw: string) => void;
}

export default function AnswerBar({ active, seconds, onSubmit, onTimeout }: Props) {
  const [value, setValue] = useState('');
  const [left, setLeft] = useState(seconds);
  const [ms, setMs] = useState(seconds * 1000);
  const inputRef = useRef<HTMLInputElement>(null);
  const sentRef = useRef(false);
  const valueRef = useRef('');
  const [tries, setTries] = useState(0);
  const [checking, setChecking] = useState(false);
  const checkingRef = useRef(false);
  const expiredRef = useRef(false);
  const [note, setNote] = useState<{ text: string; n: number; leaving?: boolean } | null>(null);
  const timeoutRef = useRef(onTimeout);
  const sendRef = useRef<() => void>(() => {});
  const id = useId();

  useEffect(() => {
    timeoutRef.current = onTimeout;
  });

  /* Keep the box focused from the moment it mounts (the countdown) through the answer, unless a modal is open;
     when a modal closes, focus returns here. Typing during the countdown is buffered (the box is never disabled). */
  useEffect(() => {
    const focus = () => {
      if (document.querySelector('dialog[open]')) return;
      inputRef.current?.focus({ preventScroll: true });
    };
    focus();
    const raf = window.requestAnimationFrame(focus);
    document.addEventListener('close', focus, true);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('close', focus, true);
    };
  }, [active]);

  /* While answering, keys pressed with focus elsewhere (a HUD button, the canvas) go to the answer box. */
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const input = inputRef.current;
      if (!input || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      const t = e.target;
      if (t === input) return;
      if (t instanceof HTMLElement) {
        if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
        const interactive = /^(BUTTON|A|SUMMARY)$/.test(t.tagName);
        if (interactive && (e.key === 'Enter' || e.key === ' ')) return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        input.focus({ preventScroll: true });
        sendRef.current();
      } else if (e.key.length === 1) {
        input.focus({ preventScroll: true }); /* the character then lands in the box */
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const deadline = performance.now() + seconds * 1000;
    const tick = window.setInterval(() => {
      const remain = Math.max(0, deadline - performance.now());
      setMs(remain);
      setLeft(Math.ceil(remain / 1000));
      if (remain <= 0) {
        window.clearInterval(tick);
        if (!sentRef.current || checkingRef.current) {
          sentRef.current = true;
          expiredRef.current = true;
          timeoutRef.current(valueRef.current);
        }
      }
    }, 100);
    return () => window.clearInterval(tick);
  }, [active, seconds]);

  useEffect(() => {
    if (!note?.leaving) return;
    const t = window.setTimeout(() => setNote(null), 200);
    return () => window.clearTimeout(t);
  }, [note]);

  /* the box is read-only while a check runs; make sure it still has focus once the check is over */
  useEffect(() => {
    if (!checking) inputRef.current?.focus({ preventScroll: true });
  }, [checking]);

  const change = (v: string) => {
    valueRef.current = v;
    setValue(v);
    setNote((p) => (p && !p.leaving ? { ...p, leaving: true } : p));
  };

  const send = () => {
    if (!active || sentRef.current) return;
    if (!valueRef.current.trim()) return;
    sentRef.current = true;
    const result = onSubmit(valueRef.current);
    if (result instanceof Promise) {
      checkingRef.current = true;
      setChecking(true);
      setNote(null);
      void result.then(settle, () => settle('unknown'));
      return;
    }
    settle(result);
  };

  const settle = (rejected: AnswerRejection | null) => {
    if (checkingRef.current) {
      checkingRef.current = false;
      /* time ran out while checking: the parent settles the turn itself, nothing left to do here */
      if (expiredRef.current) return;
      setChecking(false);
    }
    if (!rejected) return;
    /* refused: reopen the bar, clear the box, keep focus and keep the clock running */
    sentRef.current = false;
    change('');
    inputRef.current?.focus();
    if (rejected === 'empty') return;
    setTries((n) => n + 1);
    setNote((p) => ({ text: REJECT_TEXT[rejected], n: (p?.n ?? 0) + 1 }));
  };

  useEffect(() => {
    sendRef.current = send;
  });

  const urgent = active && left <= 5;
  const parity = tries % 2 ? 'B' : 'A';
  return (
    <form
      className={styles.bar}
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div className={styles.meta} aria-hidden="true">
        <span key={`note-${note?.n ?? 0}`} className={`${styles.note} ${note ? styles.noteOn : ''} ${note?.leaving ? styles.noteOut : ''}`}>
          {note?.text}
        </span>
        {tries >= 1 && <span key={`tries-${tries}`} className={`label ${styles.tries}`}>tries: {tries}</span>}
      </div>
      <div className={styles.meta} role="status">
        {checking && <span className={`${styles.note} ${styles.noteOn} ${styles.checking}`}>checking…</span>}
      </div>
      <div className={`frame lift ${styles.frame}`}>
        <div className={`panel lg ${styles.panel}`}>
          <div className={`${styles.timer} ${urgent ? styles.urgent : ''}`} role="timer" aria-label={`${left} seconds left`}>
            <span className="label">Time</span>
            <span className={styles.num}>{String(left).padStart(2, '0')}</span>
          </div>
          <div className={styles.field}>
            <label htmlFor={id} className="sr-only">
              Your answer
            </label>
            <input
              id={id}
              ref={inputRef}
              className={`${styles.input} ${note && !note.leaving ? styles[`miss${parity}`] : ''}`}
              type="text"
              value={value}
              onChange={(e) => change(e.target.value)}
              placeholder="type one answer…"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="go"
              maxLength={48}
              readOnly={checking}
              aria-busy={checking}
            />
          </div>
          <button type="submit" className="btn" disabled={!active || checking}>
            Drive
          </button>
        </div>
        <div className={styles.track} aria-hidden="true">
          <div className={`${styles.fill} ${urgent ? styles.fillUrgent : ''}`} style={{ transform: `scaleX(${ms / (seconds * 1000)})` }} />
        </div>
      </div>
    </form>
  );
}
