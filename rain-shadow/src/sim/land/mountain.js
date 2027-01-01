// The ground before anybody built anything on it: the mountain from the map, some relief, the rocks of the Sock
// Drawer, and the big jobs of groomers and shovels (`shaping` below, filled by regions/*.js).
//
// It is worked out square by square, the first time somebody goes there, and then kept. Skis read it through a smooth
// curve, so it has no creases. Everything with an edge, every ramp, wall and roof, stands on top of it (kit.js).

import { EAST, gx, gz, mapX, mapZ, NET, RIDGE, RIVER, ROCKS, SNOW_LINE, WEST } from './map.js';
import { noise } from './noise.js';

const CELL = 5; // meters between the points that are kept
const TILE = 32; // points along a square
const PAD = 3; // the curve looks this many points further
const SIDE = TILE + PAD;
const X0 = gx(-480);
const Z0 = gz(-480);
const COLS = 44;
const ROWS = 31;
export const SQUARES = COLS * ROWS;

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// --------------------------------------------------------------------------------- as nature left it

/** One of the two nets, as a smooth surface. */
function net(table, X, Z) {
  const u = Math.min(NET.cols - 3.001, Math.max(1, (X - NET.x0) / NET.cell));
  const v = Math.min(NET.rows - 3.001, Math.max(1, (Z - NET.z0) / NET.cell));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = u - i;
  const b = v - j;
  const a0 = ((1 - a) * (1 - a) * (1 - a)) / 6;
  const a1 = (3 * a * a * a - 6 * a * a + 4) / 6;
  const a3 = (a * a * a) / 6;
  const a2 = 1 - a0 - a1 - a3;
  const b0 = ((1 - b) * (1 - b) * (1 - b)) / 6;
  const b1 = (3 * b * b * b - 6 * b * b + 4) / 6;
  const b3 = (b * b * b) / 6;
  const row = (r) => r[i - 1] * a0 + r[i] * a1 + r[i + 1] * a2 + r[i + 2] * a3;
  return row(table[j - 1]) * b0 + row(table[j]) * b1 + row(table[j + 1]) * (1 - b0 - b1 - b3) + row(table[j + 2]) * b3;
}

const along = (list, step, at) => {
  const u = Math.min(list.length - 1.001, Math.max(0, at / step));
  const i = Math.floor(u);
  return list[i] + (list[i + 1] - list[i]) * (u - i);
};

/** Map x of the line where snow becomes sand. It wanders a little. */
export const snowLine = (Z) => along(SNOW_LINE, 100, Z) + 9 * Math.sin(Z / 31) + 5 * Math.sin(Z / 11.3);

/** Map x of the crest of the ridge. */
export const ridgeLine = (Z) => along(RIDGE, 200, Z);

/** 1 on the rocks between the chutes, 0 off them. */
export function rock(X, Z) {
  let most = 0;
  for (let i = 0; i < ROCKS.length; i++) {
    const [from, to, middle, wide] = ROCKS[i];
    if (X < from - 20 || X > to + 20 || Math.abs(Z - middle) > wide) continue;
    const u = (X - from) / (to - from);
    const off = Math.abs(Z - middle - 7 * Math.sin(X / 47 + i * 2.1)) / (wide * (0.42 + 0.1 * noise(X / 38, Z / 38, i)));
    const k = smooth((1.25 - off) / 0.5) * smooth(u / 0.12) * smooth((1 - u) / 0.14);
    if (k > most) most = k;
  }
  return most;
}

/** How rough the ground is: wild up high and in the forest, calm in town and on the sand, flat on the salt. */
function wild(X, Z) {
  const line = snowLine(Z);
  if (X > line) return 0.5 * smooth((4650 - X) / 500);
  const town = 1 - 0.75 * smooth((1 - Math.hypot((X - 640) / 330, (Z - 2080) / 420)) / 0.3);
  return town * smooth((X - 260) / 250);
}

/**
 * Rocks and stumps under the snow: low round bumps, one or two in every fifty meters, just steep enough to pop off. They
 * are what makes the way between two places worth skiing.
 */
function bumps(X, Z) {
  let y = 0;
  const i0 = Math.floor(X / BUMP - 0.5);
  const j0 = Math.floor(Z / BUMP - 0.5);
  for (let i = i0; i < i0 + 2; i++) {
    for (let j = j0; j < j0 + 2; j++) {
      const a = spread(i, j, 1);
      if (a > 0.62) continue;
      const wide = 8 + 6 * spread(i, j, 2);
      const x = (X - (i + 0.5 + 0.5 * (spread(i, j, 3) - 0.5)) * BUMP) / (wide * 1.15);
      const z = (Z - (j + 0.5 + 0.5 * (spread(i, j, 4) - 0.5)) * BUMP) / (wide * 1.5);
      const d = x * x + z * z;
      if (d < 1) y += (0.8 + 1.5 * a) * (1 - d) * (1 - d);
    }
  }
  return y;
}
const BUMP = 44;
function spread(i, j, k) {
  let t = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177);
  t = Math.imul(t ^ (t >>> 15), 2246822519);
  return ((t ^ (t >>> 13)) >>> 0) / 4294967296;
}

