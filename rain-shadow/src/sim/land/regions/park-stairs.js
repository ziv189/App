// The Servants' Stairs: a street on a mountain. Three flights of steps one below the other, with handrails down the middle,
// stone ledges on both sides, a raked plaza between them, and at the bottom The Kitchen, a hut whose roof begins where the
// snow ends. None of it is in the bible.
//
// It runs across the hill a little, and the plazas are raked and never rolled (`sugar` in numbers.js), so everybody comes
// to the top of the next steps with 30 to 40 km/h. That is enough to jump over all of them. Whoever is slower rides down
// the steps. It shakes, it is slow, and it is no place to come down from a big jump.

import { RAD } from '../../numbers.js';
import { gx, gz } from '../map.js';
import { ground } from '../mountain.js';
import { lip, smooth as soft, wall } from './bits.js';
import { kicker } from './park-jumps.js';
import { steel, step } from './park-rails.js';
import { raked } from './raked.js';

export const STREET = { x: 1338, z: 2984, faces: 242 };
const HALF = 20;
const WIDE = 6; // meters from the middle of the steps to their side
const HIGH = 0.16; // one step...
const DEEP = 0.3;
const FALLS = Math.atan(HIGH / DEEP) / RAD; // ...and how steep a line over their edges is

export const TOWELS = [0, 3]; // where the two handrails of the second flight are, in meters to the right of the middle

/** How many steps, after how many of them there is a landing of so many meters, and how long the snow behind them is that you come down on. */
const SETS = [
  { key: 'first', steps: 13, bank: 9 },
  { key: 'second', steps: 18, bank: 10.5 },
  { key: 'third', steps: 22, rest: 11, flat: 2.6, bank: 13 },
];
const run = (o) => o.steps * DEEP + (o.flat ?? 0);

/** Meters from the top to everything. */
export const marks = {};
let long = 0;
export const made = {};

const IN = [[1444, 2981], [1431, 2986], [1414, 2984], [1394, 2974], [1374, 2970], [1356, 2974], [1340, 2983]];
const OUT = [[1126, 3097], [1110, 3118], [1100, 3150], [1097, 3190], [1092, 3232]];

export function shape(k) {
  made['down to the stairs'] = k.run({ name: 'down to the stairs', path: IN, half: 7, blend: 14, calm: 30, even: 0.8 });
  k.clear({ path: IN, half: 17 });
  const drawn = k.line({
    name: 'under the stairs', ...STREET, half: HALF, blend: 16, fit: false,
    draw(p) {
      p.line(20, -8).mark('top');
      for (const o of SETS) {
        // The snow falls away a little sooner and steeper than the steps do, or it would lie on them.
        p.line(4, -7).mark(o.key).arc(-36, 3);
        if (o.rest) p.line((o.rest * HIGH - 0.75) / 0.588).arc(-8, 2.5).line(o.flat - 0.6).arc(-31, 3).line(((o.steps - o.rest) * HIGH - 1.1) / 0.515);
        else p.line((o.steps * HIGH - 0.2) / 0.588);
        p.arc(-27, 6).mark(`${o.key} foot`).line(o.bank).arc(-5.5, 22).line(23);
      }
      return p.mark('hut').arc(-30, 3).line(8).arc(-13, 5).mark('deck').line(5.5).arc(-25, 6).line(17).arc(-4, 24).line(3);
    },
  });
  for (const key in drawn.marks) marks[key] = drawn.marks[key].s;
  long = drawn.length;
  const end = k.from(STREET.x, STREET.z, STREET.faces, long);
  made['out of the stairs'] = k.run({ name: 'out of the stairs', path: [[end.x, end.z], ...OUT.slice(1)], half: 11, blend: 16, calm: 40, even: 0.9 });
  k.clear({ path: [[end.x, end.z], ...OUT.slice(1)], half: 22 });
  k.clear({ path: [[STREET.x, STREET.z], [end.x, end.z]], half: HALF + 9 });
}

