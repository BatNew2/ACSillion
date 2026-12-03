'use client';

import { useSyncExternalStore } from 'react';
import { getName, subscribeName } from '@/lib/storage';

/** The last player name used on this device; '' on the server and during hydration. */
export function useStoredName(): string {
  return useSyncExternalStore(subscribeName, getName, () => '');
}
