// Seven Courses: a whole meal in one lane, from the top of the hill down to Potluck. Steel, a jump, steel, a bigger jump,
// steel, the biggest, and then whatever you like for dessert. None of it is in the bible.
//
// The hill falls fifteen degrees here, and on a rail that is far too fast. So behind every landing the snow is raked and
// never rolled (`sugar` in numbers.js). It holds back the fast ones and lets the slow ones go, and everybody comes to the
// steel with 40 to 50 km/h. In front of a jump the snow is hard again, and a short steep hill gives back what it takes.
//
// Every part with steel has two rows, and in every row stand three things beside each other: left the easy one, in the
// middle the hard one, right the odd one. Each row stands on a crest with a landing behind it, so getting off is a jump too.

import { smooth as soft } from './bits.js';
import { kicker } from './park-jumps.js';
import { steel, step } from './park-rails.js';
import { raked } from './raked.js';

export const MENU = { x: 2300, z: 3850, faces: 270 };
const HALF = 18;
const LEFT = -10.5; // meters from the middle to the easy things
const RIGHT = 10.5; // and to the odd ones

/** The three jumps: `run` [meters, angle] down to it, `lead` of nearly level snow before the lip, and the kicker as in park-south.js. */
const JUMPS = {
  soup: { name: 'the Soup', run: [0.5, -16], lead: 12, level: -5, gap: 18, lip: 20, r: 17, down: 37, land: 25 },
  fish: { name: 'the Fish', run: [3, -20], lead: 14, level: -5, gap: 23, lip: 20, r: 22, down: 38, land: 30 },
  roast: { name: 'the Main', run: [7.5, -25], lead: 17, level: -5, gap: 28, lip: 21, r: 26, down: 39, land: 36 },
};

/** Meters from the top to everything that stands on it. */
export const marks = {};
let long = 0;
let way = []; // from its end to Potluck
export const made = {};

/** From the ridge, past the top of Last Call. It begins a little below the way from Cold Cuts to Flambé, which has to stay as it is. */
const IN = [[2391, 3700], [2378, 3744], [2358, 3794], [2334, 3830], [2302, 3849]];
/** And from Button Shack, for everybody who doesn't come from the ridge: past the top of Flambé, over Last Call, and down a steep bank to the salad. */
const SIDE = [[2140, 3767], [2122, 3782], [2100, 3802], [2078, 3821]];

export function shape(k) {
  made['the aperitif'] = k.run({ name: 'the aperitif', path: IN, half: 10, blend: 18, calm: 40, even: 0.8 });
  k.clear({ path: IN, half: 22 });
  const row = (p, name, run = 6, flat = 13) => p.arc(-4, 20).line(flat).mark(name).arc(-27, 9).line(15).arc(-7, 24).line(run);
  const jump = (p, key) => {
    const j = JUMPS[key];
    const bend = 10 + j.gap * 0.7;
    return p.arc(j.run[1], bend).line(j.run[0]).arc(j.level, bend).line(j.lead).mark(key).line(j.gap * 0.62).arc(4 - j.down, 10 + j.gap * 0.7).line(j.land).mark(`${key} ends`).arc(-7, 24 + j.gap * 0.5);
  };
  const drawn = k.line({
    name: 'under Seven Courses', ...MENU, half: HALF, blend: 24, fit: false,
    draw(p) {
      p.line(18, -12);
      row(p, 'bread');
      row(p, 'butter', 2);
      jump(p, 'soup').line(28);
      row(p, 'salad', 8, 30);
      row(p, 'dressing', 2);
      jump(p, 'fish').line(34);
      row(p, 'cheese', 8, 29);
      row(p, 'crackers', 2);
      jump(p, 'roast').line(40);
      return p.arc(-4, 20).line(20).mark('dessert').arc(-16, 20).line(20).arc(-5, 30).line(20);
    },
  });
  for (const key in drawn.marks) marks[key] = drawn.marks[key].s;
  long = drawn.length;
  made['the side entrance'] = k.run({ name: 'the side entrance', path: SIDE, half: 9, blend: 14, calm: 60, even: 1 });
  k.clear({ path: [[2186, 3676], [2166, 3706], ...SIDE], half: 21 });
  const end = k.from(MENU.x, MENU.z, 270, long);
  way = [[end.x + 4, end.z], [(end.x + 1474) / 2, 3849], [1474, 3841]];
  made['out of Seven Courses'] = k.run({ name: 'out of Seven Courses', path: way, half: 14, blend: 18, calm: 30, even: 1 });
  k.clear({ path: [[MENU.x + 20, MENU.z], [end.x - 60, end.z]], half: HALF + 14 });
}

