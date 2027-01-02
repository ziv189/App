// Potluck: everybody brings something, and you take what you like. Six rows, and in every row three things beside each
// other, all at the speed of somebody who only rolls: 25 to 45 km/h. Every row stands on a crest with a steep landing
// behind it, so there is a second of air after everything, and from every landing you can reach all three things of the
// next row. None of it is in the bible.
//
// Every row takes back the speed the last one gave you: up 6 degrees, over the crest, 22 degrees down, and a flat.

import { RAD } from '../../numbers.js';
import { head, smooth } from './bits.js';
import { steel, step } from './park-rails.js';

/** Where it begins, and the way it runs. */
export const TABLE = { x: 1470, z: 3838, faces: 300 };
const ROWS = 6;
const ASIDE = 10; // meters from the middle to what stands left and right of it

/** Meters from the start to the crest of every row. */
const crest = [];
/** How long all of it is. */
let long = 0;

/** The ways in and out. */
export const IN = [[1578, 3728], [1548, 3730], [1526, 3744], [1514, 3770], [1507, 3802], [1494, 3828], [1474, 3841]]; // it leaves the run-out of The Roast
const OUT = [[1240, 3706], [1204, 3676], [1172, 3628], [1148, 3566], [1132, 3500], [1122, 3440]];
export const made = {};

export function shape(k) {
  made.in = k.run({ name: 'the way to Potluck', path: IN, half: 10, blend: 18, calm: 50, even: 0.7 });
  const drawn = k.line({
    name: 'under Potluck', ...TABLE, half: 20, blend: 24, fit: false,
    draw(p) {
      p.line(24, -9);
      for (let i = 0; i < ROWS; i++) p.arc(6, 16).line(7).mark(`crest${i}`).arc(-22, 9).line(10.5).arc(0, 14).line(12.5);
      return p.line(30, -4);
    },
  });
  for (let i = 0; i < ROWS; i++) crest[i] = drawn.marks[`crest${i}`].s;
  long = drawn.length;
  made.out = k.run({ name: 'out of Potluck', path: OUT, half: 12, blend: 18, calm: 40, even: 0.8 });
  k.clear({ path: IN, half: 20 });
  k.clear({ path: OUT, half: 22 });
  const end = k.from(TABLE.x, TABLE.z, TABLE.faces, long + 12);
  k.clear({ path: [[TABLE.x + 10, TABLE.z + 4], [end.x, end.z]], half: 34 });
}

/** A kicker with its lip on the crest of a row, or `s` meters behind it. `turn` lets it look to the side. */
function kick(k, { row, s = 0, t = 0, half = 2.6, lip, r = 10, turn = 0, name }) {
  const at = (a) => k.from(TABLE.x, TABLE.z, TABLE.faces, a, t);
  const edge = at(crest[row] + s);
  const a = k.from(edge.x, edge.z, TABLE.faces + turn, -3);
  const b = k.from(edge.x, edge.z, TABLE.faces + turn, -2);
  const back = r * (Math.sin(lip * RAD) - Math.sin(Math.atan(k.sea(b.x, b.z) - k.sea(a.x, a.z))));
  const foot = k.from(edge.x, edge.z, TABLE.faces + turn, -back);
  const p = k.ramp({ name, x: foot.x, z: foot.z, faces: TABLE.faces + turn, half: (u) => half + Math.max(0, 1 - u / back) * 0.8, wall: 0.35, made: 'salted', draw: (pen) => pen.arc(lip, r).mark('lip') });
  p.kind = 'jump';
  p.gap = 9;
  p.lip = { x: p.frame.px(back, 0), z: p.frame.pz(back, 0), y: p.y + p.marks.lip.y, s: p.marks.lip.s };
  p.knuckle = back + 3;
  p.soft = back + 15;
  const [l, m] = [-half, half].map((u) => k.from(edge.x, edge.z, TABLE.faces + turn, -0.3, u));
  k.dye({ points: [[l.x, l.z], [m.x, m.z]], wide: 0.25 });
  return p;
}

const on = (k, o) => steel(k, TABLE, o);

