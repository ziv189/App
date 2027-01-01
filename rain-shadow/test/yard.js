// A yard to try things in that are not on the map: quarter pipes, curved walls, chutes, cliffs, roofs, ponds, an airbag.
// It lies in the forest south of the park, where nobody builds, and only exists while a test is running.

import { makeKit } from '../src/sim/land/kit.js';
import { gx, gz } from '../src/sim/land/map.js';
import { ground, startOver } from '../src/sim/land/mountain.js';
import { arrow } from '../src/sim/land/frames.js';
import { makePad } from '../src/sim/hands.js';
import { Skier } from '../src/sim/skier.js';
import * as W from '../src/sim/world.js';

export const HZ = 240;
/** After new big jobs on the ground. */
export const again = startOver;
export const k = makeKit({ height: W.height, ground }, 'yard');

// Everything in the yard is skied to the west.
const WEST = 270;
k.level({ name: 'yard', x: 1400, z: 3800, faces: WEST, long: 260, wide: 150, blend: 30, groomed: true });
// A chute: 45 degrees for 90 m, and out onto the flat.
k.line({
  name: 'chute', x: 820, z: 3800, faces: WEST, half: 22, blend: 24, fit: false,
  draw: (p) => p.line(20, -6).arc(-45, 20).line(100).mark('foot').arc(-8, 45).line(60),
});
// The ground above and below a cliff: a shelf to roll in on, and 38 degrees to land on.
k.line({
  name: 'under the cliff', x: 1560, z: 3640, faces: WEST, half: 24, blend: 20, fit: false,
  draw: (p) => p.line(60, -8).arc(-38, 24).line(70).arc(-8, 50).line(50),
});
startOver();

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
export function ride({ at, speed = 0, faces = WEST, place = null, help = 'session', limit = 'real', seconds = 6, hands = null, watch = null, until = null }) {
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