const on = (k, s, t, o) => steel(k, MENU, { s, t, ...o });

export function build(k) {
  sugar(k);
  bread(k);
  salad(k);
  cheese(k);
  dessert(k);
  boards(k);
  k.sign({ x: 2176, z: 3690, faces: 20, text: 'Seven Courses', number: 0 });
  k.sign({ ...k.from(MENU.x, MENU.z, 270, 4, HALF - 2), faces: 90, text: 'Seven Courses', number: 0 });
  for (const key in JUMPS) {
    const j = JUMPS[key];
    const big = j.gap / 32;
    kicker(k, {
      ...j, ...k.from(MENU.x, MENU.z, 270, marks[key]), faces: 270,
      half: 4 + 2.3 * big, deck: 6 + 2.8 * big, land: 9 + 3.2 * big, flat: j.gap * 0.5, round: 8 + 22 * big, fade: 12 + 48 * big,
    });
  }
  k.extra({ key: 'seven', name: 'Seven Courses', ...k.from(MENU.x, MENU.z, 270, 40), text: 'Steel, a jump, steel, a bigger jump, steel, the biggest one, and dessert. One combination from the top to Potluck.' });
  k.start('seven', { x: 2298, z: 3850, faces: 270, speed: 9, end: long - 30, lines: [
    'All seven, without letting go of the combination.',
    'Left all the way down: wide boxes, and nothing that bites.',
    'The middle: every rail leads to the next one, and the gaps are yours to find.',
    'Right: a log, a fat tube, and two walls with a rail on their rim.',
    'Spin left on the Soup, right on the Fish, and save the double for the Main.',
  ] });
}

/** Where the snow is raked: behind every landing, between the rows, and on the ways in and out. */
function sugar(k) {
  const point = (s) => { const p = k.from(MENU.x, MENU.z, 270, s); return [p.x, p.z]; };
  const strip = (from, to) => raked(k, [point(from), point(to)], HALF * 2 + 6);
  raked(k, IN.slice(-4), 22);
  raked(k, SIDE, 22);
  strip(10, marks.butter + 19);
  strip(marks['soup ends'], marks.dressing);
  strip(marks['fish ends'], marks.crackers);
  strip(marks['roast ends'], marks.dessert - 26); // the last bit is hard again, dessert wants some speed
  raked(k, [point(marks.dessert + 34), ...way.slice(1)], 30);
}

/** Where a rail of `length` meters has to begin so that its last meter hangs over the crest of a row. */
const before = (row, length) => marks[row] + 1 - length;

/** 1. Bread and butter: the first steel, everything low and short. */
function bread(k) {
  const a = before('bread', 8);
  step(k, MENU, { s: a, t: LEFT, half: 1.6, lip: 4 });
  on(k, a, LEFT, { name: 'the napkin', flush: true, kind: 'box', wide: 0.9, points: [[0, 0, 0.35], [8, 0, 0.45]] });
  const b = marks.bread - 7;
  step(k, MENU, { s: b, half: 1.5, lip: 6 });
  on(k, b, 0, { name: 'the bread knife', flush: true, kind: 'flat', up: 0.45, kinks: [[7.6, -2], [6, -22]] });
  crust(k, 'bread', RIGHT);
  // The second row: a flat box that kinks, a pair of chopsticks, and a log that somebody has dragged here.
  const c = marks.butter - 7;
  step(k, MENU, { s: c, t: LEFT, half: 1.6, lip: 4 });
  on(k, c, LEFT, { name: 'the cutting board', flush: true, kind: 'box', wide: 0.6, tone: 'dark', up: 0.4, kinks: [[7.6, -2], [5, -21]] });
  const d = before('butter', 11);
  step(k, MENU, { s: d, half: 1.5, lip: 6 });
  on(k, d, 0, { name: 'the butter knife', flush: true, kind: 'round', points: [[0, 0, 0.42], [5, 0, 0.5], [11, 0, 0.8]] });
  const e = before('butter', 9);
  step(k, MENU, { s: e, t: RIGHT, half: 1.7, lip: 6 });
  on(k, e, RIGHT, { name: 'the baguette', flush: true, kind: 'log', points: [[0, 0, 0.42], [9, 0, 0.95]] });
}

/** A fat tube on a crest, to tap with one end of your skis or to slide right over. */
function crust(k, row, t) {
  const s = marks[row] - 3.6;
  step(k, MENU, { s, t, half: 1.9, lip: 11, r: 8 });
  on(k, s, t, { name: 'the rolling pin', flush: true, kind: 'round', wide: 0.5, legs: false, points: [[0, 0, 0.5], [4.4, 0, 0.9]] });
}

