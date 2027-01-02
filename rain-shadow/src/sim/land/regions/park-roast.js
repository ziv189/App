// Around Last Call (park-south.js): a smaller jump beside it onto the same landing, and the Roast, a hip in its run-out.
//
//   Last Orders   58 m. It has its own way in, and it is right for somebody who only rolls.
//   The Roast     for somebody who comes out of a landing at 125 km/h: off a low lip, and the hill turns away to the right
//                 under you. The further left you leave, the longer you fly. Whoever has had enough goes around the left.

import { RAD } from '../../numbers.js';
import { smooth } from './bits.js';
import { kicker } from './park-jumps.js';
import { IN } from './park-potluck.js';

const WEST = 270;
/** The edge of Last Orders. Last Call lies on z 3740, and its landing begins at x 1848. */
const ORDERS = { x: 1906, z: 3765, gap: 58 };
/** The edge of the Roast. */
const ROAST = { x: 1700, z: 3740 };
/** Its landing looks to the right of where you come from. Here it begins, 10 m before the edge and 42 m to the left of it. */
const PAN = { x: 1687.7, z: 3781.4, faces: 300, half: 24, up: 17 };

/** A shelf along the side of Last Call, six meters under it. */
const RUNIN = [[2290, 3798], [2200, 3793], [2100, 3786], [2040, 3777], [1985, 3766]];
const ROUND = [[1782, 3766], [1752, 3779], [1706, 3800], [1650, 3814], [1596, 3818], [1552, 3820], [1512, 3830]];
const OUT = [[1584, 3726], [1550, 3718], [1500, 3703], [1440, 3686], [1372, 3678]];

export const made = {};

export function shape(k) {
  made.orders = k.run({ name: 'the way into Last Orders', path: RUNIN, half: 7, blend: 10, calm: 30, even: 1 });
  // The table and the landing of Last Call once more, further left: the same drawing from 37 m before its edge.
  k.line({
    name: 'under Last Orders', x: 1978, z: 3760, faces: WEST, half: 19, blend: 30, fit: false,
    draw: (p) => p.line(94.7, -8).arc(-36, 75).line(70).arc(-8, 62).line(16),
  });
  made.round = k.run({ name: 'around The Roast', path: ROUND, half: 9, blend: 14, calm: 30 });
  // Out of the landing of Last Call it stays level for 80 m. That takes 35 km/h off you, and all the height it saves is there
  // for the landing of the Roast.
  k.line({ name: 'the table of The Roast', x: 1782, z: 3740, faces: WEST, half: 17, blend: 26, fit: false, draw: (p) => p.line(2, -13).arc(1, 90).line(60) });
  k.line({
    name: 'the pan', ...PAN, blend: 32, fit: false,
    draw: (p) => p.drop(-PAN.up).line(9, 0).arc(-14, 24).line(16).arc(-42, 34).line(56).arc(-7, 48).line(12),
  });
  // What the pan has dug out of the hill has to run out somewhere, or everybody would be thrown again by its far side.
  made.out = k.run({ name: 'out of The Roast', path: OUT, half: 30, blend: 30, calm: 20, even: 1
  });
  // Potluck begins in there, so its way in has to be dug as deep.
  made.topotluck = k.run({ name: 'from The Roast to Potluck', path: IN, half: 10, blend: 26, calm: 30, even: 1 });
  k.clear({ path: RUNIN, half: 17 });
  k.clear({ path: [[1990, 3765], [1770, 3765]], half: 32 });
  k.clear({ path: [[1740, 3750], [1560, 3750]], half: 54 });
  k.clear({ path: ROUND, half: 18 });
}

export function build(k) {
  lastOrders(k);
  roast(k);
}

