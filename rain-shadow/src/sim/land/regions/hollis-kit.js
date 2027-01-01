// Small helpers for building in town. Streets are long straight lines, so everything on one is given by how far down the
// street it is (s), how far to the right (t), and how high over the sea its top is.

import { ease } from '../shapes.js';
import { frame } from '../frames.js';
import { gx, gz, mapX, mapZ } from '../map.js';
import { ground, rough, shaping } from '../mountain.js';

const DEG = 180 / Math.PI;
const soft = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** How high the hill is at a map point with the big jobs done so far. Only for shape(). */
export const hill = (x, z) => rough(gx(x), gz(z)) + 2260;

/** A line on the map to measure along: `at(s, t)` gives the map point. */
export function axis(x, z, faces) {
  const f = frame(x, z, faces);
  return { x, z, faces, at: (s, t = 0) => ({ x: mapX(f.px(s, t)), z: mapZ(f.pz(s, t)) }) };
}

/** The ground of a street, drawn as [meters along, meters over the sea] from point to point. It starts on the hill. */
export function street(k, a, name, via, { half = 9, blend = 24, groomed = false } = {}) {
  return k.line({
    name, x: a.x, z: a.z, faces: a.faces, half, blend, fit: false, groomed,
    draw(p) {
      let s0 = 0;
      let y0 = hill(a.x, a.z);
      for (const [s, y] of via) {
        if (s === 0) {
          p.drop(y0 - y); // it may also start higher or lower than the hill, and the edge blends in
          y0 = y;
          continue;
        }
        p.lineTo(s, Math.atan((y - y0) / (s - s0)) * DEG);
        s0 = s;
        y0 = y;
      }
      return p;
    },
  });
}

/** A road along map points that say how high it is there: [map x, map z, meters over the sea]. */
export function road(k, name, path, o = {}) {
  const index = shaping.length;
  const r = k.run({
    name, path, calm: 0, half: 7, blend: 13, groomed: false, ...o,
    rolls(s) {
      const c = r.curve;
      const i = Math.round(s / c.step);
      return c.rest[i][0] - 2260 - rough(c.x[i], c.z[i], index);
    },
  });
  return r;
}

/**
 * A ramp on a street, standing at a height over the sea instead of on the ground. It starts at s, and the meter and a
 * half before that leads up onto it from whatever lies there, so nobody runs into its end. Heights in the drawing count
 * from `top`. `sunk` is how deep under the snow it begins, more where the ground is uneven.
 */
export function solid(k, a, s, t, top, { draw, sunk = 0.06, ...o }) {
  const p = a.at(s - 1.5, t);
  const low = Math.min(top, k.sea(p.x, p.z) - sunk);
  return k.ramp({
    x: p.x, z: p.z, faces: a.faces, lift: top - 2260 - ground(gx(p.x), gz(p.z)), level: true, ...o,
    draw: (pen) => draw(pen.drop(top - low).lineTo(1.5, Math.atan((top - low) / 1.5) * DEG)),
  });
}

/**
 * A long heap of snow along a street. `tops` are [meters along, meters over the sea] of its back, which is `half` meters
 * wide to each side and soft between them, or `straight`. `side` -1 leaves only its left half, 1 its right. Its sides bend over and fall `fall` meters for every meter, so you can ride off
 * it anywhere and, with some speed, up onto it again. `made` names the snow at (s, t).
 */
