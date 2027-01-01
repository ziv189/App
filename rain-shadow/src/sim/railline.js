// Rails as lines in space (land/rails.js): the place on one that is nearest to you, and the way it runs there.

import { set } from './vec.js';

/**
 * A place on a rail: x, y, z on its top edge, `s` meters along it, `t` meters that you are off to its right, and how many
 * meters past one of its ends you are, below 0 before the start.
 */
export const makePlace = () => ({ x: 0, y: 0, z: 0, s: 0, t: 0, past: 0 });

const MANY = 9; // more points than these, and it is a curve made of short pieces
const BOOT = 0.25; // meters before and after a place that say which way it runs there. Kinks and curves come out soft

/** The place nearest to (x, z), looking straight down. */
export function nearestOn(r, x, z, out) {
  const last = r.count - 1;
  let from = 1;
  let to = last;
  let best = Infinity;
  if (last > MANY) {
    // Only the two pieces next to the nearest point can matter.
    let at = 0;
    for (let i = 0; i <= last; i++) {
      const dx = r.x[i] - x;
      const dz = r.z[i] - z;
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        at = i;
      }
    }
    from = Math.max(1, at);
    to = Math.min(last, at + 1);
    best = Infinity;
  }
  for (let i = from; i <= to; i++) {
    const ax = r.x[i - 1];
    const az = r.z[i - 1];
    const dx = r.x[i] - ax;
    const dz = r.z[i] - az;
    const long = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    const on = ((x - ax) * dx + (z - az) * dz) / long;
    const k = on < 0 ? 0 : on > long ? 1 : on / long;
    const ox = x - ax - dx * k;
    const oz = z - az - dz * k;
    const d = ox * ox + oz * oz;
    if (d >= best) continue;
    best = d;
    out.x = ax + dx * k;
    out.y = r.y[i - 1] + (r.y[i] - r.y[i - 1]) * k;
    out.z = az + dz * k;
    out.s = r.s[i - 1] + (r.s[i] - r.s[i - 1]) * k;
    out.t = ((z - az) * dx - (x - ax) * dz) / long;
    out.past = on < 0 && i === 1 ? on : on > long && i === last ? on - long : 0;
  }
  return out;
}

/** x, y and z of the place `s` meters along. Past both ends it goes straight on. */
export function placeAt(r, s, out) {
  const last = r.count - 1;
  let i = Math.min(last, Math.max(1, Math.ceil((s / r.length) * last)));
  while (i > 1 && s < r.s[i - 1]) i--;
  while (i < last && s > r.s[i]) i++;
  const k = (s - r.s[i - 1]) / (r.s[i] - r.s[i - 1] || 1e-6);
  return set(out, r.x[i - 1] + (r.x[i] - r.x[i - 1]) * k, r.y[i - 1] + (r.y[i] - r.y[i - 1]) * k, r.z[i - 1] + (r.z[i] - r.z[i - 1]) * k);
}

const _a = { x: 0, y: 0, z: 0 };
const _b = { x: 0, y: 0, z: 0 };

/** The unit arrow along the rail at `s`, for somebody who slides it forward (1) or from its end to its start (-1). */
export function wayAt(r, s, way, out) {
  placeAt(r, s - BOOT, _a);
  placeAt(r, s + BOOT, _b);
  const dx = _b.x - _a.x;
  const dy = _b.y - _a.y;
  const dz = _b.z - _a.z;
  const k = way / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6);
  return set(out, dx * k, dy * k, dz * k);
}

/** Which way is up for somebody standing on it: straight up, as far as the slope of the rail lets it. */
export function upOn(out, d) {
  const level = Math.sqrt(Math.max(1e-6, 1 - d.y * d.y));
  return set(out, (-d.x * d.y) / level, level, (-d.z * d.y) / level);
}
