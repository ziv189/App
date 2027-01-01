// Things that move by themselves and can be skied on, under, over and into: the plow on the main road, wagons being
// shunted, the train. Where they are depends only on the clock, and the clock is the skier's own, so the same run meets
// them in the same place again.
//
// For everybody else a mover is a piece like any other (pieces.js): a block that stands somewhere else a moment later.

import { curve } from './frames.js';
import { ground } from './mountain.js';
import { add } from './pieces.js';
import { SURFACES } from '../numbers.js';

export const movers = [];
export const clock = { t: 0 };

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/**
 * `path` are map points. It travels from its first to its last point in `takes` seconds, rests for `wait` seconds, and
 * goes back the same way (`back: 'turn'` turns it round first, 'reverse' lets it roll backward). `start` is where in
 * that round it is at the beginning, 0 to 1. `along` shifts it forward on its path, for the wagons behind each other.
 * `look` tells the picture what it is: 'plow', 'wagon', 'engine'.
 */
export function mover({ name, path, long, wide, high, takes, wait = 10, back = 'reverse', start = 0, along = 0, made = 'tin', look = 'wagon' }) {
  const c = curve(path, 2);
  const run = c.length - Math.abs(along) - 0.01;
  const round = 2 * (takes + wait);
  const m = {
    name, long, wide, high, look,
    x: 0, y: 0, z: 0, fx: 1, fz: 0, vx: 0, vz: 0, // now: the middle of its foot, which way it faces, how fast it goes
    at: NaN,
    /** Put it where it is at this moment. */
    move(t) {
      if (m.at === t) return m;
      m.at = t;
      const u = (((t / round + start) % 1) + 1) % 1 * round;
      const there = u < takes + wait;
      const k = Math.min(1, (there ? u : u - takes - wait) / takes);
      // It starts and stops gently, like anything heavy.
      const s = along + run * (there ? smooth(k) : 1 - smooth(k));
      const v = k < 1 ? ((run * 6 * k * (1 - k)) / takes) * (there ? 1 : -1) : 0;
      const q = Math.min(c.count - 1.001, Math.max(0, s / c.step));
      const i = Math.floor(q);
      const r = q - i;
      m.x = c.x[i] + (c.x[i + 1] - c.x[i]) * r;
      m.z = c.z[i] + (c.z[i + 1] - c.z[i]) * r;
      const way = back === 'turn' && !there ? -1 : 1;
      m.fx = c.fx[i] * way;
      m.fz = c.fz[i] * way;
      m.vx = c.fx[i] * v;
      m.vz = c.fz[i] * v;
      m.y = ground(m.x, m.z);
      return m;
    },
    /** Is this point over it, `room` meters around it included? */
    covers(x, z, room = 0) {
      const dx = x - m.x;
      const dz = z - m.z;
      return Math.abs(dx * m.fx + dz * m.fz) <= long / 2 + room && Math.abs(dz * m.fx - dx * m.fz) <= wide / 2 + room;
    },
  };
  m.move(0);
  movers.push(m);
  const reach = Math.hypot(long, wide) / 2 + 1;
  add({
    name, kind: 'mover', mover: m, net: { special: 'mover' },
    x0: Math.min(...c.x) - reach, z0: Math.min(...c.z) - reach, x1: Math.max(...c.x) + reach, z1: Math.max(...c.z) + reach,
    at(x, z, y) {
      m.move(clock.t);
      return m.covers(x, z) ? Math.max(y, m.y + high) : y;
    },
    made(x, z) {
      m.move(clock.t);
      return m.covers(x, z) ? SURFACES[made] : null;
    },
  });
  return m;
}
