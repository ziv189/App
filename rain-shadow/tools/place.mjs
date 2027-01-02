// Takes a place out of the game for Blender: the ground as it is skied on, every tree, post, box, wire, sign and rail.
//
//   node tools/place.mjs [folder]          writes place.json and three lists of heights next to it (32 bit floats)
//
// Everything is in the game's own meters: x to the east, y up, z to the south, and Button Shack's doorstep is zero. In
// Blender that is (x, -z, y). art/place.py reads it. Whatever Blender makes goes back by the same numbers.

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as W from '../src/sim/world.js';
import * as T from '../src/sim/land/things.js';
import { near, pieces } from '../src/sim/land/pieces.js';

const out = resolve(process.argv[2] ?? 'art/out');
mkdirSync(out, { recursive: true });

/** The whole park: Button Shack, Pour, the pipe, the lanes, and everything from the Woodshed in the north to Seven Courses in the south. */
export const PLACE = { x0: -1070, x1: 200, z0: -550, z1: 650 };
/** What throws shadows into it: the sun stands low in the west. */
export const AROUND = { x0: -1900, x1: 420, z0: -1100, z1: 1000 };
/** The whole mountain, for the long view. */
export const ALL = { x0: -2140, x1: 3860, z0: -3240, z1: 760 };

for (let n = 0; n < W.PARTS; n++) W.prepare(n);

function heights(name, { x0, x1, z0, z1 }, step, read) {
  const cols = Math.round((x1 - x0) / step) + 1;
  const rows = Math.round((z1 - z0) / step) + 1;
  const list = new Float32Array(cols * rows);
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++) list[k++] = read(x0 + i * step, z0 + j * step);
  writeFileSync(`${out}/${name}.f32`, Buffer.from(list.buffer));
  return { file: `${name}.f32`, x0, z0, step, cols, rows };
}

const inside = ({ x0, x1, z0, z1 }, x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
const trees = [];
for (let i = Math.floor(AROUND.x0 / W.WOODS); i <= AROUND.x1 / W.WOODS; i++) {
  for (let j = Math.floor(AROUND.z0 / W.WOODS); j <= AROUND.z1 / W.WOODS; j++) {
    const t = W.trees(i, j);
    for (let k = 0; k < t.length; k += 5) if (inside(AROUND, t[k], t[k + 2])) trees.push([t[k], t[k + 1], t[k + 2], t[k + 3], t[k + 4]].map((v) => Math.round(v * 1000) / 1000));
  }
}
const g = W.makeSample();
const standsIn = (o) => inside(AROUND, o.x ?? o.points?.[0]?.[0] ?? 1e9, o.z ?? o.points?.[0]?.[2] ?? 1e9);
const plain = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : typeof v === 'function' ? undefined : v)));

const place = {
  place: PLACE, around: AROUND, all: ALL,
  ground: heights('ground', PLACE, 0.25, W.height),
  bare: heights('bare', PLACE, 0.5, (x, z) => W.bare(x, z)),
  wide: heights('wide', AROUND, 2, W.height),
  mountain: heights('mountain', ALL, 16, W.height),
  trees,
  rails: W.rails.filter((r) => inside(AROUND, r.x[0], r.z[0])).map((r) => ({
    name: r.name, kind: r.kind, made: r.made, wide: r.wide, points: Array.from(r.x, (x, i) => [x, r.y[i], r.z[i]].map((v) => Math.round(v * 1000) / 1000)),
  })),
  posts: T.posts.filter(standsIn).map(plain),
  boxes: T.boxes.filter(standsIn).map(plain),
  wires: T.wires.filter(standsIn).map(plain),
  signs: T.signs.filter(standsIn).map(plain),
  paint: T.paint.filter((p) => inside(AROUND, ...[p.points[0][0], p.points[0][p.points[0].length - 1]])).map(plain),
  stops: T.stops.filter(standsIn).map(plain),
  lifts: T.lifts.map(plain),
  pieces: pieces.filter((p) => p.x1 > PLACE.x0 && p.x0 < PLACE.x1 && p.z1 > PLACE.z0 && p.z0 < PLACE.z1).map((p) => ({
    name: p.name, kind: p.kind, x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, made: (() => { const s = p.made?.((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, 0, 0); return s ? s.id : null; })(),
  })),
  pour: { ...W.POUR },
};
writeFileSync(`${out}/place.json`, JSON.stringify(place));
W.sample(0, 0, g);
console.log(`${trees.length} trees, ${place.rails.length} rails, ${place.posts.length} posts, ${place.boxes.length} boxes, ${place.wires.length} wires, ${place.signs.length} signs, ${place.stops.length} stops, ${place.pieces.length} pieces in the place. Ground ${place.ground.cols} by ${place.ground.rows} points. In ${out}`);
