// Damped springs: the glue between one pose and the next (p.13: "Nothing snaps into a pose").
// The answer is exact, not stepped, so a slow computer sees the same movement as a fast one.

/** One number that is pulled toward `to`. `speed` in radians a second, `damp` 1 never overshoots. */
export function makeSpring(x = 0, speed = 10, damp = 0.8) {
  return { x, v: 0, to: x, speed, damp };
}

export function pull(s, dt) {
  const y = s.x - s.to;
  const w = s.speed;
  if (s.damp < 0.999) {
    const k = s.damp * w;
    const f = w * Math.sqrt(1 - s.damp * s.damp);
    const e = Math.exp(-k * dt);
    const c = Math.cos(f * dt) * e;
    const n = (Math.sin(f * dt) * e) / f;
    s.x = s.to + y * c + (s.v + k * y) * n;
    s.v = s.v * c - (k * s.v + w * w * y) * n;
  } else {
    const e = Math.exp(-w * dt);
    const r = s.v + w * y;
    s.x = s.to + (y + r * dt) * e;
    s.v = (s.v - r * w * dt) * e;
  }
  return s.x;
}

/** Be there already, standing still. */
export function settle(s, x) {
  s.x = s.to = x;
  s.v = 0;
}

/** A small weight on a spring, flying through the world behind the body: a hem, a hood, the end of a pole. */
export function makeWeight() {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, mx: 0, my: 0, mz: 0, fresh: true };
}

const STEP = 1 / 150;

/**
 * Drag a weight along. `at` is where it would hang if nothing moved, `speed` and `damp` are the
 * spring that holds it there, `drop` how much of its own weight the spring doesn't carry, and
 * `wind` how strongly the air holds it back (per second).
 */
export function drag(o, at, speed, damp, drop, wind, dt) {
  if (o.fresh || dt <= 0) {
    if (o.fresh) {
      o.x = at.x;
      o.y = at.y;
      o.z = at.z;
      o.vx = o.vy = o.vz = o.mx = o.my = o.mz = 0;
      o.fresh = false;
    }
    o.rx = at.x;
    o.ry = at.y;
    o.rz = at.z;
    return o;
  }
  const n = Math.max(1, Math.ceil(dt / STEP));
  const h = dt / n;
  // How fast the place it hangs from is going.
  const mx = (o.mx = (at.x - o.rx) / dt);
  const my = (o.my = (at.y - o.ry) / dt);
  const mz = (o.mz = (at.z - o.rz) / dt);
  const k = speed * speed;
  const c = 2 * damp * speed;
  for (let i = 1; i <= n; i++) {
    const t = i * h;
    const ax = k * (o.rx + mx * t - o.x) - c * (o.vx - mx) - wind * o.vx;
    const ay = k * (o.ry + my * t - o.y) - c * (o.vy - my) - wind * o.vy - 9.81 * drop;
    const az = k * (o.rz + mz * t - o.z) - c * (o.vz - mz) - wind * o.vz;
    o.vx += ax * h;
    o.vy += ay * h;
    o.vz += az * h;
    o.x += o.vx * h;
    o.y += o.vy * h;
    o.z += o.vz * h;
  }
  o.rx = at.x;
  o.ry = at.y;
  o.rz = at.z;
  return o;
}
