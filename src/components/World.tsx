'use client';

import { useEffect, useRef } from 'react';
import styles from './World.module.css';
import type { Phase, TierKey } from '@/game/types';
import { ZONES } from '@/data/zones';
import {
  carScreenFraction,
  clamp,
  damp,
  driveDuration,
  easeInOutCubic,
  stallDuration,
} from '@/game/camera';
import { loadImage } from '@/game/pixelate';
import {
  WORLD_VIEW_M,
  colOf,
  nightAt,
  roadAngleAt,
  roadLayout,
  roadY,
  xOf,
  type View,
} from '@/game/render/view';
import { drawSky } from '@/game/render/sky';
import { drawRoad } from '@/game/render/road';
import { drawLampPosts } from '@/game/render/ambience';
import { drawMarkerLabels, drawMarkerLines, drawRuler } from '@/game/render/markers';
import {
  createAsset,
  createBgState,
  drawBackground,
  drawRoadBand,
  resetAssets,
  setPhoto,
  updateBackground,
  type ZoneAsset,
} from '@/game/render/zones';
import { morphText } from '@/lib/display';
import { CAR_H, CAR_W, EXH_DY, drawBeep, drawCar, drawSign } from '@/game/render/car';
import { clearFx, createFx, fxArrive, fxDrawArt, fxDrawUi, fxGhosts, fxShake, fxStart, fxUpdate, signPulse } from '@/game/render/effects';
import { drawParticles, spawn, updateParticles, type Particle } from '@/game/render/particles';

export interface WorldProps {
  /** metres the car should end at for the current drive */
  targetM: number;
  /** increments on every submit; a change triggers a drive from the current position to targetM */
  driveId: number;
  /** 'title' shows the parked car + dusk title scene at the top */
  phase: Phase;
  /** tilted answer sign shown beside the car after a drive */
  sign: { text: string; /** what was typed, when it differs from the full answer in `text` */ from?: string; color: string } | null;
  /** tier of the answer driving now / just driven; scales the reward effects */
  driveTier?: TierKey | null;
  reducedMotion: boolean;
  /** called exactly once per driveId when the drive finishes */
  onArrived: () => void;
  /** live metres during the drive (about 20Hz) */
  onDistance?: (m: number) => void;
}

interface Drive {
  id: number;
  from: number;
  to: number;
  t0: number;
  dur: number;
  stall: boolean;
  /** seconds of drive time given up to slow motion */
  lost: number;
}

interface Sim {
  carM: number;
  camM: number;
  camReady: boolean;
  angle: number;
  speed: number;
  accel: number;
  drive: Drive | null;
  lastDriveId: number | null;
  arrivedId: number | null;
  brakeUntil: number;
  beepAt: number;
  signKey: string;
  signAt: number;
  fade: number;
  fadeAt: number;
  particles: Particle[];
  fx: ReturnType<typeof createFx>;
  fxPending: TierKey | null;
  puffAcc: number;
  lastReport: number;
  last: number;
}

function createSim(): Sim {
  return {
    carM: 0,
    camM: 0,
    camReady: false,
    angle: 0,
    speed: 0,
    accel: 0,
    drive: null,
    lastDriveId: null,
    arrivedId: null,
    brakeUntil: 0,
    beepAt: -99,
    signKey: '',
    signAt: -99,
    fade: 0,
    fadeAt: 0,
    particles: [],
    fx: createFx(),
    fxPending: null,
    puffAcc: 0,
    lastReport: 0,
    last: 0,
  };
}

const nowS = () => performance.now() / 1000;

