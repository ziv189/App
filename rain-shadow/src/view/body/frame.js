// A frame is three arrows at right angles that say how something is turned: its right, its up and
// what lies ahead of it. Hips, chest, head, skis and every bone have one.

import { copy, cross, dot, flatten, normalize, set, vec } from '../../sim/vec.js';

export const makeFrame = () => ({ r: vec(1, 0, 0), u: vec(0, 1, 0), a: vec(0, 0, -1) });

export function fromQuat(out, q) {
  const { x, y, z, w } = q;
  set(out.r, 1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y));
  set(out.u, 2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x));
  set(out.a, -2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y)));
  return out;
}

export function copyFrame(out, f) {
  copy(out.r, f.r);
  copy(out.u, f.u);
  copy(out.a, f.a);
  return out;
}

/** Fill `o` with a point given in the arrows of `f`. */
export function along(o, f, right, up, ahead) {
  const { r, u, a } = f;
  return set(
    o,
    r.x * right + u.x * up + a.x * ahead,
    r.y * right + u.y * up + a.y * ahead,
    r.z * right + u.z * up + a.z * ahead,
  );
}

/** Move `o` by a step given in the arrows of `f`. */
export function step(o, f, right, up, ahead) {
  const { r, u, a } = f;
  o.x += r.x * right + u.x * up + a.x * ahead;
  o.y += r.y * right + u.y * up + a.y * ahead;
  o.z += r.z * right + u.z * up + a.z * ahead;
  return o;
}

/**
 * A trunk standing in frame `f`: tipped forward by `pitch` as seen from its own side, turned to the
 * left by `yaw`, and then the whole of it leaned to the right by `roll`.
 */
export function trunk(out, f, roll, yaw, pitch) {
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  // In the arrows of f: up leaned over, right leaned over, and the way the skier faces.
  const ux = sr, uy = cr;
  const rx = cr, ry = -sr;
  const hx = -sy * rx, hy = -sy * ry, ha = cy;
  along(out.r, f, cy * rx, cy * ry, sy);
  along(out.u, f, cp * ux + sp * hx, cp * uy + sp * hy, sp * ha);
  along(out.a, f, cp * hx - sp * ux, cp * hy - sp * uy, cp * ha);
  return out;
}

/** A ski or a head in frame `f`: turned left by `yaw`, front lifted by `lift`, rolled to its own right by `roll`. */
export function aim(out, f, yaw, lift, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cl = Math.cos(lift), sl = Math.sin(lift);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const ux = sl * sy, uy = cl, ua = -sl * cy; // up, once lifted
  along(out.a, f, -cl * sy, sl, cl * cy);
  along(out.u, f, cr * ux + sr * cy, cr * uy, cr * ua + sr * sy);
  along(out.r, f, cr * cy - sr * ux, -sr * uy, cr * sy - sr * ua);
  return out;
}

/** Up exactly this way, ahead as near to that as it can be. Both must be unit length. */
export function stand(out, up, ahead) {
  copy(out.u, up);
  copy(out.a, ahead);
  const d = dot(ahead, up);
  if (d * d > 0.9999) set(out.a, up.y, up.z, up.x);
  flatten(out.a, up);
  cross(out.r, out.a, out.u);
  return out;
}

/** Half way between two frames, for the bone inside a knee, an elbow or a waist. */
export function between(out, f, g, k = 0.5) {
  const j = 1 - k;
  set(out.u, f.u.x * j + g.u.x * k, f.u.y * j + g.u.y * k, f.u.z * j + g.u.z * k);
  set(out.a, f.a.x * j + g.a.x * k, f.a.y * j + g.a.y * k, f.a.z * j + g.a.z * k);
  normalize(out.u);
  flatten(out.a, out.u);
  cross(out.r, out.a, out.u);
  return out;
}

/** Which way `v` points, seen from inside `f`: angles to the left and up. Fills out.left, out.up. */
export function seen(out, f, v) {
  const x = dot(v, f.r);
  const y = dot(v, f.u);
  const a = dot(v, f.a);
  out.left = Math.atan2(-x, a);
  out.up = Math.atan2(y, Math.sqrt(x * x + a * a));
  return out;
}
