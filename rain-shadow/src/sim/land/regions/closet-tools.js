// Three tools of the Linen Closet: snow shaped along a path, pillows with a level top, and lanes through the trees.

import { drawProfile } from '../../profile.js';
import { RAD, SURFACES } from '../../numbers.js';
import { around, curve, frame, nearest, stretch } from '../frames.js';
import { gx, gz, mapX, mapZ } from '../map.js';
import { ground, shaping } from '../mountain.js';
import { add } from '../pieces.js';
import { ease } from '../shapes.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Finding places along a curve. */
function walk(c) {
  return {
    /** The map point `s` meters along and `t` to the right, and which way it goes there, as [x, z, faces]. */
    point(s, t = 0) {
      const u = Math.min(c.count - 1.001, Math.max(0, s / c.step));
      const i = Math.floor(u);
      const k = u - i;
      const fx = c.fx[i] + (c.fx[i + 1] - c.fx[i]) * k;
      const fz = c.fz[i] + (c.fz[i + 1] - c.fz[i]) * k;
      const l = Math.hypot(fx, fz);
      const x = c.x[i] + (c.x[i + 1] - c.x[i]) * k - (fz / l) * t;
      const z = c.z[i] + (c.z[i + 1] - c.z[i]) * k + (fx / l) * t;
      return [mapX(x), mapZ(z), (Math.atan2(fx, -fz) / RAD + 360) % 360];
    },
    /** Map points from one place on it to another. */
    along(from, to, t = 0) {
      const n = Math.max(1, Math.round((to - from) / 15));
      return Array.from({ length: n + 1 }, (_, i) => this.point(from + ((to - from) * i) / n, t).slice(0, 2));
    },
  };
}

/** A way through the forest that only needs trees out of the way. `half` is how far they keep off. */
export function lane(k, path, half = 6) {
  k.clear({ path, half });
  const c = curve(path, 2.5);
  return { length: c.length, curve: c, ...walk(c) };
}

/**
 * The ground along a path of map points, drawn from the side with a pen. Unlike k.line it may bend, and unlike k.run it
 * keeps exactly to the drawing. `sea` is how high it starts, in meters over the sea. `half` and `blend` may be functions of s.
 * The ends run out into the hill over `ends` meters. `lean` (degrees, or a function of s) lifts its left side, so that
 * loose snow carries you round a bend to the right.
 */
export function shelf({ name, path, sea, draw, half = 14, blend = 22, ends = 14, lean = 0, groomed = false }) {
  const c = curve(path, 2.5);
  const profile = draw(drawProfile(0, 0, 0)).done();
  const wide = typeof half === 'function' ? half : () => half;
  const tip = typeof lean === 'function' ? lean : () => lean;
  let most = 0;
  for (const s of c.s) most = Math.max(most, wide(s));
  const reach = most + blend;
  const p = { y: 0, slope: 0 };
  const box = { x0: Math.min(...c.x) - reach, z0: Math.min(...c.z) - reach, x1: Math.max(...c.x) + reach, z1: Math.max(...c.z) + reach };
  const at = (s) => sea - 2260 + profile.at(Math.max(0, Math.min(c.length, s)), p).y;
  shaping.push({
    name, ...box,
    over(here) {
      const part = stretch(c, here, reach);
      if (!part) return null;
      const o = {};
      return (x, z, y, out) => {
        nearest(c, x, z, part[0], part[1], o);
        const end = Math.max(0, -o.s, o.s - c.length);
        const off = Math.abs(o.t);
        const w = (1 - smooth((off - wide(o.s)) / blend)) * (1 - smooth(end / ends));
        if (groomed) out.groomed = Math.max(out.groomed, wide(o.s) - off - end * 2);
        return w <= 0 ? y : y + (at(o.s) - Math.tan(tip(o.s) * RAD) * Math.max(-wide(o.s), Math.min(wide(o.s), o.t)) - y) * w;
      };
    },
  });
  return {
    name, length: c.length, drawn: profile.endS, marks: profile.marks, curve: c, sea: (s) => at(s) + 2260,
    ...walk(c),
  };
}

/** The same point as names, ready to hand to a block: { x, z, faces }. `turn` turns it to the right. */
export function strip(on, s, t = 0, turn = 0) {
  const [x, z, faces] = on.point(s, t);
  return { x, z, faces: faces + turn };
}

/**
 * Snow on a boulder, with a top that is nearly level however steep the hill is. (x, z) is its nose, `front` how high the
 * nose stands over the snow below, `tilt` how much the top falls toward it. At the back it grows out of the hill, so
 * whoever comes from above never meets a wall. If that takes more than `most` meters, the top falls less. `half` is its
 * half width. Only its nose is a drop. To both sides it gets lower and lower, because people come across it too.
 */
export function pillow({ name = 'pillow', x, z, faces, front, wide: half, tilt = 5, made = 'powder', soft = 0.5, most = 26 }) {
  const wide = half * 1.35;
  const f = frame(x, z, faces);
  const nose = ground(f.x, f.z) + front;
  const hill = (s) => ground(f.px(-s, 0), f.pz(-s, 0));
  const fall = Math.min(Math.tan(tilt * RAD), (hill(most) - nose) / most);
  let back = 2;
  while (back < most && nose + fall * back > hill(back)) back += 0.25;
  const long = back / 2 + 0.6;
  const m = -long; // where its middle is, seen from the nose
  // Square with round corners, seen from above: a boulder somebody has slept on.
  const how = (d, t) => (1 - d ** 8) ** 0.5 * (1 - smooth((Math.abs(t) / wide - 0.5) / 0.47));
  const out = (s, t) => ((Math.abs(s - m) / long) ** 3 + (Math.abs(t) / wide) ** 3) ** (1 / 3);
  const up = (px, pz) => {
    const s = (px - f.x) * f.fx + (pz - f.z) * f.fz;
    const d = out(s, (pz - f.z) * f.fx - (px - f.x) * f.fz);
    return d >= 1 ? null : nose - fall * s;
  };
  const surface = SURFACES[made];
  return add({
    name, kind: 'pillow', frame: f, front, long: long * 2, wide, top: nose + 2260,
    ...around(f, -2 * long, 0, -wide, wide),
    at(px, pz, y) {
      const s = (px - f.x) * f.fx + (pz - f.z) * f.fz;
      const t = (pz - f.z) * f.fx - (px - f.x) * f.fz;
      const d = out(s, t);
      return d >= 1 ? y : y + ease(nose - fall * s - y, soft) * how(d, t);
    },
    made(px, pz) {
      const high = up(px, pz);
      return high !== null && high > ground(px, pz) ? surface : null;
    },
    net: {
      place(d, a, o) {
        const c = Math.cos(a);
        const b = Math.sin(a);
        const r = d / (Math.abs(c) ** 3 + Math.abs(b) ** 3) ** (1 / 3);
        o.x = f.px(m + c * r * long, b * r * wide);
        o.z = f.pz(m + c * r * long, b * r * wide);
      },
      rows: [0, 0.25, 0.5, 0.7, 0.8, 0.87, 0.92, 0.955, 0.98, 1], cuts: [],
      cols: Array.from({ length: 25 }, (_, i) => (i / 24) * Math.PI * 2),
    },
  });
}

/** Height of the bare ground at a map point, in meters over the sea, with all big jobs done. For use while building. */
export const bareSea = (x, z) => ground(gx(x), gz(z)) + 2260;
