// Takes the whole mountain out of the game for art/light_far.py: how high it is, a point every 2 m, and every tree.
//
//   node tools/whole.mjs <folder>          writes whole.json, whole.f32 (heights) and whole_trees.f32 (x, y, z, height)

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { snowLine } from '../src/sim/land/mountain.js';
import * as W from '../src/sim/world.js';

const out = resolve(process.argv[2] ?? 'art/out');
mkdirSync(out, { recursive: true });
const ALL = { x0: -2140, x1: 3860, z0: -3240, z1: 760 }; // the same as in place.mjs
const STEP = 2;
const cols = (ALL.x1 - ALL.x0) / STEP + 1;
const rows = (ALL.z1 - ALL.z0) / STEP + 1;
const high = new Float32Array(cols * rows);
for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++) high[k++] = W.height(ALL.x0 + i * STEP, ALL.z0 + j * STEP);
const trees = [];
for (let i = Math.floor(ALL.x0 / W.WOODS); i <= ALL.x1 / W.WOODS; i++) {
  for (let j = Math.floor(ALL.z0 / W.WOODS); j <= ALL.z1 / W.WOODS; j++) {
    const t = W.trees(i, j);
    for (let k = 0; k < t.length; k += 5) trees.push(t[k], t[k + 1], t[k + 2], t[k + 3]);
  }
}
writeFileSync(`${out}/whole.f32`, Buffer.from(high.buffer));
writeFileSync(`${out}/whole_trees.f32`, Buffer.from(Float32Array.from(trees).buffer));
// Where the snow ends, as an x for every 10 m of z: on the other side the dunes have a light of their own.
const line = Array.from({ length: (ALL.z1 - ALL.z0) / 10 + 1 }, (_, n) => Math.round(snowLine(n * 10) + ALL.x0));
writeFileSync(`${out}/whole.json`, JSON.stringify({ x0: ALL.x0, z0: ALL.z0, step: STEP, cols, rows, trees: trees.length / 4, line }));
console.log(`${cols} by ${rows} heights, ${trees.length / 4} trees. In ${out}`);
