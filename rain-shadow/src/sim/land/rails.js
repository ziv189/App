// Rails, boxes, logs, wires: anything thin that a ski can slide along. Here they are only lines in space. How a skier
// gets on, stays on and gets off is in sim/rail.js.
//
// Every rail is a row of points on its top edge, straight from one to the next, in the game's own coordinates:
// { x, y, z } and how far along they are (s).

import { curve } from './frames.js';
import { gx, gz } from './map.js';

const SIZE = 16; // meters along a square of the list below
const KINDS = {
  round: { wide: 0.06, made: 'steel' }, // a handrail, a pipe
  flat: { wide: 0.1, made: 'steel' },
  box: { wide: 0.45, made: 'plastic' }, // wide enough to slide straight
  log: { wide: 0.3, made: 'wood' },
  wire: { wide: 0.03, made: 'steel' },
  edge: { wide: 0.12, made: 'steel' }, // the edge of something that is drawn anyway
};

export const rails = [];
const squares = new Map();
const key = (i, j) => i * 8192 + j;

/**
 * `points` are [map x, map z, height]. Heights are over the ground below, or over the sea with `sea`. Three or more
 * points make kinks; with `soft` they make a curve. `height` is the game's own ground height, handed in by world.js.
 */
export function rail({ name, kind = 'round', points, wide = KINDS[kind].wide, made = KINDS[kind].made, soft = false, sea = false, legs = kind !== 'edge', drawn = kind !== 'edge', tone = null }, height) {
  let p = points.map(([X, Z, h]) => [gx(X), gz(Z), h]);
  if (soft) {
    const c = curve(points, 0.5);
    p = c.x.map((x, i) => [x, c.z[i], c.rest[i][0]]);
  }
  const r = { name, kind, wide, made, legs, drawn, tone, x: [], y: [], z: [], s: [0], count: p.length, length: 0, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  for (const [x, z, h] of p) {
    r.x.push(x);
    r.z.push(z);
    r.y.push(sea ? h - 2260 : height(x, z) + h);
    r.x0 = Math.min(r.x0, x);
    r.x1 = Math.max(r.x1, x);
    r.z0 = Math.min(r.z0, z);
    r.z1 = Math.max(r.z1, z);
  }
  for (let i = 1; i < r.count; i++) r.s.push(r.s[i - 1] + Math.hypot(r.x[i] - r.x[i - 1], r.y[i] - r.y[i - 1], r.z[i] - r.z[i - 1]));
  r.length = r.s[r.count - 1];
  rails.push(r);
  const seen = new Set();
  for (let i = 1; i < r.count; i++) {
    const n = Math.max(1, Math.ceil(Math.hypot(r.x[i] - r.x[i - 1], r.z[i] - r.z[i - 1]) / 4));
    for (let q = 0; q <= n; q++) {
      const x = r.x[i - 1] + ((r.x[i] - r.x[i - 1]) * q) / n;
      const z = r.z[i - 1] + ((r.z[i] - r.z[i - 1]) * q) / n;
      for (const [dx, dz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) seen.add(key(Math.floor((x + dx) / SIZE), Math.floor((z + dz) / SIZE)));
    }
  }
  for (const k of seen) squares.has(k) ? squares.get(k).push(r) : squares.set(k, [r]);
  return r;
}

/** The rails whose line comes within two meters of this point's square, or undefined. */
export const railsNear = (x, z) => squares.get(key(Math.floor(x / SIZE), Math.floor(z / SIZE)));
