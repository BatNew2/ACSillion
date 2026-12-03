'use client';

import { useSyncExternalStore } from 'react';
import { getMusicPref, subscribeMusicPref } from '@/lib/storage';

/** Music defaults to on (it still waits for the first click or keypress to start). */
export function useMusicPref(): boolean {
  return useSyncExternalStore(subscribeMusicPref, getMusicPref, () => true);
}
