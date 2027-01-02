// First Bite: the first of the four lanes, and the smallest. Five jumps of 2 to 4 m and four boxes flat on the snow, for
// somebody who has never left the ground before. Nobody has to slow down here: the snow does it, because this lane is never
// groomed hard, and every lip is so low that there is no wrong speed for it.
//
// And a second, bigger kicker beside The Bag, for whoever has used up the first one.

import { drawProfile } from '../../profile.js';
import { gate, head, onRun } from './bits.js';
import { kicker } from './park-jumps.js';
import { steel } from './park-rails.js';

const WEST = 270;
const LANE = { x: 1492, z: 3512, faces: WEST };
/** For each jump: the run down to it, the gap, and how far its lip bends up over the level. */
const JUMPS = [
  { run: 34, gap: 2, lip: 3 },
  { run: 36, gap: 2.5, lip: 3 },
  { run: 34, gap: 3, lip: 3 },
  { run: 34, gap: 3.5, lip: 4 },
  { run: 34, gap: 4, lip: 5 },
];
/** And on the run down to the next one a box: meters behind the lip, to the right, how wide it is. */
const BOXES = [['the breakfast board', 22, 3.5, 1.1], ['the toast', 22, -3.5, 1], ['the bread bin', 22, 3.5, 0.9], ['the long napkin', 22, -3.5, 0.8]];

const IN = [[1612, 3545], [1572, 3534], [1534, 3519], [1498, 3512]];
const OUT = [[1196, 3512], [1166, 3506], [1138, 3486], [1126, 3452]];

/** The bigger bag: where the edge is. It has the lip of The Spill. */
const BAG = { x: 1628, z: 3486, faces: WEST };

const lips = [];
let long = 0;
export const made = {};

export function shape(k) {
  made.bitein = k.run({ name: 'the way to First Bite', path: IN, half: 8, blend: 12, calm: 24 });
  const drawn = k.line({
    name: 'under First Bite', ...LANE, half: 11, blend: 15,
    draw(p) {
      p.line(6, -8);
      JUMPS.forEach((j, i) => p.arc(-12, 20).line(j.run - 12).arc(-5, 20).line(7).mark(`lip${i}`).line(j.gap * 0.6, -5).arc(-17, 9).line(7));
      return p.arc(-7, 30).line(8);
    },
  });
  JUMPS.forEach((_, i) => (lips[i] = drawn.marks[`lip${i}`].s));
  long = drawn.length;
  made.biteout = k.run({ name: 'out of First Bite', path: OUT, half: 10, blend: 14, calm: 30 });
  k.clear({ path: [...IN, [LANE.x - long - 30, LANE.z]], half: 20 });
  k.line({
    name: 'under the big bag', x: 1792, z: BAG.z, faces: WEST, half: 11, blend: 14, fit: false,
    draw: (p) => p.line(20, -8).arc(-22, 24).line(83).arc(-4, 46).line(45).arc(-28, 22).line(50).arc(-23, 40).line(6),
  });
  k.clear({ path: [[1800, BAG.z], [1540, BAG.z]], half: 18 });
}

export function build(k) {
  const at = (s, t = 0) => k.from(LANE.x, LANE.z, WEST, s, t);
  // Soft snow, the kind that forgives: it takes your speed before it gets too much, and every landing goes deep into it.
  const middle = at(long / 2);
  k.field({ name: 'soft snow', ...middle, faces: WEST, long: long - 4, wide: 22, made: 'slab', raise: (s, t, y) => y });
  JUMPS.forEach((j, i) => {
    kicker(k, { name: `First Bite ${i + 1}`, ...at(lips[i]), faces: WEST, gap: j.gap, lip: j.lip, r: 9, half: 4, deck: 5, land: 6, flat: j.gap * 0.5, round: 7, down: 18, fade: 5, drop: 0.1 });
  });
  BOXES.forEach(([name, s, t, wide], i) => steel(k, { ...LANE }, { name, kind: 'box', wide, s: lips[i] + s, t, points: [[0, 0, 0.08], [6, 0, 0.14]] }));
  // Bumps along both edges, as low as a dumpling.
  const dumpling = (place) => head(k, { name: 'a dumpling', faces: WEST, ...place, high: 0.56, long: 5.4, wide: 3.2, made: 'groomed' });
  for (let s = 14; s < long - 6; s += 15) for (const t of [-8.2, 8.2]) dumpling(at(s + (t > 0 ? 7 : 0), t));
  for (const [way, far] of [['bitein', 110], ['biteout', 90]]) for (let s = 8, side = 1; s < Math.min(far, made[way].length); s += 14, side = -side) dumpling(onRun(made[way], s, side * 6));
  Object.assign(k.extra({ key: 'firstbite', name: 'First Bite', x: 1400, z: LANE.z, text: 'Never done this before? Here. Five jumps as high as a kitchen chair, and four boxes you could not fall off if you tried.' }), { level: 'green' });
  k.start('firstbite', { ...at(3), faces: WEST, speed: 4, end: long - 20, lines: [
    'Straight down, and let it happen.',
    'Let go at the edge of the last one, and count how long you are up.',
    'Half a turn. And half a turn back.',
    'The four boxes: stand still on them, that is all.',
  ] });
  k.sign({ ...at(6, 8.5), faces: 90, text: 'First Bite', number: 0 });
  gate(k, LANE, 7, 9.5, 'green');
  bigBag(k);
}

/** What The Spill throws you into, but with air in it. */
function bigBag(k) {
  const copy = kicker(k, { name: 'the big bag', ...BAG, gap: 32, lip: 37, r: 23, half: 4.2, land: 6, flat: 11, round: 0, down: 2, fade: 0.5 });
  const top = drawProfile(0, copy.lip.y - 0.8, -6).arc(-31, 20).line(46).done();
  const o = { y: 0, slope: 0 };
  const far = top.endS;
  k.field({
    name: 'the bigger airbag', ...k.from(BAG.x, BAG.z, WEST, 11.4 + far / 2), faces: WEST, long: far, wide: 18, made: 'bag', size: 1, sideCuts: [-9, 9], cuts: [-far / 2, far / 2],
    raise(s, t, y) {
      top.at(s + far / 2, o);
      return Math.max(y, o.y - 0.5 * (t / 9) ** 4);
    },
  });
  Object.assign(k.extra({ key: 'bigbag', name: 'The Duvet Cover', x: 1660, z: BAG.z, text: 'The Bag, one size up: the lip of The Spill, and behind it air in a bag as long as a bus.' }), { level: 'red' });
  k.start('bigbag', { x: 1776, z: BAG.z, faces: WEST, speed: 8, end: 170, lines: [
    'Three seconds to try what you would not try over snow.',
    'The same lip as The Spill. Next door it is only a question of courage.',
    'A triple. Then sleep in it.',
  ] });
  k.sign({ ...k.from(1776, BAG.z, WEST, 5, -9), faces: 90, text: 'The Duvet Cover', number: 0 });
}
