// Coming down on a rail: which one a flight is heading for, and the last bit of aiming that brings the skis onto its line.
// What happens beside a rail is in railside.js.
//
// Good aim, not a magnet: throw.js flies ahead to see where the skis come down and asks here on the way, so the game knows
// early which rail you mean, and only bends the very end of the flight.

import { railsNear } from './land/rails.js';
import { HELP } from './numbers.js';
import { makePlace, nearestOn, upOn, wayAt } from './railline.js';
import { forecast } from './throw.js';
import { clamp, set, vec } from './vec.js';

// How far beside it you may come down and still get on, in meters to each side. Skis that lie across it reach further
// than skis along it.
export const WIDTH = { cruise: 1.2, session: 0.5, feet: 0.27 };
const ACROSS = 0.25;
// Where a rail begins you pull your feet up. That is how close to it the middle of your body may be: 0.55 is a crouch.
export const LEAST = { cruise: 0.46, session: 0.52, feet: 0.57 };
// The widest angle between the way you go and the way it runs, as a cosine: 45, 38 and 32 degrees. Jumping over from one
// rail to another beside it you may come further across, because that is how it is done.
export const ALONG = { cruise: 0.707, session: 0.788, feet: 0.848 };
const JUMPED_OVER = 0.47;
export const RISING = 0.4; // m/s: a rail right under you while you are still going up is not for you

export const EARLY = 0.25; // seconds before touching that the aiming begins...
export const EARLIER = { cruise: 0.3, session: 0.18, feet: 0.18 }; // ...and this much sooner for every meter that you are off
export const MOST = 5.4; // m/s: a hand's width in a picture
const HARDEST = 60; // m/s²: feet can't be pulled to the side any harder than that

const ITS_OWN = 3.5; // meters from a lip to where the rail begins: then that kicker was built for it
const SOAKED = 2.4; // m/s: as much of the kick of a lip as bent knees can take out...
const PART = 0.3; // ...looking for it in steps of this

const _d = vec();
const _now = makePlace();
const _was = makePlace();

export const away = (r, x, z, room) => x < r.x0 - room || x > r.x1 + room || z < r.z0 - room || z > r.z1 + room;

/** A rail that has just run into the snow under you doesn't take you back at once, or you would get on and off ten times. */
export const underSnow = (s, r) => r === s.slide.buried && s.time - s.slide.buriedAt < 0.3;

let over = null; // the rail that this look ahead has come over, high enough, and...
let under = null; // ...one that it ran into too low
let held = null; // the one the flight was heading for the last time somebody looked
let only = null; // and if your feet are on their way to it already, no other one counts

/** Before a look ahead (throw.js): which rail is it this time? `again` after the one you were reaching for got lost. */
export function lookForRails(a, again = false) {
  held = again ? null : a.rail;
  only = a.reaching ? held : null;
  over = under = a.rail = null;
  a.fits = 9;
}

/** Was that look ahead only for one rail, and the flight doesn't get there any more? Then look again, for all of them. */
export const lostIt = (a) => only !== null && a.rail === null;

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
    if (r === a.leaves || r === under || underSnow(s, r) || (only !== null && r !== only) || away(r, p.x, p.z, 1.5)) continue;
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
 * left of a real jump to the side goes on into your balance. It bends the flight and never brakes it.
 */
export function aimAtRail(s, a, dt) {
  const left = Math.max(0.01, a.lands - s.airTime);
  if (left > EARLY + EARLIER[s.help] * Math.min(1.2, Math.abs(a.miss))) return;
  a.reaching = true;
  const { p, v } = s;
  wayAt(a.rail, a.railAt, a.railWay, _d);
  // One meter to the right of the way it runs there.
  const level = Math.hypot(_d.x, _d.z) || 1;
  const x = -_d.z / level;
  const z = _d.x / level;
  const drifts = v.x * x + v.z * z;
  const by = clamp(curve((p.x - a.aim.x) * x + (p.z - a.aim.z) * z, drifts, drifts - clamp(drifts, -2, 2), left), -HARDEST, HARDEST) * dt;
  const most = Math.max(MOST, Math.abs(drifts));
  const change = clamp(drifts + by, -most, most) - drifts;
  const before = Math.hypot(v.x, v.z);
  const vx = v.x + x * change;
  const vz = v.z + z * change;
  const k = before / (Math.hypot(vx, vz) || 1);
  a.lentX += vx * k - v.x;
  a.lentZ += vz * k - v.z;
  v.x = vx * k;
  v.z = vz * k;
}

