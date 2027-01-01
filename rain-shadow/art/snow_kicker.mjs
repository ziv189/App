// The exact outline of Pour's kicker and its deck for art/snow_kicker.py, and the ground around them, fine enough for
// blocks of snow to fall on.
//
//   node art/snow_kicker.mjs <folder>        writes kicker_shape.json and kicker_ground.f32 into it
//
// Everything in the game's own meters. The kicker points west, so meters down the run are -x.

import { writeFileSync, mkdirSync } from 'node:fs';
import * as W from '../src/sim/world.js';
import * as Pour from '../src/sim/pour.js';

const out = process.argv[2];
mkdirSync(out, { recursive: true });
for (let n = 0; n < W.PARTS; n++) W.prepare(n);

const LIP = Pour.LIP.s;
const from = Pour.profiles.jump.startS;
const STEP = 0.05;
const rows = [];
for (let s = from; s < LIP + 32; s += STEP) {
  const before = s < LIP; // the lip stands 20 cm over the deck behind it
  const w = Pour.jumpHalf(s);
  const [half, edge] = [w.half, w.edge];
  const at = (t) => W.height(-s, -t);
  rows.push([s, half, edge, at(half - 0.02), at(-half + 0.02), W.height(-s, -(edge + 0.03)), W.height(-s, edge + 0.03), before ? 1 : 0].map((v) => Math.round(v * 1e4) / 1e4));
}
// The face beside the lip: from the edge of the kicker to the edge of the deck.
const face = [];
for (let t = Pour.jumpHalf(LIP).half; t <= 5.0001 + 0.4; t += STEP) {
  face.push([t, W.height(-(LIP + 0.03), -t), W.height(-(LIP + 0.03), t), W.height(-(LIP - 0.03), -t), W.height(-(LIP - 0.03), t)].map((v) => Math.round(v * 1e4) / 1e4));
}
const g = { s0: from - 4, s1: LIP + 36, t0: -14, t1: 14, step: 0.1 };
const cols = Math.round((g.s1 - g.s0) / g.step) + 1;
const lines = Math.round((g.t1 - g.t0) / g.step) + 1;
const list = new Float32Array(cols * lines);
for (let j = 0, k = 0; j < lines; j++) for (let i = 0; i < cols; i++) list[k++] = Pour.run(g.s0 + i * g.step, g.t0 + j * g.step); // the run without the kicker
writeFileSync(`${out}/kicker_ground.f32`, Buffer.from(list.buffer));
writeFileSync(`${out}/kicker_shape.json`, JSON.stringify({ lip: LIP, lipY: Pour.LIP.y, from, step: STEP, rows, face, ground: { ...g, cols, lines } }));
console.log(`kicker from ${from.toFixed(1)} to its lip at ${LIP.toFixed(1)}, ${rows.length} rows, face ${face.length}`);
console.log('lip', rows.filter((r) => Math.abs(r[0] - LIP) < 0.06), 'deck', rows.filter((_, i) => i % 80 === 0).map((r) => r.map((v) => v.toFixed(2)).join(' ')));
