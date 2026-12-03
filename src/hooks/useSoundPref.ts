'use client';

import { useSyncExternalStore } from 'react';
import { getSoundPref, subscribeSoundPref } from '@/lib/storage';

export function useSoundPref(): boolean {
  return useSyncExternalStore(subscribeSoundPref, getSoundPref, () => false);
}