/** The rail that begins right behind the lip you are leaving, and runs the way you go, or null. */
function itsOwn(s) {
  const { base, v } = s;
  const speed = Math.hypot(v.x, v.z) || 1;
  const fx = v.x / speed;
  const fz = v.z / speed;
  const list = railsNear(base.x + fx * 2, base.z + fz * 2) || railsNear(base.x, base.z);
  let best = WIDTH.cruise;
  let found = null;
  if (list !== undefined) for (let i = 0; i < list.length; i++) {
    const r = list[i];
    for (let way = 1; way >= -1; way -= 2) {
      const at = way > 0 ? 0 : r.count - 1;
      const dx = r.x[at] - base.x;
      const dz = r.z[at] - base.z;
      const ahead = dx * fx + dz * fz;
      const aside = Math.abs(dz * fx - dx * fz);
      if (ahead < -0.3 || ahead > ITS_OWN || aside >= best) continue;
      wayAt(r, r.s[at], way, _d);
      if (_d.x * fx + _d.z * fz < ALONG.cruise * Math.hypot(_d.x, _d.z)) continue;
      best = aside;
      found = r;
    }
  }
  return found;
}

/**
 * A kicker throws you just as far with a rail behind it as without, and then you would fly over half of it. So the legs soak
 * up the lip, as everybody's do who rides at steel: just enough to touch down where it begins. Pop, and you get your air, only
 * on Cruise no more of it than leaves you most of the rail. Called in the moment you leave the snow.
 */
export function softLip(s, a) {
  const { popped } = a;
  if (HELP[s.help].landing === 0 || s.primed || (popped && s.help !== 'cruise') || s.v.y < -3) return;
  if (Math.abs(a.throw.wind) > 0.12 || a.throw.x !== 0 || a.throw.y !== 0 || a.plant !== 0 || a.butter !== 0) return; // that needs the air
  const r = itsOwn(s);
  if (r === null) return;
  const enough = popped ? Math.max(2.5, 0.3 * r.length) : Math.max(1, 0.08 * r.length);
  const before = s.v.y;
  let good = a.rail === r ? before : NaN; // with this much of a kick left you still get onto it
  while (a.rail !== r || (a.railWay > 0 ? a.railAt : r.length - a.railAt) > enough) {
    if (before - s.v.y > SOAKED || (a.rail !== r && good === s.v.y + PART)) break; // any lower and its end would be in the way
    s.v.y -= PART;
    forecast(s, a);
    if (a.rail === r) good = s.v.y;
  }
  if (a.rail === r) return;
  s.v.y = Number.isNaN(good) ? before : good;
  a.rail = Number.isNaN(good) ? null : r;
  forecast(s, a);
}

/** It won't be that rail after all. Give back what the reaching has added, before the skis touch, or you would land sideways. */
export function giveBack(s, a, dt) {
  a.reaching = false;
  if (a.lentX === 0 && a.lentZ === 0) return;
  const part = Math.min(1, (1.3 * dt) / Math.max(dt, a.lands - s.airTime - 0.02));
  s.v.x -= a.lentX * part;
  s.v.z -= a.lentZ * part;
  a.lentX *= 1 - part;
  a.lentZ *= 1 - part;
}

/**
 * The push, in m/s², that brings you onto a line in the softest way there is: `off` meters beside it and drifting at
 * `drifts` now, on it in `left` seconds, and then still drifting at `ends`.
 */
export const curve = (off, drifts, ends, left) => -(6 * off + (4 * drifts + 2 * ends) * left) / (left * left);
