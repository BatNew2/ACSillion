import type { Zone } from '@/game/types';

export const WORLD_LENGTH_M = 7200;

export const ZONE_COUNT = 6;
export const ZONE_LEN = WORLD_LENGTH_M / ZONE_COUNT;

type Row = [label: string, caption: string, palette: Zone['palette']];

const ROWS: Row[] = [
  ['the main entrance', '── the main entrance, doors still shut', ['#F6A26B', '#6B4F7A', '#FFD79A', '#2A2145']],
  ['the sports hall', 'the sports hall, echoes included ──', ['#9CC4D8', '#6E7E8C', '#F5C542', '#2B3340']],
  ['the canteen', '── the canteen, mostly tables', ['#F0DDB8', '#D79B55', '#6BA67F', '#3E2E2C']],
  ['the courtyard', 'the courtyard, open sky ──', ['#BFD8A2', '#8DB36B', '#E8C170', '#34503A']],
  ['the pool', '── the pool, lanes and all', ['#8FCBEF', '#4F8FC8', '#F4F1E6', '#1F3D5E']],
  ['the toilets', 'the toilets, last stop ──', ['#CDB6E8', '#8E5AA8', '#F5C542', '#241A3A']],
];

/** Which procedural placeholder scene each zone borrows when its photo is missing. */
export const PLACEHOLDER_SCENE = [0, 5, 4, 2, 7, 3];

export const ZONES: Zone[] = ROWS.map(([label, caption, palette], i) => ({
  id: i + 1,
  file: `/photos/0${i + 1}.png`,
  label,
  caption,
  side: i % 2 === 0 ? 'left' : 'right',
  startM: i * ZONE_LEN,
  palette,
}));

/** Index of the zone the car is in at `m` metres. */
export function zoneIndexAt(m: number): number {
  return Math.min(ZONE_COUNT - 1, Math.max(0, Math.floor((m + 0.5) / ZONE_LEN)));
}