export function heap(k, a, t, tops, { name, half = 4.6, round = 3, fall = 0.62, made = 'powder', high = 7, straight = false, side: only = 0 }) {
  const s0 = tops[0][0];
  const s1 = tops.at(-1)[0];
  const wide = 2 * (half + round + high / fall);
  const p = a.at((s0 + s1) / 2, t);
  const back = (s) => {
    let i = 0;
    while (i < tops.length - 2 && s > tops[i + 1][0]) i++;
    const u = Math.min(1, Math.max(0, (s - tops[i][0]) / (tops[i + 1][0] - tops[i][0])));
    return tops[i][1] + (tops[i + 1][1] - tops[i][1]) * (straight ? u : u * u * (3 - 2 * u)) - 2260;
  };
  const surface = typeof made === 'string' ? () => made : made;
  return k.field({
    name, x: p.x, z: p.z, faces: a.faces, long: s1 - s0, wide,
    raise(u, side, y) {
      if (side * only < 0) return y;
      const off = Math.max(0, Math.abs(side) - half);
      const down = off < round ? (off * off * fall) / (2 * round) : fall * (off - round / 2);
      // Out on the sides it also begins and ends softly, so you don't ride into its cut ends.
      const end = soft((u + (s1 - s0) / 2) / 3.5) * soft(((s1 - s0) / 2 - u) / 3.5);
      return y + ease(back(u + (s0 + s1) / 2) - down - y + 0.2, 0.4) * (1 - soft((off - 0.6) / 1.8) * (1 - end));
    },
    made: (u, side) => (Math.abs(side) < half + round + 2 && side * only >= 0 ? surface(u + (s0 + s1) / 2, side) : null),
  });
}

/** A roof or a wall on a street. `top` is its height over the sea in the middle. */
export function block(k, a, s, t, o) {
  const p = a.at(s, t);
  return k.block({ x: p.x, z: p.z, faces: a.faces, ...o });
}

/** A rail along a street, as [s, t, height]. Heights are over the ground, or over the sea with `sea`. */
export function rail(k, a, name, kind, points, o = {}) {
  return k.rail({ name, kind, ...o, points: points.map(([s, t, h]) => [a.at(s, t).x, a.at(s, t).z, h]) });
}

/** A little wedge of snow in front of a rail, with soft sides. Its lip is at s, `up` over whatever lies there, and throws you `steep`. */
export function kicker(k, a, s, t, { up = 0.35, steep = 16, half = 0.9, name = 'kicker', made = 'groomed' } = {}) {
  const r = up / (1 - Math.cos(steep / DEG));
  const long = 2 * r * Math.sin(steep / 2 / DEG) * Math.cos(steep / 2 / DEG);
  const p = a.at(s - long, t);
  const q = a.at(s - 0.05, t);
  const low = k.sea(p.x, p.z);
  const lean = Math.atan((k.sea(q.x, q.z) - low) / (long - 0.05)) * DEG;
  return k.ramp({
    name, x: p.x, z: p.z, faces: a.faces, half, wall: (d) => 0.25 + 1.7 * up * Math.min(1, d / long) ** 2, made, calm: 0.05,
    lift: low - 2260 - ground(gx(p.x), gz(p.z)),
    draw: (pen) => pen.line(0.01, lean).arc(lean + steep, r),
  });
}

/** Steps for a pen that stands on the top one. 17 cm high and 30 cm deep, unless you say otherwise. */
export function steps(pen, count, high = 0.17, deep = 0.3) {
  for (let i = 0; i < count; i++) pen.drop(high).line(deep, 0);
  return pen;
}

/** A street lamp. Orange light, grey post (p.34). */
export function lamp(k, a, s, t) {
  const p = a.at(s, t);
  k.post({ name: 'lamp', x: p.x, z: p.z, high: 6.5, trunk: 0.09 });
  k.box({ x: p.x, z: p.z, faces: a.faces, long: 0.5, wide: 0.5, high: 0.35, on: 6.4, tone: 'orange' });
}

/** The board with a number and a name, where the run-in starts. */
export function sign(k, a, s, t, text, number = 0) {
  const p = a.at(s, t);
  k.sign({ x: p.x, z: p.z, faces: (a.faces + 180) % 360, text, number });
}

/** Where the map drops you, on a street. */
export function start(k, key, a, s, t, o) {
  const p = a.at(s, t);
  return k.start(key, { x: p.x, z: p.z, faces: a.faces, ...o });
}
