// Where a piece stands and which way it faces. Ways are compass degrees, as on the map: 0 north, 90 east, 180 south,
// 270 west. Seen from the piece itself, s runs the way it faces and t to the right of that.

import { gx, gz } from './map.js';
import { RAD } from '../numbers.js';

/** The unit arrow for a compass way, exact for the four main ones. */
export function arrow(faces) {
  const a = ((faces % 360) + 360) % 360;
  if (a % 90 === 0) return [[0, -1], [1, 0], [0, 1], [-1, 0]][a / 90];
  return [Math.sin(a * RAD), -Math.cos(a * RAD)];
}

/** The compass way from one map point to another. */
export const way = (x0, z0, x1, z1) => ((Math.atan2(x1 - x0, -(z1 - z0)) / RAD) + 360) % 360;

export function frame(X, Z, faces) {
  const [fx, fz] = arrow(faces);
  const x = gx(X);
  const z = gz(Z);
  return {
    x, z, fx, fz, faces,
    s: (px, pz) => (px - x) * fx + (pz - z) * fz,
    t: (px, pz) => (pz - z) * fx - (px - x) * fz,
    px: (s, t) => x + fx * s - fz * t,
    pz: (s, t) => z + fz * s + fx * t,
  };
}

/** The box, in the game's own coordinates, around a part of a frame. */
export function around(f, s0, s1, t0, t1) {
  const xs = [f.px(s0, t0), f.px(s0, t1), f.px(s1, t0), f.px(s1, t1)];
  const zs = [f.pz(s0, t0), f.pz(s0, t1), f.pz(s1, t0), f.pz(s1, t1)];
  return { x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) };
}

