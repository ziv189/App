// What lies beside the ways of Salt Lick Park. Wherever you are between two big things, there have to be at least two small
// ones within the next four seconds, so that a combination never has to end on a road.
//
// Every run has its list: meters along it, what, and on which side, left or right of somebody who comes down.
//
//   hit    a soft bump at the edge, to pop off without thinking about it
//   wave   a low roller beside the middle, to press over or hop from
//   lip    a small kicker somebody has stamped
//   board  a wide box that lies nearly in the snow
//   stick  a round rail you can simply ride onto
//   bank   a quarter of snow along the edge, 18 m long: up, turn, down
//
// Where people are fast all of it is longer and lower, or it would throw them past the next bend. test/land.links.test.js
// counts the seconds.

import * as Pour from '../../pour.js';
import { head, lip, onRun, wall } from './bits.js';
import { made as potluck } from './park-potluck.js';
import { steel, step } from './park-rails.js';
import { made as seven } from './park-seven.js';
import { made as south } from './park-south.js';
import { made as stairs } from './park-stairs.js';
import { made as ways } from './park-ways.js';

/** Up to 50 km/h. */
const SLOW = {
  small: '12 wave R, 24 hit L',
  tospill: '12 wave L, 26 wave R, 46 hit L, 66 lip R, 88 hit R, 106 wave L',
  topour: '22 hit L, 42 wave R, 62 lip L, 84 hit R, 106 wave L',
  'the long table': '10 hit L, 24 wave R, 44 board L, 70 bank L, 76 wave R, 104 hit R, 118 stick L, 146 wave R, 160 hit L, 184 board R, 206 bank L, 214 hit R, 250 wave L, 272 hit R, 290 lip L, 310 hit R, 330 wave L',
  outcellar: '16 hit R, 34 lip L, 52 hit L, 70 wave R, 86 hit R, 108 wave L',
  outgrind: '128 board L, 150 hit R, 168 lip R',
  road: '34 hit R, 60 lip L, 78 wave L, 112 lip L, 130 hit R, 172 stick R, 194 hit L, 236 wave L, 254 hit R, 272 wave L, 300 hit R, 322 lip R, 346 hit R, 364 hit L, 430 wave R, 452 board R, 474 hit L, 498 lip L, 540 wave L, 560 hit L, 582 hit R, 636 lip L, 656 hit R, 680 wave R, 724 stick L, 744 hit R, 760 wave L, 800 lip L, 828 hit L, 852 hit R, 872 lip R, 902 wave R, 922 hit R, 944 hit L, 962 wave R, 982 wave L',
  'the way to Button': '24 hit L, 44 lip R, 66 hit R, 88 bank L, 96 wave R, 130 board R, 152 hit R, 172 lip L, 192 hit L, 212 wave R, 232 wave L, 252 wave R, 276 hit R, 296 wave L, 314 wave R, 334 wave L',
  'out of the stairs': '12 hit L, 34 wave R, 54 lip L, 74 hit R, 92 board L, 112 wave R, 131 wave L, 152 hit R',
  out: '20 wave L, 40 hit L, 58 wave R, 80 lip L, 100 hit R, 122 bank L, 130 stick R, 160 hit R, 182 lip L, 204 hit L',
};

