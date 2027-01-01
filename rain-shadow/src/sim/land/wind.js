// The wind at Loudmouth (p.38): "Gusts reach 90 km/h. Jump into a gust and it holds you up." It comes over the pass from
// the west in long breaths. On your skis you feel a push in the back, in the air it carries you.

import { gx, gz } from './map.js';

const AT = { x: gx(3230), z: gz(1000), long: 330, wide: 190 };
const BREATH = 11; // seconds from one gust to the next, more or less

/** How hard it blows here and now: 0 nothing, 1 as hard as it gets. */
export function gust(x, z, t) {
  const dx = (x - AT.x) / AT.long;
  const dz = (z - AT.z) / AT.wide;
  const d = dx * dx + dz * dz;
  if (d >= 1) return 0;
  const k = 1 - d;
  const wave = Math.sin((t / BREATH) * 2 * Math.PI + 0.7 * Math.sin(t / 7.3)) * 0.5 + 0.5;
  return k * k * (3 - 2 * k) * (0.14 + 0.86 * wave * wave * (3 - 2 * wave));
}

export const PUSH = 1.3; // m/s² in the back on the ground...
export const CARRY = 4.2; // ...in the air to the east...
export const LIFT = 5.2; // ...and up
