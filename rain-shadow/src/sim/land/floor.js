// What lies between the trunks and is hard enough to hit: boulders, slabs of rock, stumps and logs. They belong to the
// trees: each stands beside a trunk, and which tree has one comes out of a number for its place. So the picture
// (view/real/treefloor.js) and the skiing ask the same list, and nobody has to draw anything to know it.
//
// A square is worked out the first time somebody comes near it, like the trees themselves (forest.js).

/** The same numbers as in art/rocks.py. */
export const STUMP = 2;
export const LOG = 3;
export const ROCK = 4;
export const SLAB = 5;
const NAMES = { [STUMP]: 'a stump', [LOG]: 'a log', [ROCK]: 'a boulder', [SLAB]: 'a boulder' };
/** For a size of 1: how far each of them reaches, how high it stands over the snow, and how long it is to both sides of its middle. */
const SHAPES = { [STUMP]: [0.3, 0.4, 0], [LOG]: [0.26, 0.52, 2], [ROCK]: [0.58, 0.5, 0], [SLAB]: [0.66, 0.4, 0] };
const GROUP = 4.2; // meters from a thing to the next trunk but its own
const SHOWS = 0.25; // meters. What is lower than that, skis go over

/** Numbers for each: x, y, z, size, turn, what, slope along x and z, how high, how far it reaches, half its length along x and z. */
export const EACH = 12;
const squares = new Map();

/** A number from 0 to 1 for a place, the same as in view/woods.js and in Blender (`dice` in art/spruce.py). */
function dice(x, z, k) {
  let t = (Math.imul(Math.floor(x * 2) & 0xffff, 374761393) + Math.imul(Math.floor(z * 2) & 0xffff, 668265263) + Math.imul(k, 1274126177)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), 2246822519);
  t = Math.imul(t ^ (t >>> 13), 3266489917);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

/** What lies in square (i, j). `trees` are the trees of it (five numbers each), and `world` tells what is free: see world.js. */
export function lying(i, j, trees, world) {
  const key = i * 4096 + j;
  const known = squares.get(key);
  if (known) return known;
  const list = [];
  for (let k = 0; k < trees.length; k += 5) {
    const x = trees[k];
    const z = trees[k + 2];
    const d = dice(x, z, 32);
    if (d >= 0.19) continue;
    const at = (n) => dice(x, z, 20 + n);
    const what = d < 0.05 ? STUMP : d < 0.11 ? ROCK : d < 0.16 ? SLAB : LOG;
    const size = what === STUMP ? 0.75 + 0.45 * at(13) : what === LOG ? 0.85 + 0.3 * at(13) : 0.6 + 0.55 * at(13);
    const far = what === STUMP ? 1.3 + 0.9 * at(14) : what === LOG ? 1.2 + 0.5 * at(14) : 1.1 + 0.5 * at(14);
    const way = at(15) * 6.283;
    const turn = what === LOG ? way + 1.57 + 0.5 * at(16) : at(16) * 6.283;
    const [reach, high, half] = SHAPES[what].map((v) => v * size);
    const X = x + Math.cos(way) * far;
    const Z = z + Math.sin(way) * far;
    // The model turns the other way round than the map does.
    const hx = Math.cos(turn) * half;
    const hz = -Math.sin(turn) * half;
    const keep = what === LOG ? 0.6 : 1; // meters to other trunks
    let free = true;
    let close = 0;
    for (let n = 0; n < trees.length && free; n += 5) {
      const off = Math.max(Math.abs(trees[n] - X), Math.abs(trees[n + 2] - Z));
      if (n !== k) free = off >= keep;
      if (n !== k && off < GROUP) close++;
    }
    if (close === 0) continue; // it lies in a group of trees and never beside a single one, or it would make the lanes narrower
    const g = free && world.free(X, Z) && (half === 0 || (world.free(X + hx, Z + hz) && world.free(X - hx, Z - hz))) ? world.look(X, Z) : null;
    if (g) list.push(X, g.y, Z, size, turn, what, -g.nx / g.ny, -g.nz / g.ny, high, reach, hx, hz);
  }
  const flat = Float32Array.from(list);
  squares.set(key, flat);
  return flat;
}

/** The first of them in this list within `reach` of a point, into `out`, or null. `out` is the nearest spot of it. */
export function lyingAt(list, x, z, reach, out) {
  for (let o = 0; o < list.length; o += EACH) {
    let dx = x - list[o];
    if (dx > 4 || dx < -4 || list[o + 8] < SHOWS) continue;
    let dz = z - list[o + 2];
    if (dz > 4 || dz < -4) continue;
    const hx = list[o + 10];
    const hz = list[o + 11];
    const u = hx === 0 && hz === 0 ? 0 : Math.max(-1, Math.min(1, (dx * hx + dz * hz) / (hx * hx + hz * hz)));
    dx -= hx * u;
    dz -= hz * u;
    const r = list[o + 9] + reach;
    if (dx * dx + dz * dz >= r * r) continue;
    out.x = x - dx;
    out.y = list[o + 1] + list[o + 6] * hx * u + list[o + 7] * hz * u;
    out.z = z - dz;
    out.height = list[o + 8];
    out.trunk = list[o + 9];
    out.name = NAMES[list[o + 5]];
    return out;
  }
  return null;
}
