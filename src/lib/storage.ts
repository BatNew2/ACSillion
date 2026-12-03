import type { TierKey } from '@/game/types';
import { TIERS } from '@/game/tiers';
import { MAX_ENTRIES, cleanName, type BoardEntry } from './leaderboard';

/* The game was renamed ACSILLION, but these keys keep their original 'downshift:' prefix on purpose:
   changing them would orphan every saved leaderboard, name and sound preference on existing devices. */
const SOUND_KEY = 'downshift:sound';
const MUSIC_KEY = 'acsillion:music';
const BOARD_KEY = 'downshift:board:v1';
const NAME_KEY = 'downshift:name';

function isTier(t: unknown): t is TierKey {
  return typeof t === 'string' && Object.hasOwn(TIERS, t);
}

function isEntry(e: unknown): e is BoardEntry {
  if (!e || typeof e !== 'object') return false;
  const o = e as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.name === 'string' &&
    o.name.trim() !== '' &&
    typeof o.score === 'number' &&
    typeof o.distanceM === 'number' &&
    typeof o.bestAnswer === 'string' &&
    isTier(o.bestTier) &&
    typeof o.dateKey === 'string' &&
    typeof o.finishedAt === 'number' &&
    Array.isArray(o.tiers) &&
    o.tiers.every(isTier)
  );
}

export function loadBoard(): BoardEntry[] {
  try {
    const raw = window.localStorage.getItem(BOARD_KEY);
    if (!raw) return [];
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data) ? data.filter(isEntry) : [];
  } catch {
    return [];
  }
}

/** Appends a finished drive (keeping the newest MAX_ENTRIES) and returns the stored board. */
export function addBoardEntry(entry: BoardEntry): BoardEntry[] {
  const next = [...loadBoard(), entry].sort((a, b) => a.finishedAt - b.finishedAt).slice(-MAX_ENTRIES);
  try {
    window.localStorage.setItem(BOARD_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable: the score only lives for this visit */
  }
  return next;
}

/* last player name on this device, an external store so SSR renders "" and hydration stays clean */
const nameListeners = new Set<() => void>();
let memoryName = '';

export function getName(): string {
  try {
    return cleanName(window.localStorage.getItem(NAME_KEY) ?? '');
  } catch {
    return memoryName;
  }
}

export function saveName(name: string): void {
  memoryName = cleanName(name);
  try {
    window.localStorage.setItem(NAME_KEY, memoryName);
  } catch {
    /* ignore */
  }
  nameListeners.forEach((l) => l());
}

export function subscribeName(cb: () => void): () => void {
  nameListeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === NAME_KEY) cb();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    nameListeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

/* sound preference, exposed as an external store so SSR renders "off" and hydration stays clean */
const listeners = new Set<() => void>();

export function getSoundPref(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) === '1';
  } catch {
    return memorySound;
  }
}
let memorySound = false;

export function setSoundPref(on: boolean): void {
  memorySound = on;
  try {
    window.localStorage.setItem(SOUND_KEY, on ? '1' : '0');
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export function subscribeSoundPref(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SOUND_KEY) cb();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

/* music preference: unlike sound it defaults to ON (it only starts after the first click or keypress) */
const musicListeners = new Set<() => void>();
let memoryMusic = true;

export function getMusicPref(): boolean {
  try {
    const v = window.localStorage.getItem(MUSIC_KEY);
    return v === null ? true : v === '1';
  } catch {
    return memoryMusic;
  }
}

export function setMusicPref(on: boolean): void {
  memoryMusic = on;
  try {
    window.localStorage.setItem(MUSIC_KEY, on ? '1' : '0');
  } catch {
    /* ignore */
  }
  musicListeners.forEach((l) => l());
}

export function subscribeMusicPref(cb: () => void): () => void {
  musicListeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === MUSIC_KEY) cb();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    musicListeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}