/** 3. Salad: from one thing to the next without touching the snow. Long flats, and two things behind each other on each of them. */
function salad(k) {
  const c = marks.salad;
  // Left: a box, two meters of nothing, and a lower box.
  step(k, MENU, { s: c - 26, t: LEFT, half: 1.6, lip: 4 });
  on(k, c - 26, LEFT, { name: 'a salad plate', flush: true, kind: 'box', wide: 0.9, points: [[0, 0, 0.35], [10, 0, 0.75]] });
  step(k, MENU, { s: c - 13, t: LEFT, half: 1.6, lip: 3 });
  on(k, c - 13, LEFT, { name: 'the other salad plate', flush: true, kind: 'box', wide: 0.9, points: [[0, 0, 0.35], [14, 0, 0.5]] });
  // Middle: a rail that ends in the air, and four meters on the next one, lower.
  step(k, MENU, { s: c - 27, half: 1.5, lip: 6 });
  on(k, c - 27, 0, { name: 'the salad fork', flush: true, kind: 'flat', points: [[0, 0, 0.42], [4, 0, 0.5], [10, 0, 0.85]] });
  step(k, MENU, { s: c - 13, half: 1.5, lip: 5 });
  on(k, c - 13, 0, { name: 'the fish fork', flush: true, kind: 'round', up: 0.42, kinks: [[14, -2.4], [5, -22]] });
  // Right: two rails side by side. The second begins lower, and before the first has ended.
  step(k, MENU, { s: c - 26, t: RIGHT, half: 1.4, lip: 6 });
  on(k, c - 26, RIGHT, { name: 'the salad tongs', flush: true, kind: 'round', points: [[0, 0, 0.42], [12, 0, 0.9]] });
  on(k, c - 17, RIGHT + 2, { name: 'the other side of the tongs', kind: 'round', points: [[0, 0, 0.1], [2, 0, 0.35], [18, 0, 0.6]] });
  // And the dressing: a bow to slide over, a down rail with two kinks, and a wall.
  const e = marks.dressing - 7;
  step(k, MENU, { s: before('dressing', 10), t: LEFT, half: 1.6, lip: 5 });
  on(k, before('dressing', 10), LEFT, { name: 'the whisk', flush: true, kind: 'box', wide: 0.45, soft: true, points: [[0, 0, 0.4], [3, 0, 0.8], [6, 0, 0.95], [10, 0, 0.55]] });
  step(k, MENU, { s: e, half: 1.5, lip: 6 });
  on(k, e, 0, { name: 'the oil and the vinegar', flush: true, kind: 'flat', up: 0.45, kinks: [[7.6, -2], [3, -24], [2.4, -10], [3, -24]] });
  board(k, 'the bread board', marks.dressing - 18, 1, { foot: 14.2, far: 20, closer: 4.5 });
}

/** 5. Cheese: the longest steel, with the most ways to change your mind. */
function cheese(k) {
  const c = marks.cheese;
  step(k, MENU, { s: c - 21, t: LEFT, half: 1.7, lip: 4 });
  on(k, c - 21, LEFT, { name: 'the cheese board', flush: true, kind: 'box', wide: 1.1, points: [[0, 0, 0.35], [22, 0, 0.55]] });
  step(k, MENU, { s: c - 25, half: 1.5, lip: 6 });
  on(k, c - 25, 0, { name: 'the cheese wire', flush: true, kind: 'round', up: 0.42, kinks: [[9, -2], [3, -14], [12, 0], [6, -22]] });
  // Right: a log that points at the wall.
  const a = c - 26;
  step(k, MENU, { s: a, t: RIGHT - 3.5, half: 1.6, lip: 6 });
  on(k, a, RIGHT - 3.5, { name: 'the salami', flush: true, kind: 'log', points: [[0, 0, 0.42], [4, 0.2, 0.5], [10, 2, 0.75]] });
  board(k, 'the cellar door', c - 17, 1, { foot: 14.6, far: 20, closer: 4 });
  // The crackers: three short ones in a row on the left, a rail you leave upward, and the last fat tube.
  const e = marks.crackers;
  for (const [s, t] of [[-11, LEFT - 2], [-5.5, LEFT], [0, LEFT + 2]]) cracker(k, e + s - 1.4, t);
  step(k, MENU, { s: before('crackers', 12), half: 1.5, lip: 6 });
  on(k, before('crackers', 12), 0, { name: 'the cheese knife', flush: true, kind: 'flat', soft: true, points: [[0, 0, 0.42], [4, 0, 0.5], [8, 0, 0.7], [12, 0, 1.3]] });
  crust(k, 'crackers', RIGHT);
}

