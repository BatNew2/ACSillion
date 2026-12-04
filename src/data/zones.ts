import type { Zone } from '@/game/types';

export const WORLD_LENGTH_M = 10000;

export const ZONE_COUNT = 6;
export const ZONE_LEN = WORLD_LENGTH_M / ZONE_COUNT;

type Row = [palette: Zone['palette']];

const ROWS: Row[] = [
  [['#F6A26B', '#6B4F7A', '#FFD79A', '#2A2145']],
  [['#9CC4D8', '#6E7E8C', '#F5C542', '#2B3340']],
  [['#F0DDB8', '#D79B55', '#6BA67F', '#3E2E2C']],
  [['#BFD8A2', '#8DB36B', '#E8C170', '#34503A']],
  [['#8FCBEF', '#4F8FC8', '#F4F1E6', '#1F3D5E']],
  [['#CDB6E8', '#8E5AA8', '#F5C542', '#241A3A']],
];

/** Which procedural placeholder scene each zone borrows when its photo is missing. */
export const PLACEHOLDER_SCENE = [0, 5, 4, 2, 7, 3];

export const ZONES: Zone[] = ROWS.map(([palette], i) => ({
  id: i + 1,
  file: `/photos/0${i + 1}.png`,
  side: i % 2 === 0 ? 'left' : 'right',
  startM: i * ZONE_LEN,
  palette,
}));

/** Index of the zone the car is in at `m` metres. */
export function zoneIndexAt(m: number): number {
  return Math.min(ZONE_COUNT - 1, Math.max(0, Math.floor((m + 0.5) / ZONE_LEN)));
}
