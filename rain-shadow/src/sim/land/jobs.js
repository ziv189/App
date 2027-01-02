// The big jobs: what groomers, diggers and the wind did to the ground itself before anything was built on it.
// Each one is kept as a job in mountain.js. They follow the net of 5 m there, so nothing here has a sharp edge.

import { drawProfile } from '../profile.js';
import { around, curve, frame, nearest, stretch } from './frames.js';
import { rough, shaping } from './mountain.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

function boxOf(c, reach) {
  return { x0: Math.min(...c.x) - reach, z0: Math.min(...c.z) - reach, x1: Math.max(...c.x) + reach, z1: Math.max(...c.z) + reach };
}

/** Even out a list of heights over `far` points each way, holding on to both ends. */
function calmer(list, far) {
  if (far < 1) return list.slice();
  return list.map((own, i) => {
    const most = Math.min(far * 2.5, i, list.length - 1 - i);
    let sum = 0;
    let all = 0;
    for (let k = -Math.floor(most); k <= most; k++) {
      const w = Math.exp((-k * k) / (2 * far * far));
      sum += list[i + k] * w;
      all += w;
    }
    return all ? sum / all : own;
  });
}

/**
 * A groomed run or a road along a path of map points: level from side to side, calm along its way.
 * `half` its half width, `blend` the meters beside it that lead back to the hill, `calm` how long the bumps are that
 * disappear, `bank` how high the snow is piled up along both edges, `rolls` a function of s with meters to add. `even` from
 * 0 to 1 makes it fall the same all the way from its start to its end, so nobody has to push in the middle of it.
 */
export function run({ name, path, half = 12, blend = 14, calm = 24, bank = 0, even = 0, rolls = null, groomed = true }) {
  const c = curve(path, 5);
  const index = shaping.length;
  const reach = half + blend + 2;
  let high = null;
  const ready = () => {
    high = calmer(c.x.map((x, i) => rough(x, c.z[i], index)), calm / c.step);
    const [first, last] = [high[0], high.at(-1)];
    if (even) high = high.map((y, i) => y + even * (first + ((last - first) * i) / (c.count - 1) - y));
    if (rolls) high = high.map((y, i) => y + rolls(c.s[i], c.length));
  };
  const height = (o) => high[o.i] + (high[Math.min(o.i + 1, c.count - 1)] - high[o.i]) * o.u;
  const job = {
    name, ...boxOf(c, reach),
    way: groomed ? { half, curve: c } : null, // for the picture of the corduroy (view/real/snowways.js)
    over(box) {
      const part = stretch(c, box, reach);
      if (!part) return null;
      if (!high) ready();
      const o = {};
      return (x, z, y, out) => {
        nearest(c, x, z, part[0], part[1], o);
        const end = Math.max(0, -o.s, o.s - c.length);
        const off = Math.hypot(Math.max(0, Math.abs(o.t) - half), end);
        if (groomed) out.groomed = Math.max(out.groomed, half - Math.abs(o.t) - end * 2);
        if (off >= blend) return y;
        const w = 1 - smooth(off / blend);
        const pile = bank * smooth((Math.abs(o.t) - half * 0.72) / (half * 0.28)) * (1 - smooth(off / blend));
        return y + (height(o) - y) * w + pile;
      };
    },
  };
  shaping.push(job);
  return {
    name, half, length: c.length, curve: c,
    /** Map-free answers for whoever builds on it: the place `s` meters along and `t` to the right. */
    point(s, t = 0) {
      const u = Math.min(c.count - 1.001, Math.max(0, s / c.step));
      const i = Math.floor(u);
      const k = u - i;
      const fx = c.fx[i] + (c.fx[i + 1] - c.fx[i]) * k;
      const fz = c.fz[i] + (c.fz[i + 1] - c.fz[i]) * k;
      const l = Math.hypot(fx, fz);
      return { x: c.x[i] + (c.x[i + 1] - c.x[i]) * k - (fz / l) * t, z: c.z[i] + (c.z[i + 1] - c.z[i]) * k + (fx / l) * t, fx: fx / l, fz: fz / l };
    },
  };
}

/**
 * The ground along one straight line, drawn from the side like in pour.js: a run-in, a flat, a steep landing. It starts
 * at the height of the hill at (x, z). With `fit` the whole drawing leans a little so that it also ends at the height of
 * the hill there.
 */
