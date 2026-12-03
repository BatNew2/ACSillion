import type { ReactNode } from 'react';
import styles from './IconButton.module.css';

interface Props {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  children: ReactNode;
}

export default function IconButton({ label, onClick, pressed, children }: Props) {
  return (
    <button
      type="button"
      className={styles.btn}
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
    >
      {children}
    </button>
  );
}
