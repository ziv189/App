// The snow under a hand, a ski or a head. The jump is cut square and taller than you (p.11), so what stands up
// beside you is a wall and nothing to be lifted onto.

import * as W from '../../sim/world.js';

let here = 0;

export const standAt = (s) => {
  here = W.height(s.p.x, s.p.z);
};

export function snowAt(x, z) {
  const h = W.height(x, z);
  return h > here + 1 ? here : h;
}
