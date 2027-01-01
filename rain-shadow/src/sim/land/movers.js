// Things that move by themselves and can be skied on, under, over and into: the plow on the main road, wagons being
// shunted, the train (trains.js). Where they are depends only on the clock, and the clock is the skier's own, so the same
// run meets them in the same place again.
//
// For everybody else a mover is a piece like any other (pieces.js): a block that stands somewhere else a moment later.

import { curve, stretch } from './frames.js';
import { ground } from './mountain.js';
import { add } from './pieces.js';
import { SURFACES } from '../numbers.js';

export const movers = [];
/** `on` turns true when everything is built. Before that nobody may build on a roof that will be gone in a moment. */
export const clock = { t: 0, on: false };

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/**
 * When it is where: it goes `run` meters in `takes` seconds, waits, goes back, and rests. Writes how far it is from its
 * first place (`s`), how fast it goes (`v`) and whether it is on its way back into `out`. With `gently` it needs so many
 * seconds to get up to speed and to stop, and drives evenly in between. Without, it only ever speeds up and slows down.
 */
export function timetable({ run, takes, wait, rest = wait, start = 0, gently = 0 }) {
  const round = 2 * takes + wait + rest;
  const top = run / (takes - gently);
  return (t, out) => {
    const u = ((((t / round + start) % 1) + 1) % 1) * round;
    const there = u < takes + wait;
    const at = Math.min(takes, there ? u : u - takes - wait);
    let s;
    let v;
    if (gently === 0) {
      const k = at / takes;
      s = run * smooth(k);
      v = (run * 6 * k * (1 - k)) / takes;
    } else if (at < gently) {
      v = (top * at) / gently;
      s = (v * at) / 2;
    } else if (at < takes - gently) {
      v = top;
      s = top * (at - gently / 2);
    } else {
      v = (top * (takes - at)) / gently;
      s = run - (v * (takes - at)) / 2;
    }
    out.s = there ? s : run - s;
    out.v = there ? v : -v;
    out.back = !there;
  };
}

/**
 * `path` are map points. It travels from its first to its last point in `takes` seconds, rests for `wait` seconds, and
 * goes back the same way (`back: 'turn'` turns it round first, 'reverse' lets it roll backward). `start` is where in
 * that round it is at the beginning, 0 to 1. `look` tells the picture what it is: 'plow', 'wagon', 'coach', 'engine'.
 *
 * On rails it gets a `track` instead (trains.js), which has its own heights, and a `plan`, the timetable it shares with
 * everything it is coupled to. `along` is how many meters along the track it stands at the beginning. `leads` is where
 * you come out if you ride on its roof past the place `mouth` meters along the track, into the tunnel.
 */
export function mover({ name, path, track = null, plan = null, long, wide, high, takes, wait = 10, back = 'reverse', start = 0, along = 0, made = 'tin', look = 'wagon', leads = null, mouth = 0 }) {
  const c = track || curve(path, 2);
  const when = plan || timetable({ run: c.length - 0.01, takes, wait, start });
  const now = { s: 0, v: 0, back: false };
  const a = { x: 0, y: 0, z: 0 };
  const b = { x: 0, y: 0, z: 0 };

  /** The place `s` meters along, into `out`. */
  function place(s, out) {
    const q = Math.min(c.count - 1.001, Math.max(0, s / c.step));
    const i = Math.floor(q);
    const r = q - i;
    out.x = c.x[i] + (c.x[i + 1] - c.x[i]) * r;
    out.z = c.z[i] + (c.z[i + 1] - c.z[i]) * r;
    out.y = track ? c.y[i] + (c.y[i + 1] - c.y[i]) * r : ground(out.x, out.z);
    return i;
  }

  const m = {
    name, long, wide, high, look, leads, mouth,
    holds: 0.25, catches: 0.45, // how steep it may be, as a sine, and how fast you may slip over it, in m/s, and still stand
    follow: null, // only belts bend under you (belts.js)
    x: 0, y: 0, z: 0, fx: 1, fz: 0, rise: 0, // now: the middle of its foot, which way it faces, and how much it climbs for every meter that way
    vx: 0, vy: 0, vz: 0, s: 0, v: 0, // how fast it goes, and how far along it is
    at: NaN,
    over: false, // whether its roof was the highest thing at the last place somebody asked for
    /** Put it where it is at this moment. */
    move(t) {
      if (m.at === t) return m;
      m.at = t;
      when(t, now);
      m.s = along + now.s;
      m.v = now.v;
      if (track) {
        // It stands on two pairs of wheels, and they know which way it runs and climbs.
        const wheels = long * 0.34;
        place(m.s - wheels, a);
        place(m.s + wheels, b);
        const level = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        m.x = (a.x + b.x) / 2;
        m.y = (a.y + b.y) / 2;
        m.z = (a.z + b.z) / 2;
        m.fx = (b.x - a.x) / level;
        m.fz = (b.z - a.z) / level;
        m.rise = (b.y - a.y) / level;
      } else {
        const i = place(m.s, m);
        const way = back === 'turn' && now.back ? -1 : 1;
        m.fx = c.fx[i] * way;
        m.fz = c.fz[i] * way;
        m.v *= way;
      }
      m.vx = m.fx * m.v;
      m.vy = m.rise * m.v;
      m.vz = m.fz * m.v;
      return m;
    },
    /** Is this point over it, `room` meters around it included? */
    covers(x, z, room = 0) {
      const dx = x - m.x;
      const dz = z - m.z;
      return Math.abs(dx * m.fx + dz * m.fz) <= long / 2 + room && Math.abs(dz * m.fx - dx * m.fz) <= wide / 2 + room;
    },
    /** How high its roof is over this point. */
    roof: (x, z) => m.y + high + m.rise * ((x - m.x) * m.fx + (z - m.z) * m.fz),
  };
  m.move(0);
  movers.push(m);
  const reach = Math.hypot(long, wide) / 2 + 1;
  const piece = {
    name, kind: 'mover', mover: m, net: { special: 'mover' },
    x0: Math.min(...c.x) - reach, z0: Math.min(...c.z) - reach, x1: Math.max(...c.x) + reach, z1: Math.max(...c.z) + reach,
    at(x, z, y) {
      if (!clock.on) return y;
      m.move(clock.t);
      if (!m.covers(x, z)) return y;
      // In the tunnel the hill is over it, and that is what you stand on up there.
      const roof = m.roof(x, z);
      m.over = roof > y;
      return m.over ? roof : y;
    },
    made(x, z) {
      if (!clock.on) return null;
      m.move(clock.t);
      return m.over && m.covers(x, z) ? SURFACES[made] : null;
    },
    /** Only where it ever comes by. */
    part: (box) => (stretch(c, box, reach) ? piece : null),
  };
  add(piece);
  return m;
}
