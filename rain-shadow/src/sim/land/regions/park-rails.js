// Steel in Salt Lick Park: Cutlery, nine rails in a row (p.36), The Grinder, and the easy boxes along the other lines.

import { RAD } from '../../numbers.js';
import { on } from './park-ways.js';

/** The line Cutlery lies on. It crosses the hill instead of falling down it, or you would be much too fast for steel. */
export const DRAWER = { x: 1447, z: 2980, faces: 193, fall: 7.5 };
const FIRST = 9; // meters from there to the Knife
const APART = 20; // from one rail to the next
export const GRINDER = { x: 1386, z: 3408, faces: 270 };

/**
 * A rail inside a frame. `points` are [s, t, height over the snow]; with `kinks` it is a row of [length, angle] instead,
 * beginning at [s, t, height], which stays straight wherever the snow goes. `flush` is for one with a `step` in front: it
 * begins on top of the step, so you can simply ride on, slow or fast, and nobody runs into its end. Popping works as well.
 */
export function steel(k, f, { s = 0, t = 0, up = 0.45, points = null, kinks = null, flush = false, ...o }) {
  const at = (a, b) => k.from(f.x, f.z, f.faces, a, b);
  const begin = at(s - 0.62, t);
  if (points) {
    const list = points.map(([a, b, h]) => { const p = at(s + a, t + b); return [p.x, p.z, h]; });
    return k.rail({ ...o, points: flush ? [[begin.x, begin.z, 0.05], ...list] : list });
  }
  let p = at(s, t);
  let high = k.sea(p.x, p.z) + up;
  const list = [[p.x, p.z, high]];
  if (flush) list.unshift([begin.x, begin.z, k.sea(begin.x, begin.z) + 0.05]);
  for (const [long, angle] of kinks) {
    s += long * Math.cos(angle * RAD);
    high += long * Math.sin(angle * RAD);
    p = at(s, t);
    list.push([p.x, p.z, high]);
  }
  return k.rail({ ...o, points: list, sea: true });
}

/** The little kicker in front of a rail. It ends half a meter before it, as high as the steel. Its sides are soft. */
export function step(k, f, { s, t = 0, half = 1.3, lip = 8, r = 9 }) {
  const place = (a) => k.from(f.x, f.z, f.faces, a, t);
  const before = place(s - 3.5);
  const after = place(s - 2.5);
  const long = r * (Math.sin(lip * RAD) - Math.sin(Math.atan(k.sea(after.x, after.z) - k.sea(before.x, before.z)))) + 0.9;
  return k.ramp({ name: 'step', ...place(s - 0.5 - long), faces: f.faces, half, wall: (d) => 0.35 + 0.5 * Math.min(1, d / long), draw: (pen) => pen.arc(lip, r).line(0.9) });
}

export function shape(k) {
  k.line({ name: 'the drawer', ...DRAWER, half: 9, blend: 16, fit: false, draw: (p) => p.line(188, -DRAWER.fall) });
  k.line({ name: 'under The Grinder', x: 1412, z: 3408, faces: 270, half: 13, blend: 20, draw: (p) => p.line(12, -14).arc(-10, 60).line(62, -10).arc(-14, 60).line(76) });
}

export function build(k) {
  cutlery(k);
  grinder(k);
  easy(k);
}

function cutlery(k) {
  const f = DRAWER;
  const s = (i) => FIRST + APART * i;
  for (let i = 0; i < 9; i++) step(k, f, { s: s(i) });
  steel(k, f, { name: 'the Knife', flush: true, kind: 'flat', wide: 0.06, s: s(0), points: [[0, 0, 0.42], [10, 0, 0.5]] });
  steel(k, f, { name: 'the Fork', flush: true, kind: 'box', wide: 0.3, s: s(1), points: [[0, 0, 0.42], [5, 0, 0.5]] });
  for (const side of [-1, 1]) steel(k, f, { name: 'a prong', kind: 'round', s: s(1), points: [[5, side * 0.1, 0.5], [6.2, side * 0.42, 0.5], [10, side * 0.42, 0.55]] });
  steel(k, f, { name: 'the Spoon', flush: true, kind: 'flat', wide: 0.2, soft: true, s: s(2), points: [[0, 0, 0.42], [3.5, 0.35, 0.42], [6.8, 0.9, 0.35], [10, 1, 0.55]] });
  steel(k, f, { name: 'the Bread Knife', flush: true, kind: 'box', s: s(3), up: 0.55, tone: 'dark', kinks: [[2.6, 0], [2.6, -18], [2.6, 0], [2.6, -18], [2, 0]] });
  steel(k, f, { name: 'the Butter Knife', flush: true, kind: 'box', wide: 0.9, s: s(4), points: [[0, 0, 0.35], [8, 0, 0.4]] });
  steel(k, f, { name: 'the Whisk', flush: true, kind: 'round', soft: true, s: s(5), points: [[0, 0, 0.42], [2.2, 0, 1.2], [4.8, 0, 1.55], [7.4, 0, 1.15], [9.6, 0, 0.3]] });
  steel(k, f, { name: 'a Chopstick', flush: true, kind: 'round', s: s(6), points: [[0, 0, 0.42], [8, 0.3, 0.5]] });
  steel(k, f, { name: 'the other Chopstick', kind: 'round', s: s(6), points: [[1.6, 2.2, 0.12], [3.4, 2.1, 0.42], [11, 1.7, 0.5]] });
  steel(k, f, { name: 'the Corkscrew', flush: true, kind: 'round', soft: true, s: s(7), points: [[0, 0, 0.42], [2.6, 0.7, 0.5], [5.4, -0.4, 0.55], [8.2, -0.8, 0.5], [10.8, -0.5, 0.45]] });
  // 12 m of steel (p.56), and at the end it turns away from the hill and up, like the real one.
  steel(k, f, { name: 'the Ladle', flush: true, kind: 'flat', wide: 0.12, soft: true, s: s(8), points: [[0, 0, 0.42], [3.5, 0, 0.5], [6.3, 0, 0.42], [8.3, 0.3, 0.27], [9.8, 1.1, 0.5], [10.6, 2.2, 1.1]] });
  k.start('cutlery', {
    ...k.from(f.x, f.z, f.faces, -14), faces: f.faces, speed: 7, end: FIRST + 9 * APART + 14, lines: [
      'All nine, in order, without a break.',
      'Only the wide ones: the Fork, the Bread Knife, the Butter Knife.',
      'Alongside, popping off every little kicker.',
      'Nine rails, nine tricks, no repeats.',
      '450 on to the Ladle, front swap, 630 off.',
    ],
  });
}