const LAKE = -200; // 2,060 m
const SUMMIT = { X: 3220, Z: 1900, high: 33, wide: 85 }; // The Bell has its own knob

/** Map x of the middle of the Coldwater. It is 26 m wide. */
export const riverLine = (Z) => along(RIVER, 200, Z);
export const BANK = 13;
const PLAIN = 290; // map x of the lowest line in the valley. From there to the water it is as good as flat

/** The mountain in meters over Button Shack, at map x and z. */
export function natural(X, Z) {
  let y = hills(X, Z);
  if (X < PLAIN) y = valley(X, Z, y);
  return Z > GORGE.z - 50 ? y - GORGE.deep * smooth((GORGE.half + 5 - Math.abs(Z - gorgeLine(X))) / 10) : y;
}

/** The end of the map in the south (p.29): "a gorge 40 m across. You can jump. You can't land it." */
export const GORGE = { z: 4095, half: 20, deep: 60 };
export const gorgeLine = (X) => GORGE.z + 9 * Math.sin(X / 83) + 4 * Math.sin(X / 31);

/** The Coldwater has made its own bed: level from bank to bank, a meter under the plain, and the far side is cut into the hill. */
function valley(X, Z, y) {
  const level = hills(PLAIN, Z) - 1.7;
  const off = X - riverLine(Z);
  if (off < 0) return level + Math.max(0, y - level) * smooth((-off - BANK) / 28);
  const plain = level + 1.1 * smooth((off - BANK) / 6) + 0.6 * smooth((X - 180) / (PLAIN - 180));
  return plain + (y - plain) * smooth((X - PLAIN + 40) / 40);
}

function hills(X, Z) {
  const west = net(WEST, X, Z);
  const east = net(EAST, X, Z);
  const apart = Math.abs(west - east);
  let y = Math.min(west, east) - (apart < 3 ? ((3 - apart) * (3 - apart)) / 12 : 0); // rounded just enough to stand on
  const d = ((X - SUMMIT.X) ** 2 + (Z - SUMMIT.Z) ** 2) / (SUMMIT.wide * SUMMIT.wide);
  if (d < 12) y += SUMMIT.high * Math.exp(-d * 0.5);
  const k = wild(X, Z);
  if (k > 0) y += k * (3.1 * noise(X / 74, Z / 74, 1) + 1.1 * noise(X / 29, Z / 29, 2) + 0.3 * noise(X / 12.5, Z / 12.5, 3));
  if (k > 0.5 && X < snowLine(Z) - 40) y += (k * 2 - 1) * bumps(X, Z);
  if (X > 3000 && X < 3760) {
    const r = rock(X, Z);
    if (r > 0) y += r * (13 + 4 * noise(X / 17, Z / 17, 5));
  }
  // The bed of the old lake is as flat as water made it.
  return X > 4560 ? y + (LAKE - y) * smooth((X - 4560) / 170) : y;
}

// -------------------------------------------------------------------------------------- big jobs

/**
 * What groomers and shovels did to it, in order. Each has a box in the game's own coordinates, { x0, z0, x1, z1 }, and
 * `over(box)`, which gives the function for that part of it: (x, z, y, out) => y, or null. It may raise `out.groomed`,
 * the meters from here to the edge of the corduroy, positive inside.
 */
export const shaping = [];

/** The ground at a point with only the first `upTo` jobs done. For the jobs themselves, and slow. */
export function rough(x, z, upTo = shaping.length) {
  let y = natural(mapX(x), mapZ(z));
  for (let i = 0; i < upTo; i++) {
    const job = shaping[i];
    if (x < job.x0 || x > job.x1 || z < job.z0 || z > job.z1) continue;
    y = job.over(job)?.(x, z, y, NOBODY) ?? y;
  }
  return y;
}
const NOBODY = { groomed: 0 };

// ----------------------------------------------------------------------------------- square by square

const squares = new Array(SQUARES).fill(null);
const box = { x0: 0, z0: 0, x1: 0, z1: 0 };
const edge = { groomed: 0 };

function work(i, j) {
  const y = new Float32Array(SIDE * SIDE);
  const groomed = new Float32Array(SIDE * SIDE);
  box.x0 = X0 + (i * TILE - 1) * CELL;
  box.z0 = Z0 + (j * TILE - 1) * CELL;
  box.x1 = box.x0 + (SIDE - 1) * CELL;
  box.z1 = box.z0 + (SIDE - 1) * CELL;
  const jobs = [];
  for (const job of shaping) {
    if (job.x1 < box.x0 || job.x0 > box.x1 || job.z1 < box.z0 || job.z0 > box.z1) continue;
    const here = job.over(box);
    if (here) jobs.push(here);
  }
  for (let b = 0, k = 0; b < SIDE; b++) {
    const z = box.z0 + b * CELL;
    for (let a = 0; a < SIDE; a++, k++) {
      const x = box.x0 + a * CELL;
      edge.groomed = -60;
      let h = natural(mapX(x), mapZ(z));
      for (let n = 0; n < jobs.length; n++) h = jobs[n](x, z, h, edge);
      y[k] = h;
      groomed[k] = edge.groomed;
    }
  }
  return (squares[j * COLS + i] = { y, groomed });
}