/** Where it goes down more than ten degrees, or where a big landing ends. */
const FAST = {
  small: '52 hit R, 72 hit L, 88 lip R, 172 lip L, 190 hit L, 214 hit L, 232 wave R, 268 wave L, 310 lip L, 350 wave R, 370 hit L, 412 hit R, 430 lip L, 448 hit L, 468 hit R',
  medium: '10 wave L, 28 hit R, 48 lip L, 68 hit L, 122 hit R, 142 wave L, 160 hit L, 216 lip L, 232 hit R, 270 wave R, 290 hit R, 308 lip L, 326 hit L, 344 hit R',
  noodle: '24 wave L, 48 wave L, 72 hit R, 90 wave R, 176 hit R, 198 lip L, 218 wave R, 262 hit L, 278 wave R',
  fromshake: '20 hit L, 38 lip R, 78 hit R, 94 wave L, 110 lip L',
  corner: '24 hit R, 44 lip R, 64 hit L, 86 wave R, 108 hit R, 130 lip L, 152 wave R, 174 hit R',
  outsteel: '44 hit R, 80 wave R, 118 lip L',
  outgrind: '18 hit R, 38 lip L, 78 wave R, 92 hit L',
  tosteps: '20 hit L, 36 wave R, 68 lip L, 84 hit R',
  past: '24 hit R, 44 lip L, 64 hit L, 84 wave R, 104 hit R, 124 lip L, 146 hit L, 166 wave R, 186 hit R',
  door: '24 wave R, 78 wave L, 152 lip L, 200 hit L, 242 wave R, 258 hit R, 300 lip R, 348 wave L, 390 hit R, 458 lip R, 498 hit R, 516 wave L',
  'the dumbwaiter': '18 hit R, 36 lip L, 56 hit L, 76 wave R, 96 hit R, 116 lip L, 136 hit L, 158 wave R',
  'the back stairs': '24 hit L, 44 lip R, 66 hit R, 112 wave L, 132 hit L, 150 lip R, 192 wave R, 210 hit R, 230 lip L, 272 wave L, 292 hit R, 310 wave R, 352 wave R, 370 hit R',
  'the side door': '24 wave R, 46 hit L, 66 lip R, 112 hit L, 134 wave L, 156 hit R, 202 lip R, 224 hit R, 246 wave L, 292 hit L, 312 wave R, 332 hit R',
  'out of Last Call': '160 hit L, 184 lip R, 208 hit R, 232 wave L',
  'out of Flambé': '110 wave R, 130 hit R, 148 lip L, 192 wave R, 214 hit R, 236 lip L, 280 hit L, 300 wave R, 322 hit R, 342 lip L',
  'out of Main Course': '60 hit R, 84 wave L, 130 hit L, 150 lip R, 172 hit R',
  'the aperitif': '16 hit R, 36 lip L, 56 hit L, 80 wave L, 102 hit R, 124 lip R, 146 hit L',
  'down to the stairs': '22 hit L, 42 wave R, 64 hit R, 84 wave L',
  'out of Seven Courses': '12 hit L, 30 wave R',
  in: '40 board R, 56 wave R, 74 hit L, 92 lip R, 112 hit R, 132 wave L, 152 hit L',
};

/** Where it hardly falls and people are slow, four seconds are not far. There every gap is filled: a place at least every so many meters. */
const FULL = { tospill: 13, 'the long table': 14, 'the way to Button': 14, out: 15, road: 20 };

/** And from here on nothing is added to a run, because others come across it at 90 km/h: meters along it. */
const EMPTY = { 'the way to Button': 304 };

/** Where there is no run with a middle: map x, map z, the way it faces, what, and whether people are fast there. */
const SPOTS = [
  // the run-in of Pinch, and behind its third landing
  [1757, 3010, 270, 'hit'], [1749, 3030, 270, 'hit'], [1742, 3009, 270, 'hit'], [1640, 3011, 270, 'hit', 1], [1634, 3029, 270, 'hit', 1], [1618, 3018, 270, 'lip', 1],
  // where the lane of The Spill begins
  [2110, 3378, 270, 'hit'], [2100, 3401, 270, 'hit'], [2088, 3378, 270, 'hit'], [2076, 3402, 270, 'hit'], [2070, 3380, 270, 'wave'],
  [2040, 3377, 270, 'hit', 1], [2024, 3403, 270, 'hit', 1], [2008, 3377, 270, 'hit', 1],
  // the run-in of The Bag
  [1722, 3462, 270, 'hit', 1], [1706, 3442, 270, 'hit', 1], [1688, 3462, 270, 'hit', 1], [1672, 3442, 270, 'hit', 1],
  // out of the pipe on the left, where nobody lands, and the last meters to the yard
  [1283, 3302, 270, 'wave', 1], [1266, 3298, 270, 'wave', 1], [1176, 3303, 270, 'wave', 1], [1122, 3257, 300, 'wave'],
  // the run-in of Shake
  [1782, 3148, 270, 'hit'], [1764, 3172, 270, 'hit', 1], [1746, 3148, 270, 'hit', 1],
  // behind the landing of Pour
  [1664, 3229, 270, 'hit', 1], [1646, 3251, 270, 'hit', 1],
  // beside the Step Stool, and around The Grinder
  [1484, 3409, 270, 'hit', 1], [1464, 3412, 270, 'lip', 1], [1444, 3408, 270, 'hit', 1], [1424, 3419, 270, 'hit'], [1408, 3397, 270, 'hit'],
  [1300, 3398, 270, 'hit', 1], [1282, 3417, 270, 'hit', 1],
];