/** A curve through map points, as points every `step` meters with the way it runs and how far along they are. */
export function curve(points, step = 4, closed = false) {
  const p = points.map(([X, Z, ...rest]) => [gx(X), gz(Z), ...rest]);
  const n = p.length;
  const get = (i) => (closed ? p[(i + n) % n] : i < 0 ? p[0].map((v, k) => 2 * v - p[1][k]) : i >= n ? p[n - 1].map((v, k) => 2 * v - p[n - 2][k]) : p[i]);
  const fine = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    const parts = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / (step * 0.25)));
    for (let q = 0; q < parts; q++) {
      const t = q / parts;
      fine.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  fine.push(get(closed ? 0 : n - 1).slice());
  // Even steps along it.
  const long = [0];
  for (let i = 1; i < fine.length; i++) long.push(long[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const length = long[long.length - 1];
  const count = Math.max(2, Math.round(length / step) + 1);
  const out = { x: [], z: [], fx: [], fz: [], s: [], rest: [], length, count, step: length / (count - 1) };
  for (let i = 0, k = 0; i < count; i++) {
    const at = (length * i) / (count - 1);
    while (k < long.length - 2 && long[k + 1] < at) k++;
    const u = (at - long[k]) / Math.max(1e-9, long[k + 1] - long[k]);
    const v = fine[k].map((a, q) => a + (fine[k + 1][q] - a) * u);
    out.x.push(v[0]);
    out.z.push(v[1]);
    out.rest.push(v.slice(2));
    out.s.push(at);
  }
  for (let i = 0; i < count; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(count - 1, i + 1);
    const l = Math.hypot(out.x[b] - out.x[a], out.z[b] - out.z[a]) || 1;
    out.fx.push((out.x[b] - out.x[a]) / l);
    out.fz.push((out.z[b] - out.z[a]) / l);
  }
  return out;
}

const _far = new Float64Array(256);

/**
 * Which point of a curve between `from` and `to` is the nearest. This is asked all the time, and a dune has hundreds of
 * them. So first look at a few far apart. No two neighbors are further from each other than one step, so most of what
 * lies between those can't be nearer, and nobody has to look at it.
 */
function closest(c, x, z, from, to) {
  const { x: xs, z: zs } = c;
  const n = to - from;
  const skip = n < 24 ? 1 : Math.ceil(Math.sqrt(n * 0.5));
  let best = Infinity;
  let at = from;
  if (skip === 1 || n / skip > 250) {
    for (let i = from; i <= to; i++) {
      const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2;
      if (d < best) {
        best = d;
        at = i;
      }
    }
    return at;
  }
  let k = 0;
  for (let i = from; i <= to; i += skip) {
    const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2;
    _far[k++] = Math.sqrt(d);
    if (d < best) {
      best = d;
      at = i;
    }
  }
  const room = skip * c.step * 1.001;
  for (let q = 0; q < k; q++) {
    const a = from + q * skip;
    const b = Math.min(to, a + skip - 1);
    const least = q + 1 < k ? (_far[q] + _far[q + 1] - room) / 2 : _far[q] - room;
    if (least > 0 && least * least > best) continue;
    for (let i = a; i <= b; i++) {
      const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2;
      if (d < best || (d === best && i < at)) {
        best = d;
        at = i;
      }
    }
  }
  return at;
}

/** The nearest place on a curve between its points `from` and `to`: how far along, and how far off it to the right. */
export function nearest(c, x, z, from, to, out) {
  const at = closest(c, x, z, from, to);
  out.d = Infinity;
  for (let i = Math.max(0, at - 1); i < Math.min(c.count - 1, at + 1); i++) {
    const dx = c.x[i + 1] - c.x[i];
    const dz = c.z[i + 1] - c.z[i];
    const l2 = dx * dx + dz * dz;
    let u = ((x - c.x[i]) * dx + (z - c.z[i]) * dz) / l2;
    // Past either end it goes straight on.
    const past = (u < 0 && i === 0) || (u > 1 && i === c.count - 2);
    if (!past) u = u < 0 ? 0 : u > 1 ? 1 : u;
    const ox = x - c.x[i] - dx * u;
    const oz = z - c.z[i] - dz * u;
    const d = Math.sqrt(ox * ox + oz * oz);
    if (d < out.d) {
      out.d = d;
      out.s = c.s[i] + u * c.step;
      out.i = i;
      out.u = u;
      // Outside a corner it is the distance to the corner that counts, or there would be a step between its two sides.
      const side = oz * dx - ox * dz;
      out.t = past ? side / Math.sqrt(l2) : side < 0 ? -d : d;
    }
  }
  return out;
}

/**
 * The same, but the curve turns evenly between its points instead of a little at each of them. On the outside of a bend
 * `nearest` sees a fan of wedges, and where a crest falls along its way those are steps you can feel under the skis.
 */
export function beside(c, x, z, from, to, out) {
  const at = closest(c, x, z, from, to);
  // How far past a point of the curve we are, seen the way the curve runs there.
  const past = (x - c.x[at]) * c.fx[at] + (z - c.z[at]) * c.fz[at];
  const i = Math.max(0, Math.min(c.count - 2, past < 0 ? at - 1 : at));
  const a = (x - c.x[i]) * c.fx[i] + (z - c.z[i]) * c.fz[i];
  const b = (x - c.x[i + 1]) * c.fx[i + 1] + (z - c.z[i + 1]) * c.fz[i + 1];
  let u = a - b > 1e-6 ? a / (a - b) : 0.5;
  if (a < 0) u = i === 0 ? a / c.step : 0;
  else if (b > 0) u = i === c.count - 2 ? 1 + b / c.step : 1;
  const k = u < 0 ? 0 : u > 1 ? 1 : u;
  const fx = c.fx[i] + (c.fx[i + 1] - c.fx[i]) * k;
  const fz = c.fz[i] + (c.fz[i + 1] - c.fz[i]) * k;
  const ox = x - c.x[i] - (c.x[i + 1] - c.x[i]) * u;
  const oz = z - c.z[i] - (c.z[i + 1] - c.z[i]) * u;
  out.d = Math.sqrt(ox * ox + oz * oz); // Math.hypot is careful and slow, and this is asked all the time
  out.s = c.s[i] + u * c.step;
  out.i = i;
  out.u = u;
  out.t = (oz * fx - ox * fz) / Math.sqrt(fx * fx + fz * fz);
  return out;
}

/** Which points of a curve matter inside a box: [first, last], or null if it stays further away than `reach`. */
export function stretch(c, box, reach) {
  let a = Infinity;
  let b = -1;
  for (let i = 0; i < c.count; i++) {
    const dx = Math.max(box.x0 - c.x[i], 0, c.x[i] - box.x1);
    const dz = Math.max(box.z0 - c.z[i], 0, c.z[i] - box.z1);
    if (dx * dx + dz * dz > (reach + c.step) ** 2) continue;
    a = Math.min(a, i);
    b = i;
  }
  return b < 0 ? null : [Math.max(0, a - 1), Math.min(c.count - 1, b + 1)];
}