export default function World(props: WorldProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLCanvasElement>(null);
  const uiRef = useRef<HTMLCanvasElement>(null);
  const grainRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef<WorldProps>(props);
  const sim = useRef<Sim>(createSim());
  const assetsRef = useRef<ZoneAsset[] | null>(null);
  const bgRef = useRef(createBgState());

  // keep the latest props visible to the single rAF loop
  useEffect(() => {
    propsRef.current = props;
  });

  /* ---- react to drive / phase / target changes ---- */
  const { driveId, targetM, phase, reducedMotion } = props;
  useEffect(() => {
    const s = sim.current;
    const now = nowS();
    if (s.lastDriveId === null) {
      s.lastDriveId = driveId;
      s.carM = phase === 'title' ? 0 : targetM;
      return;
    }
    if (driveId !== s.lastDriveId) {
      s.lastDriveId = driveId;
      s.fxPending = propsRef.current.driveTier ?? null;
      const dist = targetM - s.carM;
      if (Math.abs(dist) < 0.5) {
        s.drive = { id: driveId, from: s.carM, to: s.carM, t0: now, dur: stallDuration(reducedMotion) / 1000, stall: true, lost: 0 };
      } else if (dist < 0) {
        s.carM = targetM;
        s.drive = null;
        propsRef.current.onArrived();
      } else {
        s.drive = { id: driveId, from: s.carM, to: targetM, t0: now, dur: driveDuration(dist, reducedMotion), stall: false, lost: 0 };
      }
      return;
    }
    if (phase === 'title') {
      if (s.carM > 0.5 || s.drive) {
        s.drive = null;
        s.carM = 0;
        s.fade = 1;
        s.fadeAt = now;
        s.particles.length = 0;
        clearFx(s.fx);
        s.fxPending = null;
        if (assetsRef.current) resetAssets(assetsRef.current, bgRef.current);
      }
      return;
    }
    if (!s.drive && Math.abs(s.carM - targetM) > 0.5) s.carM = targetM;
  }, [driveId, targetM, phase, reducedMotion]);

  // sign pop-in timing
  const signKey = props.sign ? `${props.sign.text}|${props.sign.from ?? ''}|${props.sign.color}` : '';
  useEffect(() => {
    sim.current.signKey = signKey;
    sim.current.signAt = nowS();
  }, [signKey]);

  /* ---- canvases, loop, listeners ---- */
  useEffect(() => {
    const wrap = wrapRef.current;
    const art = artRef.current;
    const ui = uiRef.current;
    if (!wrap || !art || !ui) return;
    const actx = art.getContext('2d', { alpha: false });
    const uctx = ui.getContext('2d');
    if (!actx || !uctx) return;
    const s = sim.current;

    let alive = true;
    let raf = 0;
    const font = `${getComputedStyle(document.body).fontFamily || 'monospace'}`;

    // grain texture: tiny noise tile, built once
    if (grainRef.current) {
      const n = document.createElement('canvas');
      n.width = 48;
      n.height = 48;
      const ng = n.getContext('2d');
      if (ng) {
        for (let y = 0; y < 48; y++)
          for (let x = 0; x < 48; x++) {
            const a = Math.random();
            if (a > 0.55) {
              ng.fillStyle = a > 0.8 ? '#ffffff' : '#000000';
              ng.fillRect(x, y, 1, 1);
            }
          }
        grainRef.current.style.backgroundImage = `url(${n.toDataURL()})`;
      }
    }

    // zone assets: placeholders now, real photos swap in if the file exists
    const assets = ZONES.map((z, i) => createAsset(z, i));
    assetsRef.current = assets;
    void (async () => {
      let files: string[] = [];
      try {
        const res = await fetch('/api/photos');
        if (res.ok) {
          const data: unknown = await res.json();
          const list = (data as { files?: unknown }).files;
          if (Array.isArray(list)) files = list.filter((f): f is string => typeof f === 'string');
        }
      } catch {
        files = [];
      }
      ZONES.forEach((z, i) => {
        const stem = `0${i + 1}`;
        const name = files.find((f) => f.slice(0, f.lastIndexOf('.')) === stem);
        if (!name) return;
        void loadImage(`/photos/${name}`).then((img) => {
          if (alive && img) setPhoto(assets[i], img);
        });
      });
    })();

    // geometry
    let W = 0;
    let H = 0;
    let dpr = 1;
    let px = 4;
    let lw = 1;
    let lh = 1;
    let k = 0.25;
    let geo = roadLayout(1);
    const resize = () => {
      W = wrap.clientWidth || window.innerWidth;
      H = wrap.clientHeight || window.innerHeight;
      dpr = Math.min(3, window.devicePixelRatio || 1);
      px = W < 560 ? 3 : H > 1000 ? 5 : 4;
      lw = Math.ceil(W / px) + 1;
      lh = Math.ceil(H / px) + 1;
      k = lw / WORLD_VIEW_M;
      geo = roadLayout(lh);
      art.width = lw;
      art.height = lh;
      art.style.width = `${lw * px}px`;
      art.style.height = `${lh * px}px`;
      ui.width = Math.round(W * dpr);
      ui.height = Math.round(H * dpr);
      ui.style.width = `${W}px`;
      ui.style.height = `${H}px`;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    window.addEventListener('resize', resize);

    // car hit-test
    let carCss = { x: 0, y: 0 };
    const hitsCar = (e: PointerEvent | MouseEvent): boolean => {
      const r = wrap.getBoundingClientRect();
      const dx = Math.abs(e.clientX - r.left - carCss.x);
      const dy = Math.abs(e.clientY - r.top - carCss.y);
      return dx < (CAR_W / 2 + 4) * px && dy < (CAR_H / 2 + 3) * px;
    };
    const onClick = (e: MouseEvent) => {
      if (hitsCar(e)) s.beepAt = nowS();
    };
    const onMove = (e: PointerEvent) => {
      wrap.style.cursor = e.pointerType === 'mouse' && hitsCar(e) ? 'pointer' : 'default';
    };
    wrap.addEventListener('click', onClick);
    wrap.addEventListener('pointermove', onMove);

    const bg = bgRef.current;
    let lastCarCol = 0;
    let lastCarRow = 0;
    const shake = { x: 0, y: 0 };
    let shakeOn = false;

    const frame = (ts: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      const p = propsRef.current;
      const reduced = p.reducedMotion;
      const now = ts / 1000;
      const dt = clamp(s.last ? now - s.last : 0.016, 0.001, 0.25);
      s.last = now;

      /* ---- simulate ---- */
      const prevM = s.carM;
      let arrived = false;
      if (s.drive) {
        const d = s.drive;
        if (!reduced && !d.stall && s.fx.tier === 'legend') {
          // brief slow-motion as the drive starts: gives back ~0.25s of the drive
          const e = now - d.t0 - d.lost;
          if (e < 0.55) d.lost += dt * (1 - (0.3 + 0.7 * (Math.max(0, e) / 0.55) ** 2));
        }
        const f = clamp((now - d.t0 - d.lost) / d.dur, 0, 1);
        if (!d.stall) s.carM = d.from + (d.to - d.from) * easeInOutCubic(f);
        if (f >= 1) {
          s.carM = d.to;
          s.drive = null;
          s.brakeUntil = now + 0.4;
          if (!d.stall && !reduced) {
            for (let i = 0; i < 6; i++) {
              spawn(s.particles, {
                x: lastCarCol - 10 - (i % 3) * 2,
                y: lastCarRow + CAR_H / 2 - 3 + (i % 2 ? 1 : -1) * (1 + (i % 3)),
                vx: -(4 + i),
                vy: (i % 2 ? 1 : -1) * 2 - 2,
                age: 0,
                life: 0.7 + (i % 3) * 0.12,
                size: 3,
                kind: 'dust',
              });
            }
          }
          if (!d.stall) arrived = true;
          if (s.arrivedId !== d.id) {
            s.arrivedId = d.id;
            p.onDistance?.(Math.round(s.carM));
            p.onArrived();
          }
        } else if (now - s.lastReport >= 0.05 && !d.stall) {
          s.lastReport = now;
          p.onDistance?.(Math.round(s.carM));
        }
      }
      const inst = (s.carM - prevM) / dt;
      const prevSpeed = s.speed;
      s.speed = damp(s.speed, inst, 14, dt);
      s.accel = damp(s.accel, (s.speed - prevSpeed) / dt, 10, dt);

      // camera follows with a little weight behind the car
      const title = p.phase === 'title';
      const desired = s.carM - carScreenFraction(title) * WORLD_VIEW_M;
      if (!s.camReady || Math.abs(desired - s.camM) > 1800) {
        s.camM = desired;
        s.camReady = true;
      } else {
        s.camM = reduced ? desired : damp(s.camM, desired, s.drive ? 7 : 3.4, dt);
      }

      if (s.fade > 0) s.fade = Math.max(0, 1 - (now - s.fadeAt) / 0.5);

      updateBackground(bg, assets, s.carM, p.phase === 'title', now, reduced);

      /* ---- view ---- */
      const v: View = {
        lw,
        lh,
        px,
        k,
        camCol: Math.round(s.camM * k),
        t: now,
        reduced,
        night: nightAt(s.camM + WORLD_VIEW_M * 0.5),
        roadCy: geo.cy,
        half: geo.half,
        amp: geo.amp,
      };

      const targetAngle = clamp(roadAngleAt(v, s.carM) * 0.9, -0.4, 0.4);
      s.angle = reduced ? targetAngle * 0.5 : damp(s.angle, targetAngle, 9, dt);

      const stalling = !!s.drive && s.drive.stall;
      const moving = !!s.drive && !s.drive.stall && s.speed > 6;

      // the car rides the lower lane
      const lane = Math.max(0, v.half - 2 - CAR_H / 2);
      const carX = xOf(v, s.carM);
      const carRow = roadY(v, s.carM) + lane;
      lastCarCol = colOf(v, s.carM);
      lastCarRow = carRow;

      /* ---- tier effects ---- */
      const car = { col: lastCarCol, row: carRow };
      if (s.fxPending) {
        fxStart(s.fx, s.fxPending, now, reduced, car);
        s.fxPending = null;
      }
      if (arrived && s.fx.tier) fxArrive(s.fx, s.fx.tier, now, reduced, car, v);
      fxUpdate(s.fx, dt, now, v, car, moving, s.speed, reduced);
      const shaking = fxShake(s.fx, now, shake);
      if (shaking || shakeOn) {
        wrap.style.transform = shaking ? `translate(${shake.x}px, ${shake.y}px) scale(1.02)` : '';
        shakeOn = shaking;
      }

      /* ---- particles ---- */
      if (!reduced) {
        s.puffAcc += dt;
        const rate = moving ? 0.05 : stalling ? 0.07 : 0.9;
        if (s.puffAcc >= rate) {
          s.puffAcc = 0;
          spawn(s.particles, {
            x: lastCarCol - CAR_W / 2 - 1 + (Math.random() - 0.5) * 2,
            y: carRow + EXH_DY + (Math.random() - 0.5) * 2,
            vx: moving ? -k * s.speed * 0.12 - 4 : -3 - Math.random() * 3,
            vy: -2 - Math.random() * 2,
            age: 0,
            life: stalling ? 1.0 : moving ? 0.55 : 1.1,
            size: stalling ? 3 : moving ? 2 : 1.6,
            kind: stalling ? 'smoke' : 'exhaust',
          });
        }
        updateParticles(s.particles, dt);
      } else if (s.particles.length) {
        s.particles.length = 0;
      }

      /* ---- car pose ---- */
      let jx = 0;
      let bob = 0;
      if (!reduced) {
        if (stalling) {
          const f = (now - (s.drive?.t0 ?? now)) / (s.drive?.dur ?? 1);
          // cough: three lurches that die away
          jx = Math.floor(now * 26) % 2 === 0 ? 1 : -1;
          bob = Math.sin(f * Math.PI * 6) > 0.4 ? 1 : 0;
        } else if (moving) {
          bob = Math.floor(now * 16) % 2 === 0 ? 0 : -1;
        } else if (now % 2.6 < 0.24) {
          jx = Math.floor(now * 30) % 2 === 0 ? 1 : 0;
        }
        const since = now - s.beepAt;
        if (since >= 0 && since < 0.14) bob -= 2;
      }
      const lights = clamp(0.5 + v.night * 0.5, 0, 1) * (stalling && Math.floor(now * 12) % 3 === 0 ? 0.25 : 1);
      const brake =
        (!!s.drive && !s.drive.stall && (now - s.drive.t0) / s.drive.dur > 0.62) || now < s.brakeUntil || stalling;

      /* ---- draw art (low-res) ---- */
      actx.setTransform(1, 0, 0, 1, 0, 0);
      actx.imageSmoothingEnabled = false;
      // dusk title scene stays underneath; the zone photo dissolves in over it
      if (!bg.shown || now - bg.shownAt < 0.9) {
        drawSky(actx, v);
      }
      drawBackground(actx, v, bg, assets, s.carM, now);
      if (bg.shown) drawRoadBand(actx, v);
      drawRoad(actx, v);
      drawMarkerLines(actx, v, s.carM);
      drawParticles(actx, v, s.particles);
      const carY = carRow + bob;
      if (!reduced) {
        fxGhosts(s.fx, now, (gc, gr, a) => {
          actx.globalAlpha = a;
          drawCar(actx, { x: gc - v.camCol, y: gr, angle: s.angle, brake: false, lights: 0, spin: 0, glow: 0 });
          actx.globalAlpha = 1;
        });
      }
      fxDrawArt(actx, v, s.fx, now, font, reduced);
      const wob = !reduced && now - s.fx.wobbleAt < 0.6 ? Math.sin(now * 38) * 0.05 * (1 - (now - s.fx.wobbleAt) / 0.6) : 0;
      drawCar(actx, { x: carX, y: carY, angle: s.angle + wob, pitch: reduced ? 0 : clamp(s.accel / 900, -1, 1), brake, lights, jx, spin: Math.floor(lastCarCol * 1.1) });
      drawLampPosts(actx, v);

      /* ---- draw ui (hi-res) ---- */
      carCss = { x: (carX + jx) * px, y: carY * px };
      uctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      uctx.clearRect(0, 0, W, H);
      uctx.imageSmoothingEnabled = false;
      drawMarkerLabels(uctx, v, font, s.carM);

      if (p.sign) {
        drawSign(uctx, font, {
          text: reduced || !p.sign.from ? p.sign.text : morphText(p.sign.from, p.sign.text, now - s.signAt),
          color: p.sign.color,
          age: reduced ? 1 : now - s.signAt,
          cx: carCss.x,
          cy: carCss.y,
          vw: W,
          px,
          pulse: reduced ? 0 : signPulse(p.driveTier ?? null, now - s.signAt),
        });
      }
      if (!reduced || now - s.beepAt < 1.1) drawBeep(uctx, font, carCss.x, carCss.y, now - s.beepAt, px);

      if (!title) {
        drawRuler(uctx, { left: 24, right: W - 24, y: W < 560 ? 150 : 124 }, font, s.carM);
      }
      fxDrawUi(uctx, s.fx, now, W, H);
      if (s.fade > 0) {
        uctx.fillStyle = `rgba(11,13,20,${s.fade.toFixed(3)})`;
        uctx.fillRect(0, 0, W, H);
      }
    };

    raf = requestAnimationFrame(frame);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', resize);
      wrap.removeEventListener('click', onClick);
      wrap.removeEventListener('pointermove', onMove);
      wrap.style.transform = '';
      assetsRef.current = null;
    };
  }, []);

  return (
    <div ref={wrapRef} className={`${styles.world} ${reducedMotion ? styles.static : ''}`} aria-hidden="true">
      <canvas ref={artRef} className={styles.art} />
      <div className={styles.scan} />
      <div className={styles.vignette} />
      <div ref={grainRef} className={styles.grain} />
      <canvas ref={uiRef} className={styles.ui} />
    </div>
  );
}