/** A short fat box right on the snow: slide it, tap it, or hop from one to the next. */
function cracker(k, s, t) {
  step(k, MENU, { s, t, half: 1.3, lip: 4 });
  on(k, s, t, { name: 'a cracker', flush: true, kind: 'box', wide: 1.2, legs: false, points: [[0, 0, 0.5], [2.2, 0, 0.75]] });
  k.box({ name: 'a cracker', ...k.from(MENU.x, MENU.z, 270, s + 1.1, t), faces: 270, long: 2, wide: 1.1, high: 1, on: -0.45, tone: 'wood' });
}

/** A wall of planks along the edge, with a rail on its rim. `side` 1 is the right edge. */
function board(k, name, s, side, { high = 3, steep = 64, far = 16, foot = 13.2, closer = 0 } = {}) {
  const r = 3.8;
  // With `closer` it comes toward you by so many meters, and whoever goes straight on goes up.
  const inward = (u) => foot - closer * u * u;
  const path = [0, 0.5, 1].map((u) => k.from(MENU.x, MENU.z, 270, s + far * u, side * inward(u))).map((p) => [p.x, p.z]);
  if (side < 0) path.reverse();
  k.sweep({ name, step: 1, fade: 3.5, from: 0, path, made: 'groomed', section: (p) => p.arc(steep, r).lineToHeight(high).mark('top').line(1.6, 0).lineToHeight(0, -38) });
  const rim = r * Math.sin((steep * Math.PI) / 180) + (high - r * (1 - Math.cos((steep * Math.PI) / 180))) / Math.tan((steep * Math.PI) / 180) + 0.3;
  k.rail({ name: `the rim of ${name}`, kind: 'round', legs: false, soft: true, points: [[0.25, 0.12], [0.5, 0.2], [0.78, 0.25]].map(([u, h]) => { const p = k.from(MENU.x, MENU.z, 270, s + far * u, side * (inward(u) + rim)); return [p.x, p.z, h]; }) });
}

/** 7. Dessert: a hip on the left, a spine in the middle, a quarter pipe on the right. */
function dessert(k) {
  const s = marks.dessert;
  hip(k, s + 2);
  const points = [];
  for (let u = 0; u <= 36; u += 6) { const p = k.from(MENU.x, MENU.z, 270, s - 2 + u, 0); points.push([p.x, p.z, 2.3 * Math.min(1, (u + 3) / 14, (39 - u) / 12)]); }
  k.ridge({ name: 'the ice cream', path: points, left: 31, right: 31, round: 1.9, toe: 2.4, made: 'groomed' });
  board(k, 'the pie dish', s - 2, 1, { high: 3.6, steep: 74, far: 34, foot: 11.5 });
}

/** A kicker whose landing lies on its left side: lean over a little, and the hill turns with you. */
function hip(k, s) {
  const up = 8;
  const high = 2.2;
  k.field({
    name: 'the cream puff', ...k.from(MENU.x, MENU.z, 270, s + 8, -11), faces: 270, long: 36, wide: 18, made: 'groomed', size: 0.8, cuts: [-8],
    raise(a, t, y) {
      const u = a + 8; // the lip is at 0
      if (u < -up) return y;
      if (u <= 0) return y + high * ((u + up) / up) ** 2 * (1 - soft((Math.abs(t) - 2.8) / 3.6));
      const top = (high - 0.2) * (1 - soft((u - 9) / 17));
      return y + Math.max(0, top - (t < -1.5 ? (-1.5 - t) * 0.45 : t > 3 ? (t - 3) * 0.9 : 0));
    },
  });
}

/** Seven tall boards with a number, one at each course. They can be read from the top of the hill. */
function boards(k) {
  const at = { bread: -22, soup: -14, salad: -32, fish: -16, cheese: -32, roast: -18, dessert: -8 };
  Object.keys(at).forEach((key, i) => {
    const p = (t) => k.from(MENU.x, MENU.z, 270, marks[key] + at[key], -HALF - 3 + t);
    for (const t of [-1.3, 1.3]) k.post({ name: 'course board', ...p(t), high: 6.4, trunk: 0.09, tone: 'wood' });
    k.box({ name: `course board ${i + 1}`, ...p(0), faces: 90, long: 0.14, wide: 3, high: 3, on: 3.3, tone: 'orange' });
    k.sign({ ...p(2.6), faces: 90, text: COURSES[i], number: i + 1 });
  });
}
const COURSES = ['Bread and Butter', 'Soup', 'Salad', 'Fish', 'Cheese', 'The Main', 'Dessert'];
