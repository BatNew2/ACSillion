'use client';

import { useEffect, useRef } from 'react';
import { TARGET_W, posterise } from '@/game/render/zones';
import { loadImage, pixelate } from '@/game/pixelate';
import PixelBitmap from './PixelBitmap';
import styles from './TitleScreen.module.css';

/* ---- bitmaps (module-level, built once) ---- */

/** Side-view car facing right, 26x14, mirroring the in-game sprite. */
function carRows(): string[] {
  const W = 26;
  const H = 14;
  const g: string[][] = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = c;
  };
  // outline, then fills
  rect(9, 0, 7, 1, 'k');
  rect(8, 1, 9, 1, 'k');
  rect(7, 2, 11, 1, 'k');
  rect(6, 3, 14, 2, 'k');
  rect(1, 5, 24, 7, 'k');
  rect(9, 1, 7, 1, 'r');
  rect(8, 2, 9, 1, 'r');
  rect(7, 3, 12, 1, 'r');
  rect(2, 6, 22, 5, 'r');
  rect(2, 6, 22, 1, 'h');
  rect(2, 10, 22, 1, 'R');
  rect(8, 2, 3, 3, 'g');
  rect(12, 2, 5, 3, 'g');
  rect(17, 3, 2, 2, 'g');
  rect(12, 6, 1, 4, 'R');
  rect(24, 6, 2, 2, 'W');
  rect(0, 6, 2, 2, 'T');
  // wheels
  for (const cx of [5, 20]) {
    rect(cx - 3, 9, 7, 5, 'b');
    rect(cx - 2, 8, 5, 6, 'b');
    rect(cx - 1, 11, 3, 1, 'S');
  }
  return g.slice(0, H).map((r) => r.join(''));
}

const CAR = carRows();
const CAR_PALETTE = {
  k: '#3a0e15',
  r: '#d93f43',
  h: '#f4685e',
  R: '#a02a35',
  g: '#2a3a58',
  W: '#fff2b0',
  T: '#ff4d4d',
  b: '#101116',
  S: '#9aa0b0',
};

/** The school's main entrance, pixelated onto the same grid the in-game zone backgrounds use. */
function PhotoBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let img: HTMLImageElement | null = null;
    let dead = false;
    let raf = 0;

    const paint = () => {
      if (!img) return;
      if (!window.innerWidth || !window.innerHeight) return; // not laid out yet; the resize handler repaints
      // whole screen pixels per photo pixel, like the in-game zones
      const n = Math.max(1, Math.round(window.innerWidth / TARGET_W));
      const gw = Math.ceil(window.innerWidth / n);
      const gh = Math.ceil(window.innerHeight / n);
      const px = pixelate(img, gw, gh);
      posterise(px);
      canvas.width = gw;
      canvas.height = gh;
      canvas.style.width = `${gw * n}px`;
      canvas.style.height = `${gh * n}px`;
      const g = canvas.getContext('2d');
      if (!g) return;
      g.imageSmoothingEnabled = false;
      g.drawImage(px, 0, 0);
      canvas.dataset.ready = 'true';
    };
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(paint);
    };

    void loadImage('/photos/01.png').then((loaded) => {
      if (dead) return;
      img = loaded;
      paint();
    });
    window.addEventListener('resize', onResize);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return <canvas ref={ref} className={styles.photo} />;
}

export default function TitleScene() {
  return (
    <div className={styles.scene} aria-hidden="true">
      <PhotoBackdrop />
      <div className={styles.shade} />
      <div className={styles.road}>
        <div className={styles.dash} />
      </div>
      <div className={styles.cone} />
      <div className={styles.car}>
        <PixelBitmap rows={CAR} palette={CAR_PALETTE} cell="var(--px)" />
      </div>
    </div>
  );
}
