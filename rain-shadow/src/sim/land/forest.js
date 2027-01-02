// The trees of the whole mountain. Where one stands comes out of a number for its square, so nobody has to keep a list:
// a square of 64 m is planted the first time somebody comes near it, and always the same way.

import { FOREST, mapX, mapZ } from './map.js';
import { noise } from './noise.js';

const SIZE = 64; // meters along a square
const APART = 5; // one tree at most in every field this wide
const LONG = Math.floor(SIZE / APART);
const squares = new Map();
export const clearings = []; // { x0, z0, x1, z1, inside(x, z) => true where no tree may stand }
export const single = []; // trees somebody planted by hand: { x, z, height, trunk }
export const thickets = []; // { x0, z0, x1, z1, inside(x, z), apart, also }: trees closer together than anywhere else

function chance(i, j, k) {
  let t = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177);
  t = Math.imul(t ^ (t >>> 15), 2246822519);
  t = Math.imul(t ^ (t >>> 13), 3266489917);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

/** How thick the forest is on the map here, 0 to 1. */
export function forest(x, z) {
  const u = mapX(x) / 50 - 0.5;
  const v = mapZ(z) / 50 - 0.5;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const at = (a, b) => (b < 0 || a < 0 || b >= FOREST.length || a >= FOREST[0].length ? 0 : FOREST[b].charCodeAt(a) - 48);
  const a = u - i;
  const b = v - j;
  return ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) / 9;
}

/**
 * Trees stand in groups, and between the groups lanes run down the hill, eight to fifteen meters wide, that wander, meet
 * and part again. So you can ski anywhere in the forest, and always see where it goes on. 1 in a lane, 0 among trees.
 */
export function lane(x, z) {
  const X = mapX(x);
  const Z = mapZ(z) + 22 * noise(X / 130, mapZ(z) / 150, 11);
  return Math.min(1, Math.max(0, (noise(X / 130, Z / 17, 9) + 0.25 * noise(X / 30, Z / 30, 10) + 0.0) * 7 + 0.5));
}

const inBox = (b, x, z) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;

/** Has somebody asked for no trees here? */
export const cleared = (x, z) => clearings.some((c) => inBox(c, x, z) && c.inside(x, z));

/**
 * The trees of one square as plain numbers, five each: x, y, z, height, trunk. `world` tells heights, and where groomed
 * snow or a building keeps trees away.
 */
export function plant(i, j, world) {
  const k = i * 4096 + j;
  const known = squares.get(k);
  if (known) return known;
  const list = [];
  const x0 = i * SIZE;
  const z0 = j * SIZE;
  // One of them for a square, and those that want to be there `also`.
  const here = thickets.filter((t) => t.x0 < x0 + SIZE && t.x1 > x0 && t.z0 < z0 + SIZE && t.z1 > z0);
  const thick = here.filter((t, n) => n === 0 || t.also);
  const stand = (x, z, n, m) => {
    const tall = 6 + 9 * chance(n, m, 4) + 3 * chance(n, m, 5);
    list.push(x, world.height(x, z), z, tall, 0.13 + tall * 0.018);
  };
  const free = (x, z) => !cleared(x, z) && world.free(x, z);
  for (let a = 0; a < LONG; a++) {
    for (let b = 0; b < LONG; b++) {
      const n = i * LONG + a;
      const m = j * LONG + b;
      const x = x0 + (a + 0.15 + 0.7 * chance(n, m, 1)) * (SIZE / LONG);
      const z = z0 + (b + 0.15 + 0.7 * chance(n, m, 2)) * (SIZE / LONG);
      if (thick.some((t) => inBox(t, x, z) && t.inside(x, z))) continue;
      const wood = forest(x, z);
      if (wood < 0.12 || chance(n, m, 3) > 0.05 + wood * 0.9 || lane(x, z) > 0.35 + 0.4 * chance(n, m, 8)) continue;
      if (free(x, z)) stand(x, z, n, m);
    }
  }
  for (let q = 0; q < thick.length; q++) {
    const own = thick[q];
    const step = own.apart;
    for (let n = Math.ceil(x0 / step); n * step < x0 + SIZE; n++) {
      for (let m = Math.ceil(z0 / step); m * step < z0 + SIZE; m++) {
        const x = (n + 0.28 * (chance(n, m, 6) * 2 - 1)) * step;
        const z = (m + 0.28 * (chance(n, m, 7) * 2 - 1)) * step;
        if (x < x0 || x >= x0 + SIZE || z < z0 || z >= z0 + SIZE || !inBox(own, x, z) || !own.inside(x, z)) continue;
        if (q > 0 && thick.some((t, a) => a < q && inBox(t, x, z) && t.inside(x, z))) continue; // the other one has planted here
        if (free(x, z)) stand(x, z, n, m);
      }
    }
  }
  for (const t of single) {
    if (t.x >= x0 && t.x < x0 + SIZE && t.z >= z0 && t.z < z0 + SIZE) list.push(t.x, world.height(t.x, t.z), t.z, t.height, t.trunk);
  }
  const trees = Float32Array.from(list);
  squares.set(k, trees);
  return trees;
}

export const PATCH = SIZE;
