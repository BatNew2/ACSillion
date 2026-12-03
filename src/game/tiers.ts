import type { Tier, TierKey } from './types';

export const TIER_ORDER: TierKey[] = ['legend', 'deepcut', 'rare', 'common', 'obvious', 'basic', 'miss'];

export const TIERS: Record<TierKey, Tier> = {
  legend: {
    key: 'legend', label: 'ONE IN A MILLION', pts: 100, distance: 1000, color: '#F5C542',
    flavor: ['nobody else had that. the road noticed.', 'unreal. the map had to be redrawn.', 'one in a million, and you found it.'],
  },
  deepcut: {
    key: 'deepcut', label: 'BACK ROAD', pts: 60, distance: 600, color: '#B48CFF',
    flavor: ['a shortcut most people never find.', 'nice detour. the scenery is better here.', 'you knew a road the gps did not.'],
  },
  rare: {
    key: 'rare', label: 'OVERTAKE', pts: 45, distance: 450, color: '#FF6B6B',
    flavor: ['clean pass. the others are in your mirror.', 'not many thought of that one.', 'signal, check, go. nicely done.'],
  },
  common: {
    key: 'common', label: 'CRUISE', pts: 30, distance: 300, color: '#5FD3A8',
    flavor: ['solid. you kept up with traffic.', 'steady pace. nothing wrong with that.', 'cruising. windows down, mostly.'],
  },
  obvious: {
    key: 'obvious', label: 'RUSH HOUR', pts: 15, distance: 150, color: '#F08A4B',
    flavor: ['everyone else said that too.', 'bumper to bumper with the crowd.', 'popular choice. the lane is full.'],
  },
  basic: {
    key: 'basic', label: 'TRAFFIC JAM', pts: 10, distance: 100, color: '#9AA6B8',
    flavor: ['the first thing anyone thinks of. you are stuck with them.', 'barely moving. horns everywhere.', 'a jam of identical answers.'],
  },
  miss: {
    key: 'miss', label: 'STALLED', pts: 0, distance: 0, color: '#4A5568',
    flavor: ['not on our map.', 'engine stalled. no distance this turn.', 'nothing there. the car stays put.'],
  },
};

export function pickFlavor(tier: TierKey, seed: number): string {
  const lines = TIERS[tier].flavor;
  const i = ((Math.floor(seed) % lines.length) + lines.length) % lines.length;
  return lines[i];
}