const at = (k, s, t = 0) => k.from(STREET.x, STREET.z, STREET.faces, s, t);
/** Something that starts at a height over the snow, or over whatever lies there by now, and not over the hill. */
const lift = (k, p, up) => k.sea(p.x, p.z) + up - 2260 - ground(gx(p.x), gz(p.z));

export function build(k) {
  const point = (s) => { const p = at(k, s); return [p.x, p.z]; };
  const strip = (from, to) => raked(k, [point(from), point(to)], HALF * 2 + 6);
  raked(k, IN.slice(-4), 16);
  strip(0, marks.first);
  strip(marks['first foot'] + 4, marks.second);
  strip(marks['second foot'] + 4, marks.third);
  strip(marks['third foot'] + 4, marks.hut);
  for (const o of SETS) flight(k, o);
  first(k);
  second(k);
  third(k);
  plazas(k);
  kitchen(k);
  k.extra({ key: 'stairs', name: 'The Servants’ Stairs', ...at(k, 54), text: 'Three flights of steps, a handrail down the middle of each, and a hut at the bottom that you can ski right over.' });
  k.start('stairs', { ...at(k, 1), faces: STREET.faces, speed: 7, end: long - 20, lines: [
    'The handrail down the middle, three times.',
    'All of the steps, jumped, and nothing else touched.',
    'Ledge, steps, ledge, and then over the roof of The Kitchen.',
  ] });
  k.sign({ ...at(k, 4, 15), faces: STREET.faces - 180, text: 'The Servants’ Stairs', number: 0 });
}

/**
 * One flight of steps. What you see are the steps, and what the skis feel is the line over their edges, because a ski is as
 * long as six of them.
 */
function flight(k, o) {
  const edge = marks[o.key];
  const from = edge - 7;
  const a = at(k, from);
  const before = at(k, edge - 4);
  const top = k.sea(a.x, a.z) + 0.05;
  const lean = Math.atan((k.sea(before.x, before.z) - top + 0.05) / 3) / RAD;
  const rows = (pen) => {
    for (let i = 0; i < o.steps; i++) {
      pen.drop(HIGH).line(DEEP, 0);
      if (i + 1 === o.rest) pen.line(o.flat, 0);
    }
    return pen;
  };
  k.ramp({
    name: 'the steps', ...a, faces: STREET.faces, half: WIDE, wall: (s) => 0.1 + 2.5 * soft((s - 7 - run(o)) / 4), lift: lift(k, a, 0.05), level: true,
    made(s) {
      if (s < 6.9) return 'sugar';
      if (s > 7 + run(o)) return 'groomed';
      // Snow lies in the back of every step, where nobody treads, and on all of the landing.
      const u = s - 7;
      const first = (o.rest ?? o.steps) * DEEP - DEEP;
      const on = u < first ? u % DEEP : u < first + DEEP + (o.flat ?? 0) ? u - first : (u - first - o.flat) % DEEP;
      return on < DEEP / 2 || (o.rest && on > DEEP && on < o.flat) ? 'groomed' : 'concrete';
    },
    draw: (pen) => rows(pen.line(7 / Math.cos(lean * RAD), lean)).line(8, -34),
  });
  const tops = [[0, 0]]; // the line over their edges: meters behind the first one, and how deep below it
  for (let i = 1; i <= o.steps; i++) {
    const [s, y] = tops.at(-1);
    tops.push([s + DEEP, y - HIGH]);
    if (i === o.rest) tops.push([s + DEEP + o.flat, y - HIGH]);
  }
  const y0 = top + Math.tan(lean * RAD) * 7 - 2260;
  const felt = k.field({
    name: 'the steps', ...at(k, edge + run(o) / 2), faces: STREET.faces, long: run(o), wide: WIDE * 2,
    raise(s, t, y) {
      const u = s + run(o) / 2;
      let i = 1;
      while (i < tops.length - 1 && tops[i][0] < u) i++;
      const [p, q] = [tops[i - 1], tops[i]];
      return Math.max(y, y0 + p[1] + ((q[1] - p[1]) * (u - p[0])) / (q[0] - p[0]));
    },
    // Snow lies on the landing in between, or slow people would come to a stop there.
    made: (s) => (o.rest && s + run(o) / 2 > o.rest * DEEP && s + run(o) / 2 < o.rest * DEEP + o.flat ? 'hardpack' : 'stairs'),
  });
  felt.unseen = true;
  // Snow lies on every step, and its stone edge sticks out. Without that nobody would see from above that these are steps.
  for (let i = 0; i < o.steps; i++) k.box({ name: 'the edge of a step', ...at(k, edge + i * DEEP + (o.rest && i >= o.rest ? o.flat : 0) - 0.05), faces: STREET.faces, long: 0.1, wide: WIDE * 2, high: 0.05, on: -0.07, tone: 'rock' });
  o.y0 = y0 + 2260;
}

