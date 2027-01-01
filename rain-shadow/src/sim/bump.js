// Things that stand up in your way and that nobody rides: houses, ledges, the cut sides of a kicker. A step lower than your
// shins the skis ride up by themselves. Along a wall you scrape and keep going. Only straight into one you go down.

import { GROUND } from './legs.js';
import { addScaled, flatten, scale, vec } from './vec.js';
import * as W from './world.js';

const SHINS = 0.28; // meters: the tips of skis ride up onto anything lower than that. The same as for rails (railside.js)
const HURTS = { cruise: 4.6, session: 2.6, feet: 2.6 }; // m/s straight into it, as with trees (ride.js)
const ROUND = 16; // ways to look for where it is open
const NEAR = 0.35; // meters
const BOUNCES = 0.1;

const _n = vec();

/** Is there only a low step where the boots have just run into something, `y` is how high they were? Then they ride up it. */
export function lowStep(s, x, z, y) {
  const { v } = s;
  const k = 1 / (Math.hypot(v.x, v.z) || 1);
  let top = W.height(x, z);
  for (let far = 0.15; far < 0.5; far += 0.15) top = Math.max(top, W.height(x + v.x * k * far, z + v.z * k * far));
  return top - y < SHINS;
}

/** Which way is out of it? Written into _n: a level arrow away from everything that is higher than the slope you are on. */
function wayOut(s, x, z, y) {
  const { n, v } = s;
  const stands = s.mode === GROUND && n.y > 0.3;
  const fx = stands ? -n.x / n.y : 0; // how the slope rises
  const fz = stands ? -n.z / n.y : 0;
  _n.x = _n.y = _n.z = 0;
  for (let i = 0; i < ROUND; i++) {
    const dx = Math.cos((i * 2 * Math.PI) / ROUND) * NEAR;
    const dz = Math.sin((i * 2 * Math.PI) / ROUND) * NEAR;
    const way = W.height(x + dx, z + dz) > y + dx * fx + dz * fz + SHINS * 0.7 ? -1 : 1;
    _n.x += dx * way;
    _n.z += dz * way;
  }
  let l = Math.hypot(_n.x, _n.z);
  if (l < 0.1) {
    // In the middle of it. Back to where you came from.
    _n.x = -v.x;
    _n.z = -v.z;
    l = Math.hypot(v.x, v.z) || 1;
  }
  _n.x /= l;
  _n.z /= l;
}

/**
 * Something at (x, z) has touched a wall that is higher than `y` there. You are back where you were a moment ago and go on
 * along it. True if that was too hard for your legs.
 */
export function scrape(s, x, z, y, dt) {
  const { p, v, f } = s;
  wayOut(s, x, z, y);
  const into = -(v.x * _n.x + v.z * _n.z);
  p.x -= v.x * dt;
  p.y -= v.y * dt;
  p.z -= v.z * dt;
  if (into <= 0) {
    // In a corner no way is quite the right one. So slowly does it.
    addScaled(p, _n, 0.02);
    scale(v, 0.8);
    return false;
  }
  addScaled(v, _n, into * (1 + BOUNCES));
  addScaled(p, _n, 0.004);
  if (into > HURTS[s.help]) {
    s.met = W.standsAt(x, z, y); // for the line that says why (fall.js)
    return true;
  }
  // And the skis come round to go along it with you.
  const speed = Math.hypot(v.x, v.z);
  if (speed > 0.5) {
    const way = f.x * v.x + f.z * v.z < 0 ? -1 : 1;
    addScaled(f, v, (way * 0.15) / speed);
    flatten(f, s.n);
  }
  return false;
}
