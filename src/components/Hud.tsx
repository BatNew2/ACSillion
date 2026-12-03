import type { Turn } from '@/game/types';
import { TIERS } from '@/game/tiers';
import IconButton from './IconButton';
import MusicIcon from './MusicIcon';
import PixelBitmap from './PixelBitmap';
import styles from './Hud.module.css';

const SPEAKER_ON = [
  '...#....',
  '..##.#..',
  '####..#.',
  '####.#.#',
  '####.#.#',
  '####..#.',
  '..##.#..',
  '...#....',
];
const SPEAKER_OFF = [
  '...#....',
  '..##....',
  '####.#.#',
  '####..#.',
  '####..#.',
  '####.#.#',
  '..##....',
  '...#....',
];
const HELP = [
  '.####.',
  '##..##',
  '....##',
  '..###.',
  '..##..',
  '......',
  '..##..',
  '..##..',
];

export function formatDistance(m: number): { value: string; unit: string } {
  if (m >= 1000) return { value: (m / 1000).toFixed(1), unit: 'km' };
  return { value: String(Math.round(m)), unit: 'm' };
}

interface Props {
  player: string;
  distanceM: number;
  score: number;
  /** deepcut / legend answers make the score number pop */
  pop?: { key: number; color: string } | null;
  index: number;
  total: number;
  turns: Turn[];
  soundOn: boolean;
  onToggleSound: () => void;
  musicOn: boolean;
  onToggleMusic: () => void;
  onHelp: () => void;
}

export default function Hud({ player, distanceM, score, pop, index, total, turns, soundOn, onToggleSound, musicOn, onToggleMusic, onHelp }: Props) {
  const d = formatDistance(distanceM);
  const current = Math.min(index + 1, total);
  return (
    <header className={styles.hud}>
      <div className={`frame ${styles.dist}`}>
        <div className="panel">
          <div className="label">Distance</div>
          <div className={styles.value}>
            <span>{d.value}</span>
            <span className={styles.unit}>{d.unit}</span>
          </div>
        </div>
      </div>

      <div className={styles.pips}>
        <div className={`frame ${styles.pipFrame}`}>
          <div className={`panel ${styles.pipPanel}`}>
            <div className="label">
              Prompt {current} of {total}
            </div>
            <ol className={styles.squares} aria-hidden="true">
              {Array.from({ length: total }, (_, i) => {
                const turn = turns[i];
                const style = turn ? { background: TIERS[turn.tier].color, borderColor: TIERS[turn.tier].color } : undefined;
                const cls = turn ? styles.done : i === index ? styles.now : styles.todo;
                return <li key={i} className={`${styles.sq} ${cls}`} style={style} />;
              })}
            </ol>
          </div>
        </div>
        <span className={styles.player} title={player}>
          <span className="sr-only">Driver: </span>
          <span className={styles.playerName}>{player}</span>
        </span>
      </div>

      <div className={`frame ${styles.score}`}>
        <div className={`panel ${styles.scorePanel}`}>
          <div className="label">Score</div>
          <div className={styles.value}>
            <span key={pop ? pop.key : 'still'} className={pop ? styles.pop : undefined} style={pop ? { color: pop.color } : undefined}>
              {score}
            </span>
          </div>
        </div>
      </div>

      <div className={styles.tools}>
        <IconButton label={soundOn ? 'Sound on, click to mute' : 'Sound off, click to enable'} pressed={soundOn} onClick={onToggleSound}>
          <PixelBitmap rows={soundOn ? SPEAKER_ON : SPEAKER_OFF} palette={{ '#': 'currentColor' }} cell="3px" />
        </IconButton>
        <IconButton label={musicOn ? 'Music on, click to mute' : 'Music off, click to enable'} pressed={musicOn} onClick={onToggleMusic}>
          <MusicIcon on={musicOn} />
        </IconButton>
        <IconButton label="How to play" onClick={onHelp}>
          <PixelBitmap rows={HELP} palette={{ '#': 'currentColor' }} cell="3px" />
        </IconButton>
      </div>
    </header>
  );
}