/**
 * Down beside the steps or between them: level before the edge, as steep as the steps, and out. `up` is how high it is over
 * the plaza, `over` over the edges of the steps, `out` [meters, angle] what follows behind the last one.
 */
function along(o, { before: b, up = 0.42, over = 0.7, out = [[1.2, -20]] }) {
  const parts = [];
  // It may rise a little before the edge, so that it is high enough over the steps.
  parts.push([b + 0.35, (Math.atan((over - up) / (b + 0.35)) * 180) / Math.PI - 4]);
  const first_ = (o.rest ?? o.steps) * DEEP;
  parts.push([first_ / Math.cos(FALLS * RAD), -FALLS]);
  if (o.rest) parts.push([o.flat, 0], [((o.steps - o.rest) * DEEP) / Math.cos(FALLS * RAD), -FALLS]);
  return [...parts, ...out];
}

function handrail(k, o, t, name, { before: b = 4, ...r } = {}) {
  const s = marks[o.key] - b;
  step(k, STREET, { s, t, half: 1.4, lip: 6 });
  return steel(k, STREET, { name, flush: true, kind: 'round', s, t, up: 0.42, kinks: along(o, { before: b, ...r }), ...r });
}

/** A ledge of stone beside the steps, 70 cm wide. Its middle is what the skis slide on. */
function ledge(k, o, t, name, { before: b = 5, wide = 0.7, ...r } = {}) {
  const s = marks[o.key] - b;
  const p = at(k, s, t);
  const kinks = along(o, { before: b, over: 0.5, up: 0.4, ...r });
  step(k, STREET, { s, t, half: 1.2, lip: 5 });
  k.ramp({
    name, ...p, faces: STREET.faces, half: wide / 2, wall: 0.03, lift: lift(k, p, 0.4), level: true, made: 'concrete', calm: 0.01,
    draw(pen) { for (const [l, a] of kinks) pen.line(l, a); return pen; },
  });
  return steel(k, STREET, { name, flush: true, kind: 'edge', wide: 0.5, made: 'concrete', s, t, up: 0.4, kinks });
}

function first(k) {
  const o = SETS[0];
  handrail(k, o, 0, 'the banister');
  for (const side of [-1, 1]) ledge(k, o, side * (WIDE + 0.9), 'a stone ledge');
}

/** Two handrails, close enough to jump from one to the other, and each has something in front of it that leads onto it through the air. */
function second(k) {
  const o = SETS[1];
  const b = 11;
  const s = marks.second - b;
  handrail(k, o, TOWELS[0], 'the towel rail', { kind: 'flat', before: b });
  step(k, STREET, { s: s - 13, t: TOWELS[0], half: 1.4, lip: 6 });
  steel(k, STREET, { name: 'the clothes rail', flush: true, kind: 'flat', s: s - 13, t: TOWELS[0], points: [[0, 0, 0.42], [4, 0, 0.5], [9.5, 0, 1]] });
  handrail(k, o, TOWELS[1], 'the other towel rail', { before: b });
  slab(k, 'a stone bench', s - 12, TOWELS[1], 8.5);
  for (const side of [-1, 1]) ledge(k, o, side * (WIDE + 0.9), 'a stone ledge');
}

