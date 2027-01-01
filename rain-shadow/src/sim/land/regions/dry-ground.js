// What Dry Hollis needs that other regions don't. The lake bed is flat and raw salt is slow (p.50), so nobody gets
// anywhere on it without two things: heaps of salt that are high enough to come down from, and roads that seventy years
// of loaders have pressed smooth. On those you keep what you came with.

import { SURFACES } from '../../numbers.js';
import { beside, curve, stretch } from '../frames.js';
import { gx, gz, mapX, mapZ } from '../map.js';
import { ground, shaping } from '../mountain.js';
import { add } from '../pieces.js';
import { ease } from '../shapes.js';

export const BED = 2060; // meters over the sea, the floor of the old lake
export const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const give = (v) => (typeof v === 'function' ? v : () => v);
const SHOULDER = 4; // meters from the level top of a heap to its full slope
const boxOf = (c, r) => ({ x0: Math.min(...c.x) - r, z0: Math.min(...c.z) - r, x1: Math.max(...c.x) + r, z1: Math.max(...c.z) + r });

/** The map point `s` meters along a curve and `t` to the right of it, and the way it runs there. */
export function spot(c, s, t = 0) {
  const u = Math.min(c.count - 1.001, Math.max(0, s / c.step));
  const i = Math.floor(u);
  const k = u - i;
  const fx = c.fx[i] + (c.fx[i + 1] - c.fx[i]) * k;
  const fz = c.fz[i] + (c.fz[i + 1] - c.fz[i]) * k;
  const l = Math.hypot(fx, fz);
  return {
    x: mapX(c.x[i] + (c.x[i + 1] - c.x[i]) * k - (fz / l) * t), z: mapZ(c.z[i] + (c.z[i + 1] - c.z[i]) * k + (fx / l) * t),
    faces: (Math.atan2(fx, -fz) * 180) / Math.PI,
  };
}

/**
 * A long heap with a level way on top, `half` meters to each side, and sides that fall `fall` meters for every meter.
 * Its height over the lake bed is the third number of each map point in `path`, or `high(s)`. `lean(s)` tips the way like
 * a bend in a race track: how much it rises for every meter to the right. It only fills, and it ends in a round slope.
 */
export function heap({ name, path, high = null, half = 4, fall = 0.75, toe = 1.2, step = 5, lean = null, made = 'salt' }) {
  const c = curve(path, step);
  const wide = give(half);
  const at = (o) => {
    if (high) return high(Math.min(c.length, Math.max(0, o.s)));
    const j = Math.min(c.count - 1, o.i + 1);
    const u = Math.min(1, Math.max(0, o.u));
    return c.rest[o.i][0] + (c.rest[j][0] - c.rest[o.i][0]) * u;
  };
  let reach = 0;
  for (let i = 0; i < c.count; i++) reach = Math.max(reach, wide(c.s[i]) * (lean ? 1.3 : 1) + at({ s: c.s[i], i, u: 0 }) / fall + toe + SHOULDER / 2);
  const o = {};
  function top(x, z, a, b) {
    beside(c, x, z, a, b, o);
    const past = Math.max(0, -o.s, o.s - c.length);
    const w = wide(Math.min(c.length, Math.max(0, o.s)));
    const t = Math.abs(o.t);
    const off = Math.hypot(Math.max(0, t - w), past);
    if (off > reach) return -Infinity; // the shoulder is round, so riding off the side is not falling off
    return BED - 2260 + at(o) + (lean ? lean(o.s) * Math.sign(o.t) * Math.min(t, w) : 0) - ease(off, SHOULDER) * fall;
  }
  const surface = SURFACES[made];
  const version = (a, b) => ({
    name,
    at: (x, z, y) => y + ease(top(x, z, a, b) + toe / 2 - y, toe),
    made: (x, z) => (top(x, z, a, b) > ground(x, z) + 0.05 ? surface : null),
  });
  return add({
    kind: 'heap', curve: c, ...boxOf(c, reach), ...version(0, c.count - 1),
    part(box) {
      const range = stretch(c, box, reach);
      return range && version(range[0], range[1]);
    },
  });
}

/** A pressed road: only what you ski on. `rolls(s, length)` adds meters along the way, and dies away toward both edges. */
export function road({ name, path, half = 6, made = 'salt', rolls = null, step = 6 }) {
  const c = curve(path, step);
  const surface = SURFACES[made];
  const o = {};
  const version = (a, b) => ({
    name, trees: true,
    at(x, z, y) {
      if (!rolls) return y;
      beside(c, x, z, a, b, o);
      const t = Math.abs(o.t);
      return t >= half || o.s < 0 || o.s > c.length ? y : y + rolls(o.s, c.length) * smooth((half - t) / 2);
    },
    made(x, z) {
      beside(c, x, z, a, b, o);
      return Math.abs(o.t) > half || o.s < 0 || o.s > c.length ? null : surface;
    },
  });
  return add({
    kind: 'road', curve: c, ...boxOf(c, half), ...version(0, c.count - 1),
    part(box) {
      const range = stretch(c, box, half);
      return range && version(range[0], range[1]);
    },
  });
}

/** Smooth humps for a road: [meters along, height, how long]. */
export const humps = (list) => (s) => {
  let y = 0;
  for (const [at, high, long = 14] of list) if (Math.abs(s - at) < long / 2) y += (high * (1 + Math.cos(((s - at) / long) * 2 * Math.PI))) / 2;
  return y;
};

/** The ground itself along a path: `high(s)` meters over the sea from side to side. For shape(k), nothing under 12 m. */
export function lay({ name, path, high, half, blend, ends = blend }) {
  const c = curve(path, 5);
  const reach = half + blend + 2;
  shaping.push({
    name, ...boxOf(c, reach + ends),
    over(box) {
      const part = stretch(c, box, reach + ends);
      if (!part) return null;
      const o = {};
      return (x, z, y) => {
        beside(c, x, z, part[0], part[1], o);
        const s = Math.min(c.length, Math.max(0, o.s));
        const w = (1 - smooth((Math.abs(o.t) - half) / blend)) * (1 - smooth(Math.abs(o.s - s) / ends));
        return w <= 0 ? y : y + (high(s) - 2260 - y) * w;
      };
    },
  });
  return c;
}

/** A ramp (shapes.js) whose pen starts level, `on` meters over whatever stands at (x, z) already. */
export const slab = (k, { x, z, on = 0, ...rest }) => k.ramp({ x, z, level: true, lift: k.sea(x, z) - 2260 - ground(gx(x), gz(z)) + on, ...rest });

/** Two bumps of salt to play with on the way: up, a flat top, and down again. */
export const table = (k, { name = 'a pile to jump', x, z, faces, half = 3, lip = 16, r = 9, top = 4, down = 22 }) =>
  slab(k, { name, x, z, faces, half, wall: 1.2, made: 'salt', calm: 0.05, draw: (pen) => pen.arc(lip, r).mark('lip').drop(0.12).line(top, -3).arc(-down, 5).lineToHeight(0.25).arc(0, 9) });

/** A lamp on a pole. */
export function lamp(k, x, z, tall = 9) {
  k.post({ name: 'a lamp', x, z, high: tall, trunk: 0.12 });
  k.box({ x, z, long: 0.9, wide: 0.5, high: 0.3, on: tall, tone: 'pink' });
}
