// Belts that still run (p.31, p.43): a strip that moves under your skis. Stand on it and it takes you along, up the hill if
// that is where it goes. Come onto it fast and it is only a piece of smooth steel.
//
// For everybody else a belt is a piece (pieces.js). Who stands on it has it `under` them, like the roof of a wagon (movers.js).

import { frame, way } from './frames.js';
import { mapX, mapZ } from './map.js';
import { add } from './pieces.js';
import { SURFACES } from '../numbers.js';

const KEEPS = 1.7; // m/s: slower than that over the belt, and it has you

/**
 * `from` and `to` are map points, and it runs from the first to the second at `speed` m/s. `top(s)` is how high it lies `s`
 * meters along, in the game's own heights. Without that it lies on whatever stands there.
 */
export function belt({ name, from, to, wide = 1, speed = 2, top = null, made = 'steel' }) {
  const f = frame(...from, way(...from, ...to));
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const on = (x, z) => {
    const s = f.s(x, z);
    return s >= 0 && s <= long && Math.abs(f.t(x, z)) <= wide / 2;
  };
  const b = {
    name, look: 'belt', long, wide, leads: null,
    vx: 0, vy: 0, vz: 0, v: speed,
    catches: KEEPS, holds: 0.86,
    /** The belt bends with what it lies on, so it goes the way the ground goes where you stand. `n` is where that faces. */
    follow(n) {
      const rise = -(n.x * f.fx + n.z * f.fz) / n.y;
      const k = speed / Math.hypot(1, rise);
      b.vx = f.fx * k;
      b.vy = rise * k;
      b.vz = f.fz * k;
    },
  };
  const xs = [f.px(0, -wide), f.px(0, wide), f.px(long, -wide), f.px(long, wide)];
  const zs = [f.pz(0, -wide), f.pz(0, wide), f.pz(long, -wide), f.pz(long, wide)];
  const surface = SURFACES[made];
  add({
    name, kind: 'belt', mover: b, trees: true, net: { special: 'belt' },
    x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs),
    at: (x, z, y) => (top !== null && on(x, z) ? Math.max(y, top(f.s(x, z))) : y),
    made: (x, z) => (on(x, z) ? surface : null),
  });
  /** The map point `s` meters along and `t` to the right. */
  b.point = (s, t = 0) => ({ x: mapX(f.px(s, t)), z: mapZ(f.pz(s, t)) });
  return b;
}