/** With a landing in the middle, and the rail has two kinks for it. */
function third(k) {
  const o = SETS[2];
  handrail(k, o, 0, 'the double kink');
  for (const side of [-1, 1]) ledge(k, o, side * (WIDE + 0.9), 'a stone ledge');
}

/** A bench of stone on a plaza, to slide along or to turn on. */
function slab(k, name, s, t, length, { wide = 0.9, up = 0.4, ends = 0.75 } = {}) {
  const p = at(k, s, t);
  const q = at(k, s + length, t);
  const lean = Math.atan((k.sea(q.x, q.z) + ends - k.sea(p.x, p.z) - up) / length) / RAD;
  step(k, STREET, { s, t, half: 1.5, lip: 4 });
  k.ramp({ name, ...p, faces: STREET.faces, half: wide / 2, wall: 0.03, lift: lift(k, p, up), level: true, made: 'concrete', calm: 0.01, draw: (pen) => pen.line(length, lean) });
  return steel(k, STREET, { name, flush: true, kind: 'edge', wide: 0.6, made: 'concrete', s, t, up, kinks: [[length / Math.cos(lean * RAD), lean]] });
}

function plazas(k) {
  // First plaza. Beside the steps the snow falls away, and somebody has stamped a lip at the top of it.
  for (const t of [-13.5, 13.5]) lip(k, { name: 'a stamped lip', ...at(k, marks.first - 0.5, t), faces: STREET.faces, up: 6, high: 0.8, half: 2, soft: 1.6, out: 1.6, made: 'groomed' });
  for (const t of [-13.5, 13.5]) lip(k, { name: 'a stamped lip', ...at(k, marks.second - 0.5, t), faces: STREET.faces, up: 6.5, high: 0.95, half: 2.2, soft: 1.6, out: 1.6, made: 'groomed' });
  slab(k, 'a window sill', marks.second - 25, -9.8, 9);
  basket(k, marks.second - 20, 9.8);
  // Second plaza, left: a kicker, and the whole plaza to fly over. You come down on the bank beside the next steps.
  kicker(k, { name: 'over the plaza', ...at(k, marks.third - 15, -14.4), faces: STREET.faces, gap: 13, lip: 20, r: 12, half: 2.4, deck: 3.2, land: 3.8, flat: 8, round: 12, down: 27, fade: 14 });
  // Right: a rail that bends toward a wall, and the wall.
  const a = marks.third - 27;
  step(k, STREET, { s: a, t: 9.2, half: 1.5, lip: 6 });
  steel(k, STREET, { name: 'the clothes line', flush: true, kind: 'round', soft: true, s: a, t: 9.2, points: [[0, 0, 0.42], [4, 0.2, 0.5], [8, 1.2, 0.7], [11, 2.6, 0.85]] });
  // It comes toward you a little, so that whoever goes straight on goes up.
  const path = [[7, 15.6], [16, 14], [26, 10.8]].map(([u, t]) => at(k, a + u, t)).map((p) => [p.x, p.z]);
  wall(k, 'the garden wall', path, { r: 4, steep: 66, top: 1.4, fade: 4 });
  // In the middle, before the double kink: a long low box.
  step(k, STREET, { s: marks.third - 23, t: 0, half: 1.6, lip: 4 });
  steel(k, STREET, { name: 'the ironing table', flush: true, kind: 'box', wide: 1, s: marks.third - 23, t: 0, points: [[0, 0, 0.35], [9, 0, 0.7]] });
  // Third plaza: two things to do on the way to the roof.
  const c = marks.hut - 15;
  step(k, STREET, { s: c, t: -7, half: 1.5, lip: 6 });
  steel(k, STREET, { name: 'the curtain rod', flush: true, kind: 'round', s: c, t: -7, points: [[0, 0, 0.42], [4, 0, 0.6], [9, 0, 0.7]] });
  slab(k, 'the other stone bench', c, 7, 7);
  basket(k, c + 2, 12);
}

