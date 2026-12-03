'use client';

import { useEffect, useRef } from 'react';
import { TARGET_W, posterise } from '@/game/render/zones';
import { loadImage, pixelate } from '@/game/pixelate';
import { CAR_H, CAR_W, paintCarSprite } from '@/game/render/car';
import styles from './TitleScreen.module.css';

/* ---- bitmaps (module-level, built once) ---- */

/** The parked car: the in-game sprite, painted once onto a canvas. */
function TitleCar() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (g) paintCarSprite(g);
  }, []);
  return (
    <canvas
      ref={ref}
      width={CAR_W}
      height={CAR_H}
      style={{ width: `calc(var(--px) * ${CAR_W})`, height: `calc(var(--px) * ${CAR_H})`, imageRendering: 'pixelated', display: 'block' }}
    />
  );
}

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
        <TitleCar />
      </div>
    </div>
  );
}
