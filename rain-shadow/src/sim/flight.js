// A flight on paper: a body that leaves here with this speed, and where its skis come down. Quick enough to try twenty of
// them in the moment you leave a lip. care.js asks it for what comes next on the way down a hill, rush.js for how to
// throw you off a jump in flow. The real flight is in air.js, and forecast() in throw.js watches over that one.

import { DRAG_STANDING, GRAVITY } from './numbers.js';
import * as W from './world.js';

const STEP = 1 / 40; // seconds
const LONG = 0.97; // meters from the skis to your middle as you come down (throw.js)
const MOST = 7; // seconds

const _g = W.makeSample();

/** How the last one ended: after how long, where the boots are, how hard it was as a drop onto flat ground, and onto what. */
export const flown = { time: 0, x: 0, z: 0, drop: 0, takes: 0, speed: 0, up: 0 };

/** From the middle of the body at (x, y, z), `speed` m/s over the ground along (ux, uz) and `up` m/s up. */
export function fly(x, y, z, ux, uz, speed, up) {
  let t = 0;
  flown.drop = 0;
  flown.takes = 1;
  let high = false; // well over the ground there is no need to look at it all the time
  for (let i = 0; t < MOST; i++) {
    t += STEP;
    x += ux * speed * STEP;
    z += uz * speed * STEP;
    up -= GRAVITY * STEP;
    y += up * STEP;
    const slows = 1 - DRAG_STANDING * Math.hypot(speed, up) * STEP;
    speed *= slows;
    up *= slows;
    if (high && (i & 3) !== 0) continue;
    const over = y - W.height(x, z);
    high = over > 2 * LONG + 4 * STEP * (speed + Math.abs(up));
    if (over > 2 * LONG) continue;
    W.sample(x, z, _g);
    const hit = -(ux * speed * _g.nx + up * _g.ny + uz * speed * _g.nz);
    if (hit < 0 || (y - _g.y) * _g.ny > LONG || t < 0.1) continue;
    flown.drop = (hit * hit) / (2 * GRAVITY);
    flown.takes = _g.surface.absorbs;
    break;
  }
  flown.time = t;
  flown.x = x - _g.nx * LONG;
  flown.z = z - _g.nz * LONG;
  flown.speed = speed;
  flown.up = up;
  return flown;
}