/** Work out one square ahead of time, so nobody has to wait for it later. */
export function prepare(n) {
  if (!squares[n]) work(n % COLS, Math.floor(n / COLS));
}

/** Forget everything worked out so far. Only for whoever adds to `shaping` late. */
export const startOver = () => squares.fill(null);

/** Height of the ground, and with `out` also how steeply it rises to the east (dx) and to the south (dz). */
export function ground(x, z, out) {
  let u = (x - X0) / CELL;
  let v = (z - Z0) / CELL;
  u = u < 0 ? 0 : u > COLS * TILE - 0.001 ? COLS * TILE - 0.001 : u;
  v = v < 0 ? 0 : v > ROWS * TILE - 0.001 ? ROWS * TILE - 0.001 : v;
  const iu = Math.floor(u);
  const iv = Math.floor(v);
  const i = (iu / TILE) | 0;
  const j = (iv / TILE) | 0;
  const t = (squares[j * COLS + i] || work(i, j)).y;
  const a = u - iu;
  const b = v - iv;
  const at = (iv - j * TILE) * SIDE + iu - i * TILE;
  const a3 = (a * a * a) / 6;
  const a0 = ((1 - a) * (1 - a) * (1 - a)) / 6;
  const a1 = (3 * a * a * a - 6 * a * a + 4) / 6;
  const a2 = 1 - a0 - a1 - a3;
  const b3 = (b * b * b) / 6;
  const b0 = ((1 - b) * (1 - b) * (1 - b)) / 6;
  const b1 = (3 * b * b * b - 6 * b * b + 4) / 6;
  const b2 = 1 - b0 - b1 - b3;
  const k1 = at + SIDE;
  const k2 = k1 + SIDE;
  const k3 = k2 + SIDE;
  const r0 = t[at] * a0 + t[at + 1] * a1 + t[at + 2] * a2 + t[at + 3] * a3;
  const r1 = t[k1] * a0 + t[k1 + 1] * a1 + t[k1 + 2] * a2 + t[k1 + 3] * a3;
  const r2 = t[k2] * a0 + t[k2 + 1] * a1 + t[k2 + 2] * a2 + t[k2 + 3] * a3;
  const r3 = t[k3] * a0 + t[k3 + 1] * a1 + t[k3 + 2] * a2 + t[k3 + 3] * a3;
  if (out) {
    const e0 = -0.5 * (1 - a) * (1 - a);
    const e1 = 1.5 * a * a - 2 * a;
    const e3 = 0.5 * a * a;
    const e2 = -e0 - e1 - e3;
    out.dx =
      ((t[at] * e0 + t[at + 1] * e1 + t[at + 2] * e2 + t[at + 3] * e3) * b0 +
        (t[k1] * e0 + t[k1 + 1] * e1 + t[k1 + 2] * e2 + t[k1 + 3] * e3) * b1 +
        (t[k2] * e0 + t[k2 + 1] * e1 + t[k2 + 2] * e2 + t[k2 + 3] * e3) * b2 +
        (t[k3] * e0 + t[k3 + 1] * e1 + t[k3 + 2] * e2 + t[k3 + 3] * e3) * b3) / CELL;
    const f0 = -0.5 * (1 - b) * (1 - b);
    const f1 = 1.5 * b * b - 2 * b;
    const f3 = 0.5 * b * b;
    out.dz = (r0 * f0 + r1 * f1 + r2 * (-f0 - f1 - f3) + r3 * f3) / CELL;
  }
  return r0 * b0 + r1 * b1 + r2 * b2 + r3 * b3;
}

/** Meters from here to the edge of the groomed snow. Positive on it. */
export function groomed(x, z) {
  const u = Math.min(COLS * TILE - 0.001, Math.max(0, (x - X0) / CELL));
  const v = Math.min(ROWS * TILE - 0.001, Math.max(0, (z - Z0) / CELL));
  const iu = Math.floor(u);
  const iv = Math.floor(v);
  const i = (iu / TILE) | 0;
  const j = (iv / TILE) | 0;
  const g = (squares[j * COLS + i] || work(i, j)).groomed;
  const at = (iv - j * TILE + 1) * SIDE + iu - i * TILE + 1;
  const a = u - iu;
  const b = v - iv;
  return (g[at] * (1 - a) + g[at + 1] * a) * (1 - b) + (g[at + SIDE] * (1 - a) + g[at + SIDE + 1] * a) * b;
}
