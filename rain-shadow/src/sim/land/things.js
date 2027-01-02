// What stands around: lamps, lift towers, fences, signs, huts, sails. Posts can be skied into, like a tree. Boxes are only
// there to look at, so anything you should bump into or stand on is a block instead (shapes.js).

import { gx, gz } from './map.js';

export const posts = []; // { x, z, y, height, trunk, name, tone }
export const boxes = []; // { x, y, z, wide, high, long, faces, lean, tone }: y is the bottom, lean tips it back in degrees
export const wires = []; // { points: [[x, y, z]...], thick, tone }
export const signs = []; // { x, y, z, faces, text, number }
export const lifts = []; // { key, kind, seats, held: [[x, y, z]...] where the cable lies on a wheel, foot to top, gauge, every, speed }
export const tracks = []; // { name, x: [], y: [], z: [], fx: [], fz: [] }: every 2 m along the middle of a railway, and the way it runs
export const stops = []; // { x, y, z, kind: 'stove' or 'sail', name, tied: the three corners of a sail }
export const paint = []; // { points: [[x, z]...] along the middle of a line on the ground, wide, tone }

/** How deep a lift cable hangs for every meter from one tower to the next, squared: 2 m over a span of 95 m. */
export const SAG = 0.00022;
/** A stove hut in meters, and how steep its roof is. */
export const HUT = { long: 5, wide: 4, high: 2.4, gable: 34 };

const SIZE = 8;
const squares = new Map();
const key = (x, z) => Math.floor(x / SIZE) * 8192 + Math.floor(z / SIZE);

/** Something upright you can hit. `trunk` is its radius. With `seen` false it is only there to be hit, because something else shows it. */
export function post({ name = 'post', x, z, high, trunk = 0.1, tone = 'steel', on = 0, seen = true }, height) {
  const p = { name, x: gx(x), z: gz(z), y: 0, height: high, trunk, tone };
  p.y = height(p.x, p.z) + on;
  if (seen) posts.push(p);
  const k = key(p.x, p.z);
  squares.has(k) ? squares.get(k).push(p) : squares.set(k, [p]);
  return p;
}

export function postAt(x, z, reach) {
  const i = Math.floor(x / SIZE);
  const j = Math.floor(z / SIZE);
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const list = squares.get((i + a) * 8192 + j + b);
      if (!list) continue;
      for (let n = 0; n < list.length; n++) {
        const p = list[n];
        const r = p.trunk + reach;
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return p;
      }
    }
  }
  return null;
}