export function line({ name, x, z, faces, half = 14, blend = 22, draw, fit = true, groomed = true }) {
  const f = frame(x, z, faces);
  const profile = draw(drawProfile(0, 0, 0)).done();
  const long = profile.endS;
  const index = shaping.length;
  const reach = half + blend;
  const o = { y: 0, slope: 0 };
  let y0 = null;
  let lean = 0;
  const ready = () => {
    y0 = rough(f.x, f.z, index);
    profile.at(long, o);
    if (fit) lean = (rough(f.px(long, 0), f.pz(long, 0), index) - y0 - o.y) / long;
  };
  const at = (s) => {
    if (y0 === null) ready();
    profile.at(s, o);
    return y0 + o.y + lean * s;
  };
  shaping.push({
    name, ...around(f, -blend, long + blend, -reach, reach),
    way: groomed ? { half, frame: f, long } : null,
    over() {
      if (y0 === null) ready();
      return (px, pz, y, out) => {
        const s = f.s(px, pz);
        const t = Math.abs(f.t(px, pz));
        const end = Math.max(0, -s, s - long);
        const off = Math.hypot(Math.max(0, t - half), end);
        if (groomed) out.groomed = Math.max(out.groomed, half - t - end * 2);
        return off >= blend ? y : y + (at(s) - y) * (1 - smooth(off / blend));
      };
    },
  });
  return { name, frame: f, half, length: long, marks: profile.marks, at, lean: () => (y0 === null && ready(), lean) };
}

/** Take a channel out of the ground along a path: a gully, a creek, a road cutting. `up` is what is piled up on its edges. */
export function dig({ name, path, half, deep, up = 0, flat = 0.3, fade = 20, groomed = false }) {
  const c = curve(path, 5);
  const reach = half * 1.9;
  const depth = typeof deep === 'function' ? deep : () => deep;
  shaping.push({
    name, ...boxOf(c, reach),
    over(box) {
      const part = stretch(c, box, reach);
      if (!part) return null;
      const o = {};
      return (x, z, y, out) => {
        nearest(c, x, z, part[0], part[1], o);
        const end = smooth(o.s / fade) * smooth((c.length - o.s) / fade);
        const d = Math.abs(o.t) / half;
        if (end <= 0 || d > 1.9) return y;
        const hole = 1 - smooth((d - flat) / (1 - flat));
        const pile = smooth((d - 0.55) / 0.45) * smooth((1.9 - d) / 0.9);
        if (groomed) out.groomed = Math.max(out.groomed, half * 0.8 - Math.abs(o.t));
        return y + end * (up * pile - depth(o.s, c.length) * hole);
      };
    },
  });
  return c;
}

/** A round hill (`high` above 0) or hollow (below 0), `wide` and `long` are its half sizes. */
export function hill({ name, x, z, faces = 0, wide, long = wide, high, top = 0 }) {
  const f = frame(x, z, faces);
  shaping.push({
    name, ...around(f, -long, long, -wide, wide),
    over: () => (px, pz, y) => {
      const d = Math.hypot(f.s(px, pz) / long, f.t(px, pz) / wide);
      return d >= 1 ? y : y + high * (1 - smooth((d - top) / (1 - top)));
    },
  });
}

/** Make a place level, or give it one even slope: yards, squares, the floor under something big. `tilt` in degrees, down the way it faces. */
export function level({ name, x, z, faces = 0, long, wide, blend = 15, tilt = 0, lift = 0, groomed = false }) {
  const f = frame(x, z, faces);
  const index = shaping.length;
  const fall = Math.tan((tilt * Math.PI) / 180);
  let y0 = null;
  shaping.push({
    name, ...around(f, -long / 2 - blend, long / 2 + blend, -wide / 2 - blend, wide / 2 + blend),
    over() {
      if (y0 === null) y0 = rough(f.x, f.z, index) + lift;
      return (px, pz, y, out) => {
        const s = f.s(px, pz);
        const t = f.t(px, pz);
        const off = Math.hypot(Math.max(0, Math.abs(s) - long / 2), Math.max(0, Math.abs(t) - wide / 2));
        if (groomed) out.groomed = Math.max(out.groomed, Math.min(long / 2 - Math.abs(s), wide / 2 - Math.abs(t)));
        return off >= blend ? y : y + (y0 - fall * s - y) * (1 - smooth(off / blend));
      };
    },
  });
}
