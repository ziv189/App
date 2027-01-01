// The six lifts and the fourteen stops (p.30, p.31): towers, stations, huts and sails, and the Nine Minute between its
// two stations (lifts-train.js). Everything here goes where the map says. What the others built comes first: towers step
// aside for it (lifts-towers.js).

import { single } from '../forest.js';
import { mapX, mapZ } from '../map.js';
import { lifts } from '../places.js';
import { belt, tow } from './lifts-belt.js';
import { stands } from './lifts-stops.js';
import { BUILT, lineOf, towers } from './lifts-towers.js';
import { buildTrain, shapeTrain } from './lifts-train.js';

export const name = 'lifts';
const FOREVER = 1e5; // nobody is brought back from here: a lift is no spot to try again

const lift = (key) => lifts.find((l) => l.key === key);

export function shape(k) {
  // Somewhere flat to wait, and to turn round at the top.
  yard(k, 'wringerlift', 3, { long: 22, wide: 22, blend: 16 });
  yard(k, 'starch', 3, { long: 16, wide: 24, blend: 20, tilt: 5 });
  yard(k, 'clothesline', 4, { long: 12, wide: 20, blend: 11, lift: 1.5, tilt: 4 });
  // And from every top a way onto the next run that rolls by itself.
  k.run({ name: 'off The Wringer', path: [[2338, 1936], [2334, 1950], [2330, 1966], [2322, 1990]], half: 8, blend: 11, calm: 20 });
  k.run({ name: 'off Starch', path: [[3056, 2207], [3042, 2202], [3026, 2192], [3004, 2180]], half: 9, blend: 12, calm: 20, rolls: (s, long) => 2.4 * Math.max(0, 1 - s / (long * 0.7)) });
  k.run({ name: 'off Clothesline', path: [[3050, 2880], [3036, 2873], [3004, 2862], [2966, 2838], [2936, 2810], [2914, 2786]], half: 7, blend: 12, calm: 24 });
  shapeTrain(k);
}

/** A level place around the foot of a lift, `s` meters up its line. */
function yard(k, key, s, o) {
  const line = lineOf(k, lift(key));
  const p = line.at(s);
  k.level({ name: `the foot of ${lift(key).name}`, ...p, faces: line.faces + 180, groomed: true, ...o });
}

export function build(k) {
  const line = {};
  for (const key in BUILT) line[key] = towers(k, lift(key), BUILT[key]);
  for (const key of ['wringerlift', 'starch']) chairStations(k, line[key], BUILT[key], lift(key).name);
  for (const key of ['clothesline', 'button']) barStations(k, line[key], BUILT[key], lift(key).name);
  tow(k, lift('spooltow'));
  belt(k, lift('conveyor'));
  // Trees planted by hand stand anywhere, also where people get off Button now.
  for (let i = single.length - 1; i >= 0; i--) if (Math.hypot(mapX(single[i].x) - 2128, mapZ(single[i].z) - 3202) < 14) single.splice(i, 1);
  tops(k);
  stands(k);
  buildTrain(k);
}

/** A motor house at the foot, a wheel house at the top, and a wheel on a thick post in front of each. */
function chairStations(k, line, b, text) {
  const { at, faces, long } = line;
  const back = b.gauge / 2 + 1;
  for (const [s, way, size] of [[-back, -1, 9], [long + back, 1, 6.5]]) {
    k.post({ name: 'lift station', ...at(s), high: b.wheel + 0.25, trunk: 0.5, tone: 'dark' });
    const p = at(s + way * (b.gauge / 2 + 2.2 + size / 2));
    k.block({ name: 'lift station', ...p, faces: way < 0 ? faces + 180 : faces, long: size, wide: b.gauge + 2, high: 4.1, tilt: 5, made: 'tin' });
    // The side that looks at the wheel is open and dark, and somebody sits behind a window.
    const open = at(s + way * (b.gauge / 2 + 2.15));
    k.box({ ...open, faces, long: 0.06, wide: b.gauge + 0.4, high: 3.1, on: 0.2, tone: 'dark' });
  }
  const hut = at(4, -(b.gauge / 2 + 4.2));
  k.block({ name: 'lift hut', ...hut, faces, long: 2.4, wide: 2.2, high: 2.6, tilt: 8, made: 'tin' });
  k.box({ ...at(4, -(b.gauge / 2 + 3.07)), faces, long: 1.7, wide: 0.05, high: 0.9, on: 1.1, tone: 'dark' });
  k.sign({ ...at(11, b.gauge / 2 + 4), faces, text });
}

/** Nothing but a wheel between two posts at either end, and a hut for the person who hands you the bar. */
function barStations(k, line, b, text) {
  const { at, faces, long } = line;
  const back = b.gauge / 2 + 1;
  for (const s of [-back, long + back]) {
    for (const t of [-b.gauge / 2 - 0.5, b.gauge / 2 + 0.5]) k.post({ name: 'lift station', ...at(s, t), high: b.wheel + 0.5, trunk: 0.16, tone: 'dark' });
    k.box({ ...at(s), faces, long: 0.34, wide: b.gauge + 1.3, high: 0.3, on: b.wheel + 0.2, tone: 'dark' });
  }
  k.block({ name: 'lift hut', ...at(-2, -(b.gauge / 2 + 3.6)), faces, long: 3.2, wide: 2.6, high: 2.7, tilt: 7, made: 'tin' });
  k.box({ ...at(-1.6, -(b.gauge / 2 + 2.27)), faces, long: 1.6, wide: 0.05, high: 0.9, on: 1.1, tone: 'dark' });
  k.sign({ ...at(8, b.gauge / 2 + 3.5), faces, text });
}

/** "Stand up at the top" (p.31): where that is, which way you look, and what you can do about it. */
function tops(k) {
  const top = (key, o) => {
    k.start(key, { speed: 2.5, end: FOREVER, ...o });
    const on = k.from(o.x, o.z, o.faces, 26);
    k.clear({ path: [[o.x, o.z], [on.x, on.z]], half: 6 });
  };
  top('wringerlift', { x: 2335, z: 1948, faces: 196, lines: ['Down to the left is Pressed Shirt, with The Fold in it.', 'Turn right at once for the run past Delicates and Spin Cycle.', 'Or stay under the chair and give them something to look at.'] });
  top('starch', { x: 3046, z: 2203, faces: 294, lines: ['Straight on: Pressed Shirt, 2.1 km, all the way to Hollis.', 'Ten minutes up the hill on foot is The Bell.', 'Over the ridge behind you are the Socks. Look first.'] });
  top('clothesline', { x: 3044, z: 2877, faces: 296, lines: ['Follow the road to the right. It leads onto the Ironing Board’s run.', 'Or open snow, left of it, all the way down to Button Shack.', 'Peg Hut is over the crest behind you.'] });
  top('button', { x: 2125, z: 3196, faces: 322, lines: ['Straight on: the small line to Pinch, or the medium one to Shake.', 'Left, around the hut: Pour.', 'All the way left: The Spill. Ask your knees.'] });
  top('spooltow', { x: 948, z: 1872, faces: 246, lines: ['Eight rails and boxes, easy ones first.', 'Thirty seconds up. Nobody counts laps.'] });
}