function grinder(k) {
  const f = GRINDER;
  for (const t of [-4, 4]) step(k, f, { s: 0, t, half: 1.8 });
  // The long dark box: down, flat, down, flat, down. 20 m.
  steel(k, f, { name: 'the long box', flush: true, kind: 'box', wide: 0.5, t: -4, up: 0.49, tone: 'dark', kinks: [[3.6, -12], [4, 0], [4, -20], [4, 0], [3.9, -20]] });
  // The worm lies right on the snow. You ride onto it, and wherever it crosses your way you ride over it.
  steel(k, f, { name: 'the worm', kind: 'round', soft: true, points: [[0, 0, 0.1], [3, 0.2, 0.22], [7, 1.1, 0.25], [12, 2.6, 0.25], [18, 2.2, 0.25], [24, -1, 0.25], [30, -2.8, 0.25], [36, -0.8, 0.22]] });
  steel(k, f, { name: 'the waterfall', flush: true, kind: 'flat', t: 4, up: 0.45, kinks: [[3.4, 0], [2, -32], [3.4, 0], [2, -32], [3.4, 0], [1.6, -32]] });
  step(k, f, { s: 24, t: 4, half: 1.6 });
  steel(k, f, { name: 'the handle', flush: true, kind: 'round', soft: true, t: 4, s: 24, points: [[0, 0, 0.5], [2.5, 0, 1.3], [5.5, -0.2, 1.7], [8.5, -0.5, 1.25], [11, -0.7, 0.35]] });
  step(k, f, { s: 41, half: 3 });
  steel(k, f, { name: 'the tray', flush: true, kind: 'box', wide: 1.2, s: 41, t: 0, points: [[0, 0, 0.5], [10, 0, 0.6]] });
  k.extra({ key: 'grinder', name: 'The Grinder', ...k.from(f.x, f.z, f.faces, 20), text: 'Fifty meters of steel in one piece. Get off as late as you can.' });
  k.start('grinder', {
    ...k.from(f.x, f.z, f.faces, -22), faces: f.faces, speed: 7, end: 62, lines: [
      'Left: the long box, down, flat, down, flat, down.',
      'Middle: the worm, and change to whatever comes close.',
      'Right: the waterfall, then over the handle.',
      'Everything ends at the tray, so meet there.',
    ],
  });
}

function easy(k) {
  // The rail section of the medium line, three next to each other.
  const m = { x: 1925, z: 3170, faces: 268 };
  for (const t of [-6, 0, 6]) step(k, m, { s: 0, t, half: 1.5, lip: 3, r: 12 });
  steel(k, m, { name: 'the cutting board', flush: true, kind: 'box', wide: 0.9, t: -6, points: [[0, 0, 0.38], [9, 0, 0.45]] });
  steel(k, m, { name: 'the oven rail', flush: true, kind: 'box', t: 0, up: 0.45, tone: 'dark', kinks: [[3.5, -8], [3.5, -20], [3.5, -2], [3, -20]] });
  steel(k, m, { name: 'the broom', flush: true, kind: 'log', t: 6, points: [[0, 0, 0.42], [11, 0, 0.6]] });
  // Two boxes flat on the snow for the very first slide, on the way to Pinch.
  steel(k, on('small', 196), { name: 'the first box', kind: 'box', wide: 1, t: 3, points: [[0, 0, 0.14], [6, 0, 0.2]] });
  steel(k, on('door', 220), { name: 'a log', kind: 'log', t: 2, points: [[0, 0, 0.15], [9, 0, 0.5]] });
  steel(k, on('small', 392), { name: 'the second box', kind: 'box', wide: 0.7, t: -3, points: [[0, 0, 0.15], [7, 0, 0.3]] });
}
