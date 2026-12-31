// Small vector and quaternion helpers that write into the object you hand them.
// "Make nothing new while skiing" (p.22), so nothing here allocates after setup.

export const vec = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const quat = (x = 0, y = 0, z = 0, w = 1) => ({ x, y, z, w });

export function set(o, x, y, z) {
  o.x = x;
  o.y = y;
  o.z = z;
  return o;
}

export function copy(o, a) {
  o.x = a.x;
  o.y = a.y;
  o.z = a.z;
  return o;
}

export function addScaled(o, a, k) {
  o.x += a.x * k;
  o.y += a.y * k;
  o.z += a.z * k;
  return o;
}

/** Turn the unit vector `o` toward the unit vector `to`, by this many radians at most. */
export function tilt(o, to, most) {
  const off = Math.hypot(to.x - o.x, to.y - o.y, to.z - o.z);
  if (off <= most) return copy(o, to);
  const k = most / off;
  set(o, o.x + (to.x - o.x) * k, o.y + (to.y - o.y) * k, o.z + (to.z - o.z) * k);
  return scale(o, 1 / length(o));
}

export function scale(o, k) {
  o.x *= k;
  o.y *= k;
  o.z *= k;
  return o;
}

export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const length = (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);

export function cross(o, a, b) {
  const x = a.y * b.z - a.z * b.y;
  const y = a.z * b.x - a.x * b.z;
  const z = a.x * b.y - a.y * b.x;
  return set(o, x, y, z);
}

export function normalize(o) {
  const l = length(o);
  if (l > 1e-12) scale(o, 1 / l);
  return o;
}

/** Remove from `o` whatever part points along unit vector `n`, then make it length 1. */
export function flatten(o, n) {
  const d = dot(o, n);
  addScaled(o, n, -d);
  return normalize(o);
}

/** Turn `o` about unit axis `n` by `angle` radians. */
export function turn(o, n, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const d = dot(o, n) * (1 - c);
  const x = o.x * c + (n.y * o.z - n.z * o.y) * s + n.x * d;
  const y = o.y * c + (n.z * o.x - n.x * o.z) * s + n.y * d;
  const z = o.z * c + (n.x * o.y - n.y * o.x) * s + n.z * d;
  return set(o, x, y, z);
}

export function qset(o, x, y, z, w) {
  o.x = x;
  o.y = y;
  o.z = z;
  o.w = w;
  return o;
}

export function qcopy(o, a) {
  return qset(o, a.x, a.y, a.z, a.w);
}

export function qmul(o, a, b) {
  return qset(
    o,
    a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  );
}

export function qconj(o, a) {
  return qset(o, -a.x, -a.y, -a.z, a.w);
}

export function qnormalize(o) {
  const l = 1 / Math.sqrt(o.x * o.x + o.y * o.y + o.z * o.z + o.w * o.w);
  return qset(o, o.x * l, o.y * l, o.z * l, o.w * l);
}

export function qaxis(o, ax, ay, az, angle) {
  const h = angle * 0.5;
  const s = Math.sin(h);
  return qset(o, ax * s, ay * s, az * s, Math.cos(h));
}

/** o = the vector v turned by quaternion q. */
export function qrotate(o, q, v) {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return set(
    o,
    v.x + q.w * tx + q.y * tz - q.z * ty,
    v.y + q.w * ty + q.z * tx - q.x * tz,
    v.z + q.w * tz + q.x * ty - q.y * tx,
  );
}

/** Advance orientation q by world-space angular velocity w for dt seconds. */
export function qspin(q, wx, wy, wz, dt) {
  const l = Math.sqrt(wx * wx + wy * wy + wz * wz);
  if (l < 1e-9) return q;
  qaxis(_q, wx / l, wy / l, wz / l, l * dt);
  return qnormalize(qmul(q, _q, q));
}
const _q = quat();

/**
 * The orientation whose up is `up` and whose forward is `fwd` (both unit, at right angles).
 * A body looks down its own -z with +y up and +x to its right, like everything in three.js.
 */
export function qbasis(o, up, fwd) {
  const rx = fwd.y * up.z - fwd.z * up.y;
  const ry = fwd.z * up.x - fwd.x * up.z;
  const rz = fwd.x * up.y - fwd.y * up.x;
  const m00 = rx, m01 = up.x, m02 = -fwd.x;
  const m10 = ry, m11 = up.y, m12 = -fwd.y;
  const m20 = rz, m21 = up.z, m22 = -fwd.z;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    return qset(o, (m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s);
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return qset(o, 0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s);
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return qset(o, (m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s);
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return qset(o, (m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s);
}

/** o = a blended toward b, shortest way round. */
export function qslerp(o, a, b, k) {
  let bx = b.x, by = b.y, bz = b.z, bw = b.w;
  let c = a.x * bx + a.y * by + a.z * bz + a.w * bw;
  if (c < 0) {
    c = -c;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  let ka = 1 - k;
  let kb = k;
  if (c < 0.9995) {
    const h = Math.acos(c);
    const s = 1 / Math.sin(h);
    ka = Math.sin(ka * h) * s;
    kb = Math.sin(k * h) * s;
  }
  qset(o, a.x * ka + bx * kb, a.y * ka + by * kb, a.z * ka + bz * kb, a.w * ka + bw * kb);
  return qnormalize(o);
}

/** Turn the orientation `o` toward `to`, by this many radians at most. */
export function qtoward(o, to, most) {
  const off = 2 * Math.acos(Math.min(1, Math.abs(o.x * to.x + o.y * to.y + o.z * to.z + o.w * to.w)));
  return off <= most ? qcopy(o, to) : qslerp(o, o, to, most / off);
}

export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (x) => {
  const c = clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
};
/** Smoothly from 0 at `lo` to 1 at `hi` (either order). */
export const ramp = (x, lo, hi) => smooth((x - lo) / (hi - lo));
/** Move x toward target by at most `step`. */
export const toward = (x, target, step) => (x < target ? Math.min(target, x + step) : Math.max(target, x - step));
/** The share of a gap closed in `dt` when it closes with time constant `tau`. */
export const share = (dt, tau) => 1 - Math.exp(-dt / tau);
