// The snow under a hand, a ski or a head. The jump is cut square and taller than you (p.11), so what stands up
// beside you is a wall and nothing to be lifted onto.

import * as W from '../../sim/world.js';

let here = 0;
let on = null;

export const standAt = (s) => {
  here = W.height(s.p.x, s.p.z);
  on = s;
};

export function snowAt(x, z) {
  const h = W.height(x, z);
  return h > here + 1 ? here : h;
}

/**
 * Under a ski or a glove while you are on the ground. Snow you can ride never curves up by more than a hand's width
 * within the length of a ski. Whatever does is the foot of a wall, and what touches one is not lifted onto it.
 */
export function rideableAt(x, z) {
  const { base, n } = on;
  const dx = x - base.x;
  const dz = z - base.z;
  const level = base.y - (n.x * dx + n.z * dz) / n.y;
  return Math.min(W.height(x, z), level + 0.08 + 0.12 * Math.sqrt(dx * dx + dz * dz));
}
