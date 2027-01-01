// Small natural kickers all over the snow: a log under it, a stump, a lip the wind has left. Every square of 30 m has at
// most one, always facing down the hill, low enough for anybody and good enough to pop off. They are what makes the way
// from one place to the next worth skiing. Nobody put them there, so they keep away from groomed runs, from everything
// that was built and from places where you arrive.
//
// Which square has one, and what it looks like, comes out of numbers for the square, worked out when somebody gets near.

import { gx, gz, mapX, mapZ } from './map.js';
import { ground, groomed, rock, snowLine } from './mountain.js';
import { noise } from './noise.js';
import { near } from './pieces.js';

const SIZE = 30;
const X0 = gx(0);
const Z0 = gz(0);
const COLS = 140; // up to the sand
const ROWS = 134;
const WIDE = 9; // numbers for each: x, z, the way it faces (2), run up, run out, half width, height, how round it is

/** Nothing that was built may stand in these places around one, meters down the hill and to the right: it throws you that far. */
const ROOM = [[0, 0], [-9, 0], [12, 0], [0, 7], [0, -7], [14, 5], [14, -5], [26, 0], [26, 6], [26, -6], [40, 0], [40, 7], [40, -7]];

const known = new Uint8Array(COLS * ROWS); // 0 not looked at yet, 1 nothing there, 2 a kicker
const data = new Float32Array(COLS * ROWS * WIDE);
const _s = { dx: 0, dz: 0 };
let keepOff = null; // (x, z) => true where nobody wants one. Until there is an answer there are none

/** From now on they exist. `off` tells where they must not. */
export function letThemBe(off) {
  keepOff = off;
  known.fill(0);
}

function chance(i, j, k) {
  let t = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177);
  t = Math.imul(t ^ (t >>> 15), 2246822519);
  t = Math.imul(t ^ (t >>> 13), 3266489917);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

function find(i, j, k) {
  known[k] = 1;
  // They come in groups, with calm snow in between.
  if (chance(i, j, 1) > 0.66 + 0.5 * noise(i / 4.5, j / 4.5, 12)) return;
  const big = chance(i, j, 4);
  const round = chance(i, j, 7) < 0.4 ? 1 : 0; // a roll you float over, or a lip that kicks
  const up = round ? 4.5 + 3.5 * big : 4 + 5 * big;
  const out = round ? up * 0.9 : 2.2 + 1.8 * chance(i, j, 5);
  const half = round ? 4 + 2.5 * chance(i, j, 6) : 1.8 + 3 * chance(i, j, 6) * chance(i, j, 8);
  const room = SIZE / 2 - Math.max(up, half * 1.6) - 0.1; // all of it stays inside its square
  const x = X0 + (i + 0.5) * SIZE + room * (2 * chance(i, j, 2) - 1);
  const z = Z0 + (j + 0.5) * SIZE + room * (2 * chance(i, j, 3) - 1);
  const X = mapX(x);
  const Z = mapZ(z);
  if (X < 330 || X > snowLine(Z) - 30 || Math.hypot((X - 640) / 340, (Z - 2080) / 430) < 1) return;
  ground(x, z, _s);
  const slope = Math.hypot(_s.dx, _s.dz);
  if (slope < 0.1 || slope > 0.72) return;
  // Roughly down the hill, as the wind and the log wanted it.
  const turn = (chance(i, j, 9) - 0.5) * 0.9;
  const fx = (-_s.dx * Math.cos(turn) + _s.dz * Math.sin(turn)) / slope;
  const fz = (-_s.dz * Math.cos(turn) - _s.dx * Math.sin(turn)) / slope;
  for (const [s, t] of ROOM) {
    const px = x + fx * s - fz * t;
    const pz = z + fz * s + fx * t;
    if (groomed(px, pz) > -4 || (X > 3000 && rock(mapX(px), mapZ(pz)) > 0.05) || keepOff(px, pz)) return;
    const list = near(px, pz);
    if (list) for (const p of list) if (px > p.x0 - 6 && px < p.x1 + 6 && pz > p.z0 - 6 && pz < p.z1 + 6) return;
  }
  const o = k * WIDE;
  data[o] = x;
  data[o + 1] = z;
  data[o + 2] = fx;
  data[o + 3] = fz;
  data[o + 4] = up; // meters up to the edge
  data[o + 5] = out; // and down behind it
  data[o + 6] = half;
  data[o + 7] = round ? 0.6 + 0.8 * big : 0.45 + 1.15 * big;
  data[o + 8] = round;
  known[k] = 2;
}

/** The number of the square here if there is a kicker in it, or -1. */
export function hitAt(x, z) {
  if (!keepOff) return -1;
  const i = Math.floor((x - X0) / SIZE);
  const j = Math.floor((z - Z0) / SIZE);
  if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return -1;
  const k = j * COLS + i;
  if (known[k] === 0) find(i, j, k);
  return known[k] === 2 ? k : -1;
}

/** How much higher the snow is here because of the kicker `k`. */
export function raise(k, x, z) {
  const o = k * WIDE;
  const dx = x - data[o];
  const dz = z - data[o + 1];
  const s = dx * data[o + 2] + dz * data[o + 3];
  const up = data[o + 4];
  const out = data[o + 5];
  if (s <= -up || s >= out) return 0;
  const t = Math.abs(dz * data[o + 2] - dx * data[o + 3]) / data[o + 6];
  if (t >= 1.6) return 0;
  const across = t < 0.35 ? 1 : 1 - smooth((t - 0.35) / 1.25);
  const u = s < 0 ? (s + up) / up : 1 - s / out;
  return data[o + 7] * across * (s < 0 && data[o + 8] === 0 ? u * u * (0.7 + 0.3 * u) : smooth(u));
}
const smooth = (v) => v * v * (3 - 2 * v);

/** Is this on a kicker, or where you come down from it? Trees keep away from both. */
export function inTheWay(x, z) {
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const k = hitAt(x + i * SIZE, z + j * SIZE);
      if (k < 0) continue;
      const o = k * WIDE;
      const dx = x - data[o];
      const dz = z - data[o + 1];
      const s = dx * data[o + 2] + dz * data[o + 3];
      const t = Math.abs(dz * data[o + 2] - dx * data[o + 3]);
      if (s > -data[o + 4] - 5 && s < 17 && t < data[o + 6] + 1.2) return true;
    }
  }
  return false;
}
