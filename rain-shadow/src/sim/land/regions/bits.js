// Small things to play with that stand between the big ones, and a way to walk along a path. Whoever builds on the snow
// side takes them from here.
//
// Nearly all of them are soft: the rings of ground draw them, and they cost no triangles at all. Every one is made so that
// somebody who doesn't want it can ride straight over it at any speed.

import { RAD } from '../../numbers.js';
import { mapX, mapZ } from '../map.js';

export const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const mix = (a, b, k) => a + (b - a) * k;

/**
 * A lip that nobody built, or nobody built well: it grows out of the hill over `up` meters, stands `high` over it at the
 * edge and is gone `out` meters behind that. Its sides run out softly over `soft` meters, so there is never a wall.
 * (x, z) is the edge. `up` and `high` may be functions of t, meters to the right. The snow under your skis rises by
 * 2.3 * high / up at the edge, and that is what throws you: 0.5 for a place where people are slow, 0.25 on the open face.
 */
export function lip(k, { name, x, z, faces, up, high, half, soft = 3.5, out = 2.2, ragged = 0.12, size = 0.7, made = 'powder' }) {
  const upAt = typeof up === 'function' ? up : () => up;
  const highAt = typeof high === 'function' ? high : () => high;
  const wide = half + soft;
  let most = 0;
  for (let t = -wide; t <= wide; t += 1) most = Math.max(most, upAt(t));
  const p = k.field({
    name, x, z, faces, long: 2 * Math.max(most, out + 1), wide: 2 * wide, made, size, cuts: size > 0 ? [0] : [],
    raise(s, t, y) {
      const own = half * (1 + ragged * Math.sin(t * 1.3 + s * 0.35) * Math.sin(s * 0.5));
      const across = 1 - smooth((Math.abs(t) - own) / (wide - half));
      if (across <= 0) return y;
      const a = upAt(t);
      if (s <= -a || s >= out) return y;
      const u = s < 0 ? (s + a) / a : 1 - s / out;
      return y + highAt(t) * across * (s < 0 ? u * u * (0.7 + 0.3 * u) : smooth(u));
    },
  });
  p.kind = 'lip';
  return p;
}

/** A round soft head of snow. Swallow it or pop off it. */
export const head = (k, { name = 'a soft head', x, z, faces, high = 1.2, long = 7, wide = 7, made = 'powder' }) => k.lump({ name, x, z, faces, long, wide, high, kind: 'hill', made, drawn: false });

/** Two ski poles beside an edge, where the people who dug it left them. They say where the lip is, from far away. */
export function poles(k, at, half) {
  for (const t of [-half, half]) {
    const p = k.from(at.x, at.z, at.faces, -0.4, t);
    k.post({ name: 'ski pole', x: p.x, z: p.z, high: 1.15, trunk: 0.015, tone: 'dark' });
  }
}

/** Answers the map point `s` meters along straight pieces, `t` to the right, and the way it goes there. */
export function walk(path) {
  const parts = [];
  let all = 0;
  for (let i = 1; i < path.length; i++) {
    const dx = path[i][0] - path[i - 1][0];
    const dz = path[i][1] - path[i - 1][1];
    const long = Math.hypot(dx, dz);
    parts.push({ from: all, long, x: path[i - 1][0], z: path[i - 1][1], dx: dx / long, dz: dz / long });
    all += long;
  }
  return (s, t = 0) => {
    const p = parts.findLast((q) => s >= q.from) ?? parts[0];
    const u = s - p.from;
    return { x: p.x + p.dx * u - p.dz * t, z: p.z + p.dz * u + p.dx * t, faces: (Math.atan2(p.dx, -p.dz) / RAD + 360) % 360 };
  };
}

/** A place beside or on a run that somebody has made with `k.run`: `s` meters along, `t` to the right, and the way it goes there. */
export function onRun(run, s, t = 0) {
  const p = run.point(s, t);
  return { x: mapX(p.x), z: mapZ(p.z), faces: (Math.atan2(p.fx, -p.fz) / RAD + 360) % 360 };
}

/** A bank on the outside of a turn, or a quarter of snow along an edge. Walk along `path` with the wall on your right. */
export const wall = (k, name, path, { r = 5, steep = 60, top = 1.6, fade = 9, step = 1, made = 'groomed' } = {}) =>
  k.sweep({ name, path, step, fade, made, from: 0, section: (p) => p.arc(steep, r).mark('top').arc(0, 0.8).line(top).lineToHeight(0, -38) });

/** What a flag of each color is made of: [sheet, red, green, blue] (view/things/pile.js). */
const FLAGS = { green: ['weave', 0.06, 0.34, 0.12], blue: ['weave', 0.05, 0.17, 0.55], red: ['weave', 0.55, 0.05, 0.04], black: ['weave', 0.02, 0.02, 0.025] };

/** Two masts with flags where a lane begins, in the color of how hard it is. `f` is where the lane starts, `s` and `t` as always. */
export function gate(k, f, s, t, level) {
  for (const side of [-1, 1]) {
    const p = k.from(f.x, f.z, f.faces, s, side * t);
    k.post({ name: `the ${level} gate`, x: p.x, z: p.z, high: 6, trunk: 0.07, tone: 'wood' });
    const q = k.from(f.x, f.z, f.faces, s, side * (t - 0.55));
    Object.assign(k.box({ x: q.x, z: q.z, faces: f.faces, long: 0.04, wide: 1, high: 2.6, on: 3.1, tone: FLAGS[level] }), { name: `the flag of the ${level} gate` });
  }
}
