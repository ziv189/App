// The dunes themselves, where the bible's map has them (p.40). Their steep sides look west, toward the mountain. The
// Foreman is a star: three arms, and a steep bowl between each two of them.

import { curve } from '../frames.js';
import { mapX, mapZ } from '../map.js';
import { BED, ledge, trail } from './shift-sand.js';

/** Map points with the height of the crest over the lake bed. All of them run away from the top, or from north to south. */
export const ARMS = {
  south: [[5050, 1550, 190], [4992, 1640, 152], [4958, 1780, 100], [4950, 1950, 46], [4957, 2111, 0]],
  east: [[5050, 1550, 190], [5190, 1556, 146], [5330, 1510, 108], [5405, 1470, 87], [5470, 1437, 69], [5512, 1418, 54], [5562, 1396, 20], [5590, 1384, 0]],
  northwest: [[5050, 1550, 190], [4950, 1490, 142], [4840, 1415, 86], [4737, 1350, 34]],
};
export const PAYDAY = [[4790, 657, 0], [4746, 770, 60], [4717, 900, 104], [4710, 1017, 122], [4713, 1120, 112], [4722, 1235, 78], [4737, 1350, 36], [4746, 1405, 0]];
export const QUITTING = [[5504, 630, 0], [5459, 760, 62], [5433, 890, 103], [5424, 1017, 114], [5428, 1130, 96], [5441, 1240, 74], [5460, 1344, 40], [5473, 1400, 0]];
/** From Quitting Time over to the Picket Line, along the crests. */
export const HOME = [[5424, 1036, 113.6], [5428, 1130, 96], [5443, 1240, 74], [5470, 1310, 62], [5505, 1355, 55.5], [5530, 1400, 51], [5538, 1453, 49.6]];
/** The same from the Foreman: along his east arm and round the corner at its end. */
export const EAST = [[5050, 1550, 190], [5190, 1556, 146], [5330, 1510, 108], [5405, 1470, 87], [5470, 1437, 69], [5513, 1430, 57.5], [5537, 1458, 49]];
export const WORKS = [[4990, 250, 0], [4941, 390, 54], [4924, 490, 82], [4920, 563, 88], [4927, 660, 76], [4966, 817, 0]];
/** The salt road down the Picket Line's dune (shift-picket.js). */
export const ROAD = [[5537, 1452, 46.6], [5537, 1500, 39.5], [5535, 1565, 31], [5531, 1640, 23], [5537, 1720, 14.5], [5551, 1800, 7], [5570, 1880, 1]];
const SMALL = {
  'the Lunch Table’s dune': [[4806, 1610, 0], [4793, 1680, 26], [4788, 1772, 32], [4793, 1860, 26], [4812, 1950, 0]],
  'the one below the pass': [[4603, 377, 0], [4590, 450, 22], [4590, 550, 28], [4604, 690, 18], [4610, 790, 0]],
  'the one by the salt': [[5684, 283, 0], [5650, 420, 24], [5641, 550, 33], [5650, 670, 22], [5670, 770, 0]],
  'the one behind the belt': [[5457, 1777, 0], [5400, 1870, 22], [5388, 1960, 30], [5398, 2070, 20], [5421, 2171, 0]],
};

export function dunes(k) {
  const dune = (name, path, gentle, more) => k.ridge({ name, base: BED, path, left: gentle, right: 33, round: 0.5, toe: 7, step: 8, made: 'loose', ...more });
  for (const [name, path] of Object.entries(SMALL)) dune(name, path, 13, { toe: 4, step: 6 });
  dune('the dune without a name', WORKS, 13.5);
  dune('Payday', PAYDAY, 12.8, { round: 0.2 });
  dune('Quitting Time', QUITTING, 14);
  k.ridge({ name: 'the way home', base: BED, path: HOME, left: 33, right: 33, round: 5, toe: 7, step: 8, made: 'loose' });
  for (const [name, path] of Object.entries(ARMS)) {
    k.ridge({ name: `The Foreman, ${name} arm`, base: BED, path, left: 33, right: 33, round: 5, toe: 7, step: 8, made: 'loose' });
  }
  k.ridge({ name: 'the Picket Line’s dune', base: BED, path: ROAD.map(([x, z, h]) => [x, z, h * 0.95]), left: 13, right: 33, toe: 4, step: 6, made: 'loose' });
  // Room for the sail at the very top, and for whoever steps off the belt.
  ledge(k, { name: 'the Foreman’s hat', x: 5050, z: 1550, r: 11, top: 187.5, made: 'salt' });
}

/** Hard where the wind has been, soft where sand has blown over it. The more sand, the slower. */
const patches = (sand, hard = 'saltflat', soft = 'loose') => (s) => (s % 9 < 9 * sand ? soft : hard);

/**
 * Points along a crest, as high as it really is there. `aside(z)` moves them to its left, onto the gentle side: then the
 * sharp crest itself is the edge of the way, and you can roll off it anywhere.
 */
function onCrest(k, path, aside = () => 0) {
  const c = curve(path.map(([x, z]) => [x, z]), 12);
  return c.x.map((x, i) => {
    const at = (t) => [mapX(x - c.fz[i] * t), mapZ(c.z[i] + c.fx[i] * t)];
    let top = 0;
    for (let t = -1.5; t <= 1.5; t += 0.5) top = Math.max(top, k.sea(...at(t)) - BED);
    return [...at(-aside(mapZ(c.z[i]))), top + 0.65];
  });
}

/** Crests you can ride. They end where the next one begins, so one drop takes you over two or three dunes. */
export function crests(k) {
  const along = (name, path, aside, more) => trail({ name, path: onCrest(k, path, aside), half: 4, dish: 0.15, made: 'saltflat', ...more });
  const rollers = (from, to, long, high) => (s) => (s > from && s < to ? (high / 2) * (1 - Math.cos(((s - from) / long) * Math.PI * 2)) : 0);
  const behind = () => 4.6;
  // All of them are as high as the crest is before any of these ways lies on it.
  const ways = [
    () => along('the east arm', EAST, undefined, { rolls: rollers(190, 292, 17, 0.9) }),
    () => along('the northwest arm', ARMS.northwest, undefined, { made: patches(0.35) }),
    () => along('the south arm', [...ARMS.south.slice(0, 4), [4952, 2040, 22]], undefined, { made: patches(0.2) }),
    () => along('Payday’s crest', PAYDAY.slice(2, 6), behind, { round: 1.6, made: patches(0.2, 'salt', 'saltflat') }),
    () => along('the crest of the works', [[4922, 500], [4920, 563], [4926, 640]], behind, { round: 2, made: 'salt' }),
    () => along('the way home', HOME, (z) => 4.6 * Math.min(1, Math.max(0, (1290 - z) / 90)), { round: 2.4, made: (s) => (s < 110 && s % 9 < 2.5 ? 'saltflat' : 'salt') }),
  ];
  for (const way of ways) way();
}