export function build(k) {
  one(k);
  two(k);
  three(k);
  four(k);
  five(k);
  six(k);
  flats(k);
  const middle = k.from(TABLE.x, TABLE.z, TABLE.faces, crest[2]);
  k.extra({ key: 'potluck', name: 'Potluck', ...middle, text: 'Everybody brings something, you take what you like. Six rows, three things in every row, slow enough to change your mind.' });
  k.start('potluck', { ...k.from(TABLE.x, TABLE.z, TABLE.faces, 2), faces: TABLE.faces, speed: 7, end: long - 20, lines: [
    'Steel only: the Croissant, the Lasagne, a mug. Turn around on every one of them.',
    'Air only: three kickers, the Big Pot, and then Salt or Pepper.',
    'Left, middle, right, and never the same side twice in a row.',
    'Up the Pinboard between the first two rows, and slide along its top.',
    'Touch nothing at all. The knolls are jumps as well.',
  ] });
  k.sign({ ...k.from(TABLE.x, TABLE.z, TABLE.faces, 8, 15), faces: TABLE.faces - 180, text: 'Potluck', number: 0 });
  // And a board where you have to turn off for it.
  k.sign({ x: 1566, z: 3742, faces: 80, text: 'Potluck', number: 0 });
}

/** A tube like a bow, a box with a bin behind it, and a fat tube with a small kicker. */
function one(k) {
  const c = crest[0];
  // Heights over the snow, from 9 m before the crest to 15 m behind it. Pop on top, and come back down onto its other half.
  const bow = [[-9, 0.05], [-6, 0.3], [-3, 0.98], [0, 1.49], [2, 1.7], [4, 1.35], [7, 0.65], [10, 0.3], [15, 0.3]];
  on(k, { name: 'the Croissant', kind: 'round', wide: 0.5, soft: true, legs: false, s: c, t: -ASIDE, points: bow.map(([s, h]) => [s, 0, h]) });
  // A bank of snow up to its middle, so that it doesn't stand on stilts.
  const tall = (s) => {
    for (let i = 1; i < bow.length; i++) if (s <= bow[i][0]) return bow[i - 1][1] + ((bow[i][1] - bow[i - 1][1]) * (s - bow[i - 1][0])) / (bow[i][0] - bow[i - 1][0]);
    return 0;
  };
  const middle = k.from(TABLE.x, TABLE.z, TABLE.faces, c + 3, -ASIDE);
  k.field({
    name: 'under the Croissant', ...middle, faces: TABLE.faces, long: 26, wide: 7, made: 'groomed', size: 0.6,
    raise: (s, t, y) => y + Math.max(0, tall(s + 3) - 0.34) * smooth((3.4 - Math.abs(t)) / 2.9),
  });
  step(k, TABLE, { s: c - 7.5, half: 1.5 });
  on(k, { name: 'the Bread Box', flush: true, kind: 'box', wide: 0.3, s: c - 7.5, points: [[0, 0, 0.45], [6, 0, 0.65]] });
  bin(k, { name: 'the Bread Bin', s: c - 0.4, t: 0 });
  step(k, TABLE, { s: c - 4.1, t: ASIDE, half: 2.2, lip: 12, r: 8 });
  on(k, { name: 'the Jar', flush: true, kind: 'round', wide: 0.5, legs: false, s: c - 4.1, t: ASIDE, points: [[0, 0, 0.5], [4.5, 0, 0.85]] });
}

/** A short fat box that stands on the snow: 2 m long, 1.2 m wide, and its top climbs a little. */
function bin(k, { name, s, t }) {
  on(k, { name, kind: 'box', wide: 1.2, legs: false, s, t, points: [[0, 0, 0.62], [2, 0, 0.95]] });
  k.box({ ...k.from(TABLE.x, TABLE.z, TABLE.faces, s + 1, t), faces: TABLE.faces, long: 1.9, wide: 1.1, high: 1.15, on: -0.45, tone: 'wood' });
}

/** Three kickers: small, large, middle. */
function two(k) {
  kick(k, { row: 1, t: -ASIDE, lip: 14, name: 'the Side Dish' });
  kick(k, { row: 1, t: 0, lip: 22, half: 3, name: 'the Main Dish' });
  kick(k, { row: 1, t: ASIDE, lip: 18, name: 'the Salad' });
}

/** A long box over the crest and down the landing, a bent rail that ends in the air, and a gap onto a rail. */
function three(k) {
  const c = crest[2];
  step(k, TABLE, { s: c - 5, t: -ASIDE, half: 1.5 });
  on(k, { name: 'the Lasagne', flush: true, kind: 'box', s: c - 5, t: -ASIDE, points: [[0, 0, 0.45], [5, 0, 0.55], [8, 0, 0.75], [13.5, 0, 0.5]] });
  step(k, TABLE, { s: c - 4, half: 1.5 });
  on(k, { name: 'the Tin Opener', flush: true, kind: 'flat', s: c - 4, points: [[0, 0, 0.45], [4, 0, 0.6], [7.5, 0, 0.8], [10.5, 0, 1.2]] });
  kick(k, { row: 2, s: -1, t: ASIDE, lip: 12, name: 'the gap to the Straw' });
  on(k, { name: 'the Straw', kind: 'round', wide: 0.1, s: c + 2.5, t: ASIDE, points: [[0, 0, 0.04], [2.2, 0, 0.4], [10, 0, 0.5]] });
}

