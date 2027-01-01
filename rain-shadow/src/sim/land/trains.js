// Railways (p.31, p.43): tracks over map points, as level as steel can be, and the trains that run on them. A track goes on
// into the mountain behind the mouth of its tunnel. Nobody sees that part, but it is where a train is when it isn't here.

import { arrow, curve } from './frames.js';
import { mapX, mapZ } from './map.js';
import { mover, timetable } from './movers.js';
import { tracks } from './things.js';

const LEGS = 4; // points of 2 m from one pair of steel legs to the next, where a track crosses a hollow
const BED = 0.05; // meters from the ground to the foot of the rails

/** How high the steel lies over this ground: on the highest places, and it bridges what is between them. */
function level(ground) {
  const bridged = ground.map((own, i) => {
    let most = own;
    for (let a = 1; a < 26; a++) {
      const b = Math.min(a, 25);
      if (i - a < 0 || i + b >= ground.length) break;
      most = Math.max(most, (ground[i - a] + ground[i + b]) / 2 - 0.0016 * a * a);
    }
    return most;
  });
  return bridged.map((own, i) => {
    let sum = 0;
    let all = 0;
    for (let a = -8; a <= 8; a++) {
      if (bridged[i + a] === undefined) continue;
      sum += bridged[i + a] * (9 - Math.abs(a));
      all += 9 - Math.abs(a);
    }
    return Math.max(sum / all, own - 0.3, ground[i]) + BED;
  });
}

/**
 * Lay a track along map points. With a `tunnel` of so many meters its first point is the mouth, and it goes on into the hill
 * the way `into` says. What comes back is a path with heights for runTrain(): { x, y, z, fx, fz, count, step, length, mouth }.
 */
export function layTrack(k, { name, path, tunnel = 0, into = 0 }) {
  const c = curve(path, 2);
  const ground = c.x.map((x, i) => k.sea(mapX(x), mapZ(c.z[i])) - 2260);
  const y = level(ground);
  tracks.push({ name, x: c.x, y, z: c.z, fx: c.fx, fz: c.fz });
  k.clear({ path, half: 4 });
  for (let i = LEGS; i < c.count - LEGS; i += LEGS) {
    if (y[i] - ground[i] < 0.9) continue;
    for (const side of [-1, 1]) {
      const x = mapX(c.x[i] - c.fz[i] * side * 1.15);
      const z = mapZ(c.z[i] + c.fx[i] * side * 1.15);
      const tall = y[i] - 0.35 - (k.sea(x, z) - 2260);
      if (tall > 0.3) k.post({ name: 'bridge', x, z, high: tall, trunk: 0.14, tone: 'steel' });
    }
  }

  // Into the hill it soon runs level.
  const more = Math.ceil(tunnel / c.step);
  const [dx, dz] = arrow(into);
  const t = { x: [...c.x], y: [...y], z: [...c.z], fx: [...c.fx], fz: [...c.fz], step: c.step, mouth: more * c.step };
  let climbs = y[0] - y[1];
  for (let i = 0; i < more; i++) {
    climbs *= 0.75;
    t.x.unshift(t.x[0] + dx * c.step);
    t.z.unshift(t.z[0] + dz * c.step);
    t.y.unshift(t.y[0] + climbs);
    t.fx.unshift(-dx);
    t.fz.unshift(-dz);
  }
  t.count = t.x.length;
  t.length = (t.count - 1) * c.step;
  return t;
}

/** Wagons and engines, in meters. */
export const CARS = {
  engine: { look: 'engine', long: 7.8, wide: 2.7, high: 3.5 },
  coach: { look: 'coach', long: 9.8, wide: 2.7, high: 3.5 },
  wagon: { look: 'wagon', long: 11, wide: 3.2, high: 3.2 },
};

/**
 * A train of `cars` (names from CARS), the first one being the one nearest to the end of the track. It goes from where that
 * one's buffers are `from` meters along the track to where they are `to` meters along, at `top` m/s, waits there, goes back and
 * rests. It takes `gently` seconds to get up to speed and to stop. `start` is how many seconds of that are over when the
 * clock begins. `leads` is where its roof takes you through the tunnel (traffic.js).
 */
export function runTrain({ name, track, cars, gap = 1, from, to, top, gently = 8, wait, rest = wait, start = 0, leads = null }) {
  const run = to - from;
  const takes = run / top + gently;
  const plan = timetable({ run, takes, wait, rest, gently, start: start / (2 * takes + wait + rest) });
  let s = from;
  return cars.map((kind) => {
    const car = CARS[kind];
    const along = s - car.long / 2;
    s -= car.long + gap;
    return mover({ name, track, plan, along, leads, mouth: track.mouth, ...car });
  });
}

/** How long a train is, buffer to buffer. */
export const longOf = (cars, gap = 1) => cars.reduce((sum, kind) => sum + CARS[kind].long + gap, -gap);
