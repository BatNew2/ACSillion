'use client';

import { useEffect, useId, useRef } from 'react';
import Image from 'next/image';
import { MAX_NAME, cleanName } from '@/lib/leaderboard';
import IconButton from './IconButton';
import MusicIcon from './MusicIcon';
import TitleScene from './TitleScene';
import styles from './TitleScreen.module.css';

interface Props {
  /** the text in the name field */
  name: string;
  /** the name remembered from the last drive on this device ('' if none) */
  remembered: string;
  onName: (name: string) => void;
  onStart: (name: string) => void;
  onBoard: () => void;
  musicOn: boolean;
  onToggleMusic: () => void;
  onHelp: () => void;
}

export default function TitleScreen({ name, remembered, onName, onStart, onBoard, musicOn, onToggleMusic, onHelp }: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const ready = cleanName(name) !== '';

  /* a remembered name arrives after hydration: select it so typing replaces it */
  useEffect(() => {
    if (remembered) inputRef.current?.select();
  }, [remembered]);

  return (
    <section className={styles.title} aria-labelledby="wordmark">
      <TitleScene />
      <div className={styles.content}>
        <header className={styles.top}>
          <Image className={styles.crest} src="/acs-crest.png" alt="ACS Jakarta crest" width={180} height={180} priority />
          <h1 id="wordmark" className={styles.mark}>
            ACSILLION
          </h1>
          <p className={styles.sub}>THE DAILY DRIVE · ACS JAKARTA</p>
        </header>

        <div className={`frame lift ${styles.deckFrame}`}>
          <form
            className={`panel lg ${styles.deck}`}
            onSubmit={(e) => {
              e.preventDefault();
              if (ready) onStart(name);
            }}
          >
            <label htmlFor={inputId} className="label">
              Your name
            </label>
            <div className={styles.entry}>
              <div className={styles.field}>
                <input
                  id={inputId}
                  ref={inputRef}
                  className={styles.input}
                  type="text"
                  value={name}
                  onChange={(e) => onName(e.target.value)}
                  onFocus={(e) => e.currentTarget.select()}
                  placeholder="who is driving?"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="words"
                  spellCheck={false}
                  enterKeyHint="go"
                  maxLength={MAX_NAME}
                  autoFocus
                />
                {name !== '' && (
                  <button
                    type="button"
                    className={styles.clear}
                    aria-label="Clear name"
                    title="Clear name"
                    onClick={() => {
                      onName('');
                      inputRef.current?.focus();
                    }}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                )}
              </div>
              <button type="submit" className={`btn ${styles.start}`} disabled={!ready}>
                Start the drive <span aria-hidden="true">►</span>
              </button>
            </div>
            <div className={styles.row}>
              <button type="button" className="btn ghost sm" onClick={onBoard}>
                Leaderboard
              </button>
              <span className={styles.aux}>
                <IconButton label={musicOn ? 'Music on, click to mute' : 'Music off, click to enable'} pressed={musicOn} onClick={onToggleMusic}>
                  <MusicIcon on={musicOn} />
                </IconButton>
                <button type="button" className={styles.how} onClick={onHelp}>
                  How to play
                </button>
              </span>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
