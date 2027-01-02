// A skier on a flat yard, and hands to try things with: 240 steps a second, and everything that was told.

import { gx, gz } from '../src/sim/land/map.js';
import { arrow } from '../src/sim/land/frames.js';
import { makePad } from '../src/sim/hands.js';
import { Skier } from '../src/sim/skier.js';
import { TOP } from './meadow.js';

export const HZ = 240;
const WEST = 270;

/** Start at a map point, rolling. */
export function put(s, X, Z, speed, faces = WEST) {
  const [fx, fz] = arrow(faces);
  s.stand(gx(X), gz(Z), fx, fz);
  s.roll(s.f.x * speed, s.f.y * speed, s.f.z * speed);
  s.time += 1; // as if you had been riding for a while
  const m = s.marker;
  Object.assign(m, { x: s.base.x, y: s.base.y, z: s.base.z, fx: s.f.x, fz: s.f.z, rolling: true, vx: s.v.x, vy: s.v.y, vz: s.v.z, set: true });
  return s;
}

/**
 * Ride for some seconds. `hands(pad, s, t)` fills an empty pad before every step, `watch(s, t)` looks at what came of it.
 * Returns the skier and everything that was told.
 */
export function ride({ at = TOP, speed = 0, faces = WEST, place = null, help = 'session', limit = 'real', seconds = 6, hands = null, watch = null, until = null }) {
  const s = new Skier();
  s.help = help;
  s.limit = limit;
  const told = [];
  let t = 0;
  s.on = (type, a, b, c) => told.push({ t, type, a, b, c, why: s.why, x: s.p.x, y: s.p.y, z: s.p.z, speed: s.speed, air: s.last.air });
  if (place) s.goTo(place, true);
  else put(s, at[0], at[1], speed, faces);
  told.length = 0;
  const pad = makePad();
  for (let i = 0; i < seconds * HZ; i++) {
    t = i / HZ;
    for (const key in pad) pad[key] = 0;
    hands?.(pad, s, t);
    s.step(pad);
    watch?.(s, t);
    if (until?.(s, t, told)) break;
  }
  return { s, told, seconds: t, heard: (type) => told.filter((e) => e.type === type) };
}