/** A short fat box that stands on the snow: put one end of your skis on it and go over, or slide it. */
function basket(k, s, t) {
  step(k, STREET, { s, t, half: 1.4, lip: 5 });
  steel(k, STREET, { name: 'the laundry basket', flush: true, kind: 'box', wide: 1.2, legs: false, s, t, points: [[0, 0, 0.5], [2.2, 0, 0.8]] });
  k.box({ name: 'the laundry basket', ...at(k, s + 1.1, t), faces: STREET.faces, long: 2, wide: 1.1, high: 1, on: -0.45, tone: 'wood' });
}

/** The hut. Its roof begins where the snow ends, falls a little, and then there is a deck, and then a slope to land on. */
export const HUT = { long: 8.4, wide: 9, tilt: 13 };
function kitchen(k) {
  const s = marks.hut;
  const a = at(k, s - 3);
  const edge = at(k, s);
  const top = k.sea(edge.x, edge.z) + 0.25;
  const fall = Math.tan(HUT.tilt * RAD);
  const p = at(k, s + HUT.long / 2);
  k.ramp({ name: 'the snow behind The Kitchen', ...at(k, s - 6), faces: STREET.faces, half: HUT.wide / 2 - 0.1, wall: 1.2, draw: (pen) => pen.line(2, -8).lineTo(6.2, (Math.atan((top - k.sea(at(k, s - 4).x, at(k, s - 4).z)) / 4.2) * 180) / Math.PI) });
  k.block({ name: 'The Kitchen', x: p.x, z: p.z, faces: STREET.faces, long: HUT.long, wide: HUT.wide, top: top - (HUT.long / 2) * fall, tilt: HUT.tilt, made: 'tin' });
  // Both sides of the roof have a gutter that holds more than water.
  for (const side of [-1, 1]) {
    const t = side * (HUT.wide / 2 - 0.35);
    const q = [0.4, HUT.long - 0.1].map((u) => [at(k, s + u, t), top - u * fall + 0.3]);
    k.rail({ name: 'the gutter', kind: 'flat', wide: 0.14, sea: true, legs: false, points: [[at(k, s - 1.2, t).x, at(k, s - 1.2, t).z, k.sea(at(k, s - 1.2, t).x, at(k, s - 1.2, t).z) + 0.1], ...q.map(([w, y]) => [w.x, w.z, y])] });
  }
  // The deck, and the long table on it.
  const d = s + HUT.long;
  const m = at(k, d + 3);
  const floor = k.sea(m.x, m.z) + 0.1;
  // Nobody has swept it, and that is lucky for whoever is slow on the roof.
  k.block({ name: 'the deck', x: m.x, z: m.z, faces: STREET.faces, long: 6, wide: 11.6, top: floor, made: 'wood' });
  k.field({ name: 'snow on the deck', ...at(k, d + 2.95), faces: STREET.faces, long: 5.9, wide: 11, made: 'powder', size: 0.6, raise: (u, t, y) => Math.max(y, floor - 2260 + 0.4 * soft((2.9 - u) / 0.8) * soft((5.5 - Math.abs(t)) / 1.1)) });
  // The chimney stands beside the house and not on it, so it is only in the way of people who ski into houses.
  k.post({ name: 'the chimney', ...at(k, s + 5, -HUT.wide / 2 - 0.5), high: 6, trunk: 0.5, seen: false });
  k.box({ name: 'the chimney', ...at(k, s + 5, -HUT.wide / 2 - 0.5), faces: STREET.faces, long: 0.9, wide: 0.9, high: 6, on: -0.5, tone: 'dark' });
}