const SIDE = { L: -1, R: 1 };

/** `at(t, s)` is the place `t` meters to the outside of the middle and `s` meters further on, `half` how wide it is there. */
function put(k, what, fast, half, side, at) {
  if (what === 'hit' && Math.abs(at(half - 1.5).z - 3205) < 9 && at(0).x > 1092 && at(0).x < 2118) return; // that is where Button runs
  if (what === 'hit') head(k, { name: 'side hit', ...at(half - 1.5), high: fast ? 1.25 : 1.05, long: fast ? 10 : 6.8, wide: 3.6, made: 'groomed' });
  else if (what === 'wave') head(k, { name: 'a soft wave', ...at(half * 0.34), high: fast ? 0.7 : 0.55, long: fast ? 7.5 : 4.8, wide: 4.2, made: 'groomed' });
  else if (what === 'lip') lip(k, { name: 'a little lip', ...at(half * 0.42), up: fast ? 9 : 6, high: 0.8, half: 1.6, soft: 1.7, out: 2, size: 0, made: 'groomed' });
  else if (what === 'bank') {
    // Its foot lies at the edge of the run, and you walk along it with the wall on your right.
    const path = [0, 6, 12, 18].map((s) => at(half - 1, s)).map((p) => [p.x, p.z]);
    if (side < 0) path.reverse();
    wall(k, 'a bank', path, { r: 4.6, steep: 58, top: 1.1, fade: 5 });
  } else if (what === 'board') steel(k, at(half * 0.36), { name: 'a chopping board', kind: 'box', wide: 0.9, points: [[0, 0, 0.1], [7, 0, 0.3]] });
  else {
    const f = at(half * 0.36);
    step(k, f, { s: 0, half: 1.4, lip: 4 });
    steel(k, f, { name: 'a breadstick', flush: true, kind: 'round', points: [[0, 0, 0.4], [8, 0, 0.5]] });
  }
}

export function build(k) {
  const runs = { ...ways, ...south, ...potluck, ...seven, ...stairs };
  const along = (key, s, what, side, fast) => {
    const run = runs[key];
    if (!run) throw new Error(`No run is called ${key}`);
    put(k, what, fast, run.half, side, (t, more = 0) => onRun(run, s + more, side * t));
  };
  for (const [lists, fast] of [[SLOW, false], [FAST, true]]) {
    for (const key in lists) {
      for (const line of lists[key].split(', ')) {
        const [s, what, side] = line.split(' ');
        along(key, Number(s), what, SIDE[side], fast);
      }
    }
  }
  for (const key in FULL) {
    const taken = SLOW[key].split(', ').map((line) => Number(line.split(' ')[0]));
    let n = 0;
    for (let s = 6; s < (EMPTY[key] ?? runs[key].length - 6); s++) {
      if (taken.some((a) => Math.abs(a - s) < FULL[key] * 0.62)) continue;
      taken.push(s);
      along(key, s, ...[['wave', 1], ['hit', -1], ['wave', -1], ['hit', 1]][n++ % 4], false);
    }
  }
  for (const [x, z, faces, what, fast] of SPOTS) put(k, what, Boolean(fast), 1.5, 1, () => ({ x, z, faces }));
  // The long way down to Pour. Its middle stays clean. To both sides, well away from the trees, the snow has piled up here
  // and there.
  for (let s = 12, side = 1; s < 285; s += s < 60 ? 13 : 23, side = -side) {
    const aside = (u) => Pour.center(u) + side * (Pour.GROOMED_HALF - 5);
    const faces = 270 + (Math.atan(aside(s + 1) - aside(s)) * 180) / Math.PI;
    if (Math.abs(3240 - aside(s) - 3205) < 10) continue;
    head(k, { name: 'side hit', x: 2140 - s, z: 3240 - aside(s), faces, high: 1, long: 9, wide: 3.4, made: 'groomed' });
  }
}