function lastOrders(k) {
  const { x, z, gap } = ORDERS;
  const big = gap / 32;
  // Somebody else's way crosses this one, and the snow there is raked to be slow. Here it is swept, or nobody gets far enough.
  k.field({ name: 'swept snow', x: 2110, z: 3786.5, faces: 275, long: 96, wide: 13, made: 'groomed', raise: (s, t, y) => y });
  kicker(k, { name: 'Last Orders', x, z, faces: WEST, gap, lip: 20, r: 40, half: 5.5, deck: 8, land: 14, flat: gap * 0.45, round: 48, down: 42, fade: 90, side: 3 });
  Object.assign(k.extra({ key: 'lastorders', name: 'Last Orders', x: 2010, z: 3776, text: 'The jump beside Last Call, 58 meters, onto the same landing. Roll, and you come down on the table. Stay in a crouch, and you come down where the others do.' }), { level: 'black' });
  k.start('lastorders', { x: 2286, z: 3798, faces: 273, speed: 9, end: 410, lines: [
    'Just roll. The table is soft, and nobody minds.',
    'In a crouch all the way: nearly four seconds.',
    'A double, and there is time to look down.',
    'Straight on into The Roast.',
  ] });
  k.sign({ ...k.from(2286, 3798, 273, 6, -9), faces: 94, text: 'Last Orders', number: 0 });
}

/**
 * The hill leans to the left here, and the kicker is level. So on its left side its foot was a step a meter high, in the way
 * of people at 90 km/h. Snow is filled in there, rising softly over the 15 m before it. (x, z) is the middle of the foot.
 */
function foot(k, x, z) {
  const from = 16;
  const over = 12;
  const middle = (from + over) / 2;
  const line = []; // how high the hill is along the middle, for every meter
  for (let s = -from; s <= over; s++) { const p = k.from(x, z, WEST, s); line.push(k.sea(p.x, p.z) - 2260); }
  k.field({
    name: 'the foot of The Roast', ...k.from(x, z, WEST, middle - from), faces: WEST, long: from + over, wide: 30, made: 'groomed', size: 1,
    raise(u, t, y) {
      const s = u + middle;
      const i = Math.max(0, Math.min(line.length - 2, Math.floor(s)));
      const level = line[i] + (line[i + 1] - line[i]) * (s - i);
      const fills = smooth(s / (from - 1)) * smooth((from + over - s) / (over - 2)) * smooth((15 - Math.abs(t)) / 5);
      return y + Math.max(0, level - y) * fills;
    },
  });
}

function roast(k) {
  const { x, z } = ROAST;
  const r = 56;
  const lip = 6.5;
  const a = k.from(x, z, WEST, -16);
  const b = k.from(x, z, WEST, -15);
  const back = r * (Math.sin(lip * RAD) - Math.sin(Math.atan(k.sea(b.x, b.z) - k.sea(a.x, a.z))));
  foot(k, x + 4, z);
  const p = k.ramp({
    name: 'The Roast', x: x + back, z, faces: WEST, made: (s) => (s < back + 12 ? 'salted' : 'groomed'),
    // Its sides run out softly. People come by at 120 km/h, and a corner there would be a wall.
    square: false, half: (s) => (s <= back ? 8 + Math.max(0, 1 - s / back) * 3 : 8 + (s - back) * 0.28), wall: (s) => (s <= back ? 2.5 : 2.5 + (s - back) * 0.18),
    draw: (pen) => pen.arc(lip, r).mark('lip').drop(0.3).line(26, -12.5).mark('landing'),
  });
  p.kind = 'jump';
  p.gap = 50;
  p.lip = { x: p.frame.px(back, 0), z: p.frame.pz(back, 0), y: p.y + p.marks.lip.y, s: p.marks.lip.s };
  p.knuckle = back + 45;
  p.soft = back + 115;
  const [m, n] = [-7.6, 7.6].map((t) => k.from(x, z, WEST, -0.35, t));
  k.dye({ points: [[m.x, m.z], [n.x, n.z]], wide: 0.3 });
  // The landmark: a coffee pot as tall as a house, in the gap beside the table, where nobody flies.
  k.post({ name: 'the coffee pot', x: 1722, z: 3709, high: 9.5, trunk: 3.1, tone: 'steel' });
  Object.assign(k.extra({ key: 'roast', name: 'The Roast', x: 1650, z: 3745, text: 'A hip as big as a church, at the end of Last Call. You leave it straight on, and come down around the corner.' }), { level: 'black' });
  k.start('roast', { x: 1775, z: 3740, faces: 270, speed: 33, end: 200, lines: [
    'Straight off it, three seconds, and look for the coffee.',
    'Lean right at the edge and it is small. Lean left and it is not.',
    'One big slow thing. There is time.',
    'Around it on the left, and nobody will say a word.',
  ] });
}
