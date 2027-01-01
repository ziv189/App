// The middle of the forest: The Duvet, Hospital Corners and Long Sleeve.

import { pillow, shelf, strip } from './closet-tools.js';
import { packed } from './packed.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
let duvet = null;
let sleeve = null;

export function shape() {
  duvet = shelf({
    name: 'under The Duvet', sea: 2212, half: 26, blend: 20,
    path: [[1872, 766], [1800, 762], [1740, 762], [1688, 772]],
    draw: (p) => p.line(42, -10).arc(-17, 30).lineTo(72).arc(-31, 16).lineTo(125).arc(-5, 40).line(60),
  });
  // Steep enough before the log to get going, then a step easier, so that the log can stay close to the snow.
  sleeve = shelf({
    name: 'under Long Sleeve', sea: 2128, half: 13, blend: 16,
    path: [[1600, 663], [1540, 663], [1440, 663]],
    draw: (p) => p.lineTo(38, -19).arc(-14, 40).lineTo(92).arc(-20, 40).line(70),
  });
}

function theDuvet(k) {
  const at = (s, t) => strip(duvet, s, t);
  pillow({ name: 'The Duvet', ...at(77, 0), front: 6, wide: 8, tilt: 0, soft: 1, most: 32 });
  pillow({ name: 'the cold side', ...at(77, -17), front: 3, wide: 5.5, tilt: 3 });
  k.clear({ path: duvet.along(-10, 186), half: 25 });
  for (const s of [60, 66, 71]) k.tree({ ...at(s, -9.8 - (s % 2)), tall: 9 + (s % 4) });
  k.start('duvet', {
    ...at(16, 0), speed: 8, end: 110,
    lines: ['Off the middle, 6 m, into a landing you can’t feel.', 'The cold side on the left is half as high.', 'Round it on the right, where the hill only rolls over.', 'Diagonally off a corner, if you want to see the side of it.'],
  });
  k.sign({ ...at(30, 11), text: 'The Duvet', number: 26 });
}

// Hospital Corners. Two banks of 40 degrees stand on two sides of a knoll and meet at a right angle in its crest.
const C = { x: 1606, z: 888, faces: 245 };
const HIGH = 4.4;

/** How high a bank is this far in from its foot: round at first, then straight, then over the top. */
function bank(d) {
  if (d <= 0) return 0;
  const r = 7;
  const a = 0.7; // 40 degrees
  const round = r * Math.sin(a);
  const y = d < round ? r - Math.sqrt(r * r - d * d) : r * (1 - Math.cos(a)) + (d - round) * Math.tan(a);
  return y < HIGH - 0.4 ? y : HIGH - 0.4 + 0.4 * (1 - Math.exp((HIGH - 0.4 - y) / 0.4));
}

function corners(k) {
  const H = Math.SQRT1_2;
  k.field({
    name: 'Hospital Corners', ...C, long: 84, wide: 84, size: 1.5, made: 'powder',
    raise(s, t, y) {
      const u = (s + t) * H; // in from the foot of the bank you ride up
      const w = (t - s) * H; // in from the foot of the bank you come down
      const near = Math.min(u, w);
      if (near > 0) return y + bank(near) * smooth((34 - t) / 16) * smooth((40 - Math.abs(s)) / 10);
      // Across the floor a lower bank goes round the outside of the corner.
      const off = (u < 0 && w < 0 ? Math.hypot(u, w) : -near) - 10;
      if (off < 0) return y;
      return y + 2.4 * smooth(off / 6) * smooth((13 - off) / 6) * smooth((12 - u) / 9) * smooth((22 - w) / 10);
    },
  });
  k.clear({ x: 1610, z: 882, r: 36 });
  k.start('corners', {
    x: 1664, z: 818, faces: 200, speed: 7, end: 88,
    lines: ['Up the first wall, over the crest, down the other.', 'Round the outside bank, a quarter turn with your hand in the snow.', 'Along the floor and back up the second wall.', 'Lincoln loop, wall to wall, once you have paid your rent.'],
  });
  k.sign({ x: 1672, z: 832, faces: 200, text: 'Hospital Corners', number: 27 });
}

function longSleeve(k) {
  const at = (s, t = 0) => strip(sleeve, s, t);
  const p = (s, t, h) => [...sleeve.point(s, t).slice(0, 2), h];
  packed(k, k.rail({ name: 'Long Sleeve', kind: 'log', wide: 0.42, points: [p(56, 0, 0.4), p(80, 0, 1.5)] }));
  // Snow up to the end of the log, as wide as a pair of skis needs.
  k.ramp({ name: 'the cuff', ...at(51.6), half: 1.3, wall: 0.5, made: 'powder', draw: (pen) => pen.arc(-5, 12).line(2.3) });
  // And a bank halfway, to get on from the side.
  k.lump({ name: 'the elbow', ...at(65, 2.2), long: 5, wide: 1.9, high: 0.95, kind: 'hill' });
  pillow({ name: 'the other sleeve', ...at(72, -8), front: 2, wide: 3.5, tilt: 6 });
  k.box({ ...at(81, 0.9), long: 1.4, wide: 2.6, high: 2.2, tone: 'wood' }); // what is left of its roots
  k.clear({ path: sleeve.along(-4, 160), half: 11 });
  k.start('sleeve', {
    ...at(22), speed: 6, end: 75,
    lines: ['Up the snow and along all 24 m of it.', 'On from the bank halfway.', 'The small pillow on the left, if wood is not your thing.', 'Jump over the log from right to left.'],
  });
  k.sign({ ...at(40, 6), text: 'Long Sleeve', number: 30 });
}

export function build(k) {
  theDuvet(k);
  corners(k);
  longSleeve(k);
}

export const parts = { get duvet() { return duvet; }, get sleeve() { return sleeve; } };