/** One wide kicker for two or three people at once, and a small one on each side. */
function four(k) {
  kick(k, { row: 3, lip: 20, r: 12, half: 5, name: 'the Big Pot' });
  for (const side of [-1, 1]) kick(k, { row: 3, t: side * ASIDE, lip: 14, half: 2.2, name: 'an egg cup' });
}

/** Two hips back to back. Salt throws you left, Pepper right, and between them lies a bank with a side for each. */
function five(k) {
  kick(k, { row: 4, t: -7, lip: 16, turn: -18, name: 'Salt' });
  kick(k, { row: 4, t: 7, lip: 16, turn: 18, name: 'Pepper' });
  const from = 2; // meters behind the crest
  const over = 17;
  k.field({
    name: 'between Salt and Pepper', ...k.from(TABLE.x, TABLE.z, TABLE.faces, crest[4] + from + over / 2), faces: TABLE.faces, long: over, wide: 32, made: 'groomed', size: 0.8,
    raise(s, t, y) {
      const tall = 1.5 * smooth((s + over / 2) / 5) * smooth((over / 2 - s) / 8);
      return y + tall * smooth(1 - (Math.abs(t) - 6) / 8);
    },
  });
}

/** Three mugs, one behind the other and beside each other: slide one, tap one, hop from one to the next. */
function six(k) {
  for (const [s, t] of [[-6, -8], [-1, 0], [1, 8]]) {
    step(k, TABLE, { s: crest[5] + s, t, half: 1.5 });
    on(k, { name: 'a mug', flush: true, kind: 'box', wide: 1.2, legs: false, s: crest[5] + s, t, points: [[0, 0, 0.5], [2.2, 0, 0.8]] });
    k.box({ ...k.from(TABLE.x, TABLE.z, TABLE.faces, crest[5] + s + 1.1, t), faces: TABLE.faces, long: 2, wide: 1.1, high: 1, on: -0.45, tone: 'dark' });
  }
}

/** Nobody should stand about between two rows: a wall with a rail on it, side hits at the edges, a soft wave in the middle. */
function flats(k) {
  const at = (s, t) => { const p = k.from(TABLE.x, TABLE.z, TABLE.faces, s, t); return [p.x, p.z]; };
  // The wall, its foot 9 m from the middle, and a round rail right behind its rim.
  const board = (name, s, side, { high = 2.4, steep = 62, far = 14, foot = 9 } = {}) => {
    const r = 3.4;
    const path = [at(s, side * foot), at(s + far / 2, side * foot), at(s + far, side * foot)];
    if (side < 0) path.reverse();
    k.sweep({ name, step: 1, fade: 3, from: 0, path, section: (p) => p.arc(steep, r).lineToHeight(high).mark('top').line(1.5, 0).lineToHeight(0, -38) });
    return foot + r * Math.sin(steep * RAD) + (high - r * (1 - Math.cos(steep * RAD))) / Math.tan(steep * RAD);
  };
  const a = crest[1] - 28;
  const rim = board('the Pinboard', a, 1);
  const [x0, z0] = at(a + 3, rim + 0.35);
  const [x1, z1] = at(a + 12, rim + 0.35);
  k.rail({ name: 'the edge of the Pinboard', kind: 'round', legs: false, points: [[x0, z0, 0.12], [x1, z1, 0.28]] });
  // The way back in, for whoever Salt and Pepper have thrown to the edge.
  board('the left oven glove', crest[5] - 27, -1, { foot: 12, high: 1.8, steep: 50 });
  board('the right oven glove', crest[5] - 27, 1, { foot: 12, high: 1.8, steep: 50 });
  for (const [row, side] of [[1, -1], [2, 1], [2, -1], [3, 1], [3, -1], [4, -1], [4, 1]]) {
    head(k, { name: 'side hit', ...k.from(TABLE.x, TABLE.z, TABLE.faces, crest[row] - 19, side * 16.5), faces: TABLE.faces, high: 0.9, long: 6, wide: 3.2, made: 'groomed' });
  }
  for (const [row, t] of [[1, -5], [2, 5], [3, -5], [4, 5]]) head(k, { name: 'a soft wave', ...k.from(TABLE.x, TABLE.z, TABLE.faces, crest[row] - 18, t), faces: TABLE.faces, high: 0.45, long: 4, wide: 3.6, made: 'groomed' });
}
