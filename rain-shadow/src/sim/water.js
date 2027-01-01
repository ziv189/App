// Water (p.43, p.50): "Hit it above 45 km/h and you plane across. Below that, you swim."
//
// Skis that are fast enough ride on it like a flat stone, and then there is almost nothing that slows you down. Anybody else
// goes under before they have understood it. Once you are up on it, it carries you a good deal slower than it takes to get there.

import { DOWN } from './legs.js';
import { fall } from './tumble.js';
import { scale } from './vec.js';
import * as W from './world.js';

export const PLANES = 12.5; // m/s: 45 km/h
const HOLDS = 7.5; // m/s
const RUBS = 0.15; // m/s² that it slows you down ("almost none", p.50)
const UNDER = 0.32; // seconds from the surface to your belt
const PULLS = 3.2; // how much of your speed it takes every second on the way down
const CALM = 2.6; // and when you are in it up to your neck
const SWIMS = 0.35; // meters that the middle of you floats under the surface

/** Once every step on the ground. True if you have just gone under. */
export function overWater(s, dt) {
  if (s.surface.kind !== 'water') {
    s.wet = 0;
    return false;
  }
  if (s.wet === 0 || (s.tick & 15) === 0) {
    if (!W.deep(s.base.x, s.base.z)) {
      s.wet = 0; // a creek is a splash, and you are across
      return false;
    }
  }
  if (s.wet === 0) {
    s.wet = 1e-3;
    s.planes = s.speed >= PLANES;
    s.had = s.speed;
    s.on('splash', s.speed, s.planes ? 1 : 0);
  }
  if (s.planes) {
    if (s.speed > HOLDS) return false;
    s.planes = false;
    s.had = s.speed;
  }
  s.wet += dt / UNDER;
  scale(s.v, 1 - PULLS * dt);
  if (s.wet < 1) return false;
  fall(s, 'water');
  return true;
}

/** Up on the water nothing brakes: what snow.js says about it only turns you, in wide bends. */
export function glide(s, out) {
  if (!s.planes || s.wet === 0) return;
  const { v } = s;
  const k = (out.x * v.x + out.y * v.y + out.z * v.z) / Math.max(1, v.x * v.x + v.y * v.y + v.z * v.z);
  const back = k < 0 ? k + RUBS / Math.max(1, s.speed) : 0;
  if (back >= 0) return;
  out.x -= v.x * back;
  out.y -= v.y * back;
  out.z -= v.z * back;
}

/** Somebody has fallen in, whatever the reason. Down they go, and bob up again. True if there is water here. */
export function swim(s, g, dt) {
  if (s.mode !== DOWN || g.surface.kind !== 'water') return false;
  const { p, v, tumble } = s;
  const up = g.y - SWIMS - p.y; // + is too deep
  if (up < 0) return p.y < g.y + 0.3; // still on the way down
  const k = Math.exp(-CALM * dt);
  v.x *= k;
  v.z *= k;
  v.y = v.y * Math.exp(-2 * CALM * dt) + (9.81 + up * 9) * dt;
  tumble.x *= k;
  tumble.y *= k;
  tumble.z *= k;
  return true;
}
