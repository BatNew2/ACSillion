import { useCountdown } from '@/hooks/useCountdown';
import type { Phase } from '@/game/types';
import styles from './PromptCard.module.css';

interface Props {
  text: string;
  index: number;
  total: number;
  phase: Phase;
  onCountdownDone: () => void;
  onCountdownStep: (n: number) => void;
}

function CountdownLine({ onDone, onStep }: { onDone: () => void; onStep: (n: number) => void }) {
  const n = useCountdown(3, 700, onDone, onStep);
  return (
    <p className={styles.count}>
      engine warming <span aria-hidden="true">·</span> the clock starts in{' '}
      <span key={n} className={styles.n}>
        {n}
      </span>
    </p>
  );
}

export default function PromptCard({ text, index, total, phase, onCountdownDone, onCountdownStep }: Props) {
  return (
    <div className={`${styles.wrap} ${phase === 'answering' ? styles.compact : ''}`}>
      <div className={`frame lift ${styles.frame}`}>
        <div className={`panel lg ${styles.card}`}>
          <p className="label">
            Prompt {index + 1} of {total}
          </p>
          <h2 className={styles.text}>{text}</h2>
          <p className={styles.hint}>
            <span aria-hidden="true">►</span> rarer answers drive further <span aria-hidden="true">►</span>
          </p>
        </div>
      </div>
      <div className={styles.status}>
        {phase === 'countdown' && <CountdownLine onDone={onCountdownDone} onStep={onCountdownStep} />}
      </div>
    </div>
  );
}
