// Two things everybody on The Front needs: a run whose side view is drawn with a pen, and a side hit.

import { drawProfile } from '../../profile.js';
import { curve, way } from '../frames.js';
import { mapX, mapZ } from '../map.js';
import { rough, shaping } from '../mountain.js';

/**
 * Like `k.run`, but how it falls is drawn with a pen (profile.js) and not taken from the hill. It starts at the height of
 * the hill. With `fit` the drawing leans a little so that it also ends there. Without `draw` it falls evenly.
 * `rolls` may add to it, as in `k.run`.
 */
export function drawn(k, { draw = null, fit = true, path, rolls = () => 0, ...rest }) {
  const c = curve(path, 5); // the same one k.run makes, so the numbers below belong to its points
  const index = shaping.length;
  const pen = drawProfile(0, 0, 0);
  const profile = (draw ? draw(pen, c.length) : pen.line(c.length, 0)).done();
  const o = { y: 0, slope: 0 };
  let y0 = null;
  let lean = 0;
  const own = (i) => rough(c.x[i], c.z[i], index);
  return Object.assign(k.run({
    ...rest, path, calm: 0,
    rolls(s) {
      if (y0 === null) {
        y0 = own(0);
        if (fit) lean = (own(c.count - 1) - y0 - profile.at(c.length, o).y) / c.length;
      }
      return y0 + profile.at(s, o).y + lean * s + rolls(s, c.length) - own(Math.round(s / c.step));
    },
  }), { marks: profile.marks });
}

/** The map point `s` meters along a run and `t` to the right of its middle, and the compass way the run goes there. */
export function on(run, s, t = 0) {
  const p = run.point(s, t);
  return { x: mapX(p.x), z: mapZ(p.z), faces: way(0, 0, p.fx, p.fz) };
}

/**
 * A wedge of snow beside a run, `s` meters along it. `t` is how far right of the middle it stands, `up` how many degrees
 * its lip looks above the slope, `r` how round it is, `turn` how far it looks in toward the middle, so you land back on
 * the run.
 */
export function hit(k, run, s, t, { name = 'side hit', up = 11, r = 44, half = 2.6, turn = 7, wall = 1.6 } = {}) {
  const p = on(run, s, t);
  const faces = p.faces - Math.sign(t) * turn;
  const piece = k.ramp({ name, x: p.x, z: p.z, faces, half, wall, draw: (pen, a) => pen.arc(a + up, r).mark('lip') });
  const end = piece.long - 0.15;
  const a = k.from(p.x, p.z, faces, end, -half);
  const b = k.from(p.x, p.z, faces, end, half);
  k.dye({ points: [[a.x, a.z], [b.x, b.z]], wide: 0.14 });
  return piece;
}

/** So many waves of `long` meters and `high` at most, from `from` to about `to`. They only add height. */
export function wave(s, from, to, high, long) {
  if (s < from || s > to) return 0;
  const count = Math.round((to - from) / long);
  return high * (0.5 - 0.5 * Math.cos(((s - from) / (to - from)) * count * Math.PI * 2));
}

/**
 * A hit that grows out of a bank: it lifts whatever is under it, so it leans the way the bank leans and has no wall on
 * its low side. Everything else is as above. `half` is where it begins to fade out to the sides.
 */
export function bump(k, run, s, t, { name = 'hit', up = 12, r = 46, half = 2, side = 2.6, turn = 14 } = {}) {
  const p = on(run, s, t);
  const faces = p.faces - Math.sign(t) * turn;
  const long = r * Math.sin((up * Math.PI) / 180);
  const middle = k.from(p.x, p.z, faces, long / 2);
  const wide = 2 * (half + side);
  k.field({
    name, x: middle.x, z: middle.z, faces, long, wide, made: 'groomed', size: 0.9,
    raise(a, b, y) {
      const d = Math.min(1, Math.max(0, (Math.abs(b) - half) / side));
      return y + (r - Math.sqrt(r * r - (a + long / 2) ** 2)) * (1 - d * d * (3 - 2 * d));
    },
  });
  const a = k.from(p.x, p.z, faces, long - 0.1, -half);
  const b = k.from(p.x, p.z, faces, long - 0.1, half);
  k.dye({ points: [[a.x, a.z], [b.x, b.z]], wide: 0.14 });
}

/** A round wall of snow along a path, on its right side, from `from` meters off it. Tumble Dry is made of them. */
export function berm(k, { name = 'berm', path, from = 2, high = 4, fade = 13 }) {
  k.sweep({
    name, path, step: 0.75, from, fade,
    section: (p) => p.arc(58, 6).lineToHeight(high).arc(0, 0.8).line(0.8).lineToHeight(0, -38),
  });
}
