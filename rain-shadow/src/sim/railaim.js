// Coming down on a rail: which one a flight is heading for, and the last bit of aiming that brings the skis onto its line.
// What happens beside a rail is in railside.js.
//
// Good aim, not a magnet: throw.js flies ahead to see where the skis come down and asks here on the way, so the game knows
// early which rail you mean, and only bends the very end of the flight.

import { railsNear } from './land/rails.js';
import { makePlace, nearestOn, upOn, wayAt } from './railline.js';
import { clamp, set, vec } from './vec.js';

// How far beside it you may come down and still get on, in meters to each side. Skis that lie across it reach further
// than skis along it.
export const WIDTH = { cruise: 0.9, session: 0.5, feet: 0.27 };
const ACROSS = 0.25;
// Where a rail begins you pull your feet up. That is how close to it the middle of your body may be: 0.55 is a crouch.
export const LEAST = { cruise: 0.46, session: 0.52, feet: 0.57 };
// The widest angle between the way you go and the way it runs, as a cosine: 45, 38 and 32 degrees. Jumping over from one
// rail to another beside it you may come further across, because that is how it is done.
export const ALONG = { cruise: 0.707, session: 0.788, feet: 0.848 };
const JUMPED_OVER = 0.47;
export const RISING = 0.4; // m/s: a rail right under you while you are still going up is not for you

export const EARLY = 0.25; // seconds before touching that the aiming begins...
export const EARLIER = 0.18; // ...and this much sooner for every meter that you are off
export const MOST = 5.4; // m/s: a hand's width in a picture

const _d = vec();
const _now = makePlace();
const _was = makePlace();

export const away = (r, x, z, room) => x < r.x0 - room || x > r.x1 + room || z < r.z0 - room || z > r.z1 + room;

let over = null; // the rail that this look ahead has come over, high enough, and...
let under = null; // ...one that it ran into too low
let held = null; // the one the flight was heading for the last time somebody looked

/** Before a look ahead (throw.js): which rail is it this time? */
export function lookForRails(a) {
  held = a.rail;
  over = under = a.rail = null;
  a.fits = 9;
}

/**
 * Do the skis come down onto a rail in this step of a flight? `p` is the middle of the body at its end and `v` how fast it
 * goes. Returns which part of the step has passed by then, or -1, and writes down the place in the flight `a`.
 */
export function meetsRail(s, a, p, v, dt) {
  const list = railsNear(p.x, p.z);
  if (list === undefined) return -1;
  const wide = WIDTH[s.help] + (a.sideways ? ACROSS : 0);
  const most = a.beside ? JUMPED_OVER : ALONG[s.help];
  const level = Math.sqrt(v.x * v.x + v.z * v.z);
  let nearest = Infinity;
  let part = -1;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (r === a.leaves || r === under || away(r, p.x, p.z, 1.5)) continue;
    nearestOn(r, p.x, p.z, _now);
    const off = Math.abs(_now.t);
    if (_now.past !== 0 || off >= nearest || off > (wide + r.wide / 2) * (r === held ? 1.3 : 1)) continue;
    wayAt(r, _now.s, 1, _d);
    const up = Math.sqrt(Math.max(1e-6, 1 - _d.y * _d.y));
    const along = v.x * _d.x + v.z * _d.z;
    if (Math.abs(along) < most * level * up) continue;
    const high = (p.y - _now.y) * up; // the middle of the body over its top
    nearestOn(r, p.x - v.x * dt, p.z - v.z * dt, _was);
    if (_was.past !== 0) {
      // This is where it begins. Too low for the legs to fold over it, and it is in the way.
      if (high < LEAST[s.help] + 0.1 * off) {
        under = r;
        continue;
      }
      over = r;
      a.fits = Math.min(a.fits, high - 0.02);
    }
    if (v.y * up - (_d.y * along) / up > RISING) {
      if (over === r || held === r) a.fits = Math.min(a.fits, high - 0.02);
      continue;
    }
    if (high > a.stands) continue;
    // Coming down, and close enough. But never up onto it from beside and below.
    const before = (p.y - v.y * dt - _was.y) * up;
    if (before < a.stands - 0.01 && over !== r && held !== r) continue;
    const way = Math.abs(along) > 0.2 ? Math.sign(along) : _d.y < 0 ? 1 : -1;
    nearest = off;
    part = before > a.stands ? (before - a.stands) / (before - high) : 1;
    a.rail = r;
    a.railAt = _now.s;
    a.railWay = way;
    a.miss = _now.t * way;
    set(a.aim, _now.x, _now.y, _now.z);
    upOn(a.spotN, _d);
    const speed = Math.max(1, (along + v.y * _d.y) * way) * way;
    set(a.spotV, _d.x * speed, _d.y * speed, _d.z * speed);
  }
  return part;
}

/**
 * The end of a flight onto a rail: an even curve that is over its line, and runs along it, just as the skis touch. What is
 * left of a real jump to the side goes on into your balance.
 */
export function aimAtRail(s, a, dt) {
  const left = Math.max(0.01, a.lands - s.airTime);
  if (left > EARLY + EARLIER * Math.min(1.2, Math.abs(a.miss))) return;
  const { p, v } = s;
  wayAt(a.rail, a.railAt, a.railWay, _d);
  // One meter to the right of the way it runs there.
  const level = Math.hypot(_d.x, _d.z) || 1;
  const x = -_d.z / level;
  const z = _d.x / level;
  const drifts = v.x * x + v.z * z;
  const by = curve((p.x - a.aim.x) * x + (p.z - a.aim.z) * z, drifts, drifts - clamp(drifts, -2, 2), left) * dt;
  const most = Math.max(MOST, Math.abs(drifts));
  const change = clamp(drifts + by, -most, most) - drifts;
  v.x += x * change;
  v.z += z * change;
}

/**
 * The push, in m/s², that brings you onto a line in the softest way there is: `off` meters beside it and drifting at
 * `drifts` now, on it in `left` seconds, and then still drifting at `ends`.
 */
export const curve = (off, drifts, ends, left) => -(6 * off + (4 * drifts + 2 * ends) * left) / (left * left);
