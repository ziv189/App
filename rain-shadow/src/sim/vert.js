// Up over the edge of a wall and back down the same wall (p.36: "Get 5 m above the lip and you have two full seconds").
//
// A wall of 80 degrees still throws you outward, far enough to come down on the deck. Real riders push off it in the last
// moment, so that they go straight up. Here the legs do the same: they take away just as much of that speed as it needs to
// land a little under the edge. Lean out hard and they let you go.
//
// An air like that turns half round by itself, up the wall forward and down the wall forward. At the edge the body lies
// out from the wall, high up it stands nearly upright, and it comes down matching the wall again.

import { DRAG_STANDING, GRAVITY, HELP, legsOf, RAD } from './numbers.js';
import { rising, standUp, STEEP, WALL } from './steep.js';
import {
  clamp, copy, dot, length, mix, qaxis, qmul, qrotate, qslerp, quat, ramp, set, smooth, vec,
} from './vec.js';
import * as W from './world.js';

const UNDER = 0.75; // meters below the edge: where you want to touch down
const HARD = 0.85; // a stick pushed out this far means it...
const MEANT = { cruise: 0.9, session: 0.75, feet: 0 }; // ...if it stays there this long after the edge. Before, it was only steering
const UPRIGHT = 46 * RAD; // how far you come up from lying in the air, on a long one
const STRAIGHT = 150 * RAD; // up and down in nearly one line: nothing turns you round, so you come down backward

const BRUSH = 0.14; // meters
const LONG = 0.97; // meters from the skis to your middle as they touch the wall again, if there was time to get long

const UP = vec(0, 1, 0);
const _a = vec();
const _p = vec();
const _v = vec();
const _q = quat();
const _g = W.makeSample();

/** Is this the edge at the top of a wall, and are you on your way up over it? */
export function overTheEdge(s) {
  const { n, v, base, wall } = s;
  if (n.y > WALL || s.steep < 0.9 || rising(v, wall) < 0.5) return false;
  W.sample(base.x + wall.x * 0.4, base.z + wall.z * 0.4, _g);
  return _g.ny > 0.64 && _g.y - base.y < 0.5 + (0.2 * Math.hypot(n.x, n.z)) / n.y; // the wall itself would be higher than that by then
}

/** How far you lean out over the edge, -1 to 1. Going up the left wall it is to the left, going straight up it is forward. */
function leansOut(s, a) {
  const { v, hands: h } = s;
  const along = v.x * a.inZ - v.z * a.inX;
  if (Math.abs(along) > 1.5) return -h.leanX * Math.sign(along);
  return s.help !== 'cruise' && s.crouch < 0.2 && h.leanY > 0 ? h.leanY : 0;
}

/**
 * Meters from (x, z) out to the edge. Less than 0 when you are past it, out on the deck, and NONE when there is no edge
 * here at all. `_edge` is how high it is.
 */
const NONE = 99;
const FINE = 0.06;
let _edge = 0;
function toTheEdge(a, x, z) {
  const ox = -a.inX * FINE;
  const oz = -a.inZ * FINE;
  const here = W.height(x, z);
  if (W.height(x + ox, z + oz) - here < 1.1 * FINE) {
    // Level ground. Is the pipe right behind you?
    let y = here;
    for (let i = 1; i < 90; i++) {
      const next = W.height(x - ox * i, z - oz * i);
      if (y - next > 1.1 * FINE) {
        _edge = y;
        return (1 - i) * FINE;
      }
      y = next;
    }
  }
  // Up the wall until it stops.
  let y = here;
  let steep = false;
  for (let i = 1; i < 130; i++) {
    const next = W.height(x + ox * i, z + oz * i);
    if (next - y > 1.1 * FINE) steep = true;
    else if (steep) {
      _edge = y;
      return (i - 1) * FINE;
    }
    y = next;
  }
  _edge = here;
  return NONE;
}

/**
 * Fly on from here and see where the skis meet the ground again, like `forecast` in throw.js. But near a wall it is the
 * distance to it that counts, so the skis are looked for on the side the landing faces away from. Writes down where, and
 * how far `below` the edge that is.
 */
export function fallBack(s, a) {
  const n = a.spotN;
  for (let look = 0; look < 4; look++) {
    copy(_p, s.p);
    copy(_v, s.v);
    const dt = s.landIn < 0.5 ? 1 / 160 : 1 / 80;
    let t = 0;
    let last = 1;
    let x = 0;
    let z = 0;
    for (; t < 7; t += dt) {
      const k = length(_v) * DRAG_STANDING;
      _v.x -= _v.x * k * dt;
      _v.y -= (GRAVITY + _v.y * k) * dt;
      _v.z -= _v.z * k * dt;
      _p.x += _v.x * dt;
      _p.y += _v.y * dt;
      _p.z += _v.z * dt;
      x = _p.x - n.x * a.reach;
      z = _p.z - n.z * a.reach;
      W.sample(x, z, _g);
      const gap = (_p.y - n.y * a.reach - _g.y) * _g.ny;
      if (gap <= 0 && t > 0.04 && rising(_v, a) < 0) {
        t += (dt * gap) / Math.max(1e-6, last - gap); // back up to the moment of touching
        break;
      }
      last = gap;
    }
    a.lands = s.airTime + Math.max(0.02, t + dt);
    const far = toTheEdge(a, x, z);
    const before = a.below;
    // Skis a whole leg past the edge: then the rest of you is over the deck too, and there you stand up straight.
    const deck = far < -1.03 || far === NONE;
    a.below = far === NONE ? 0 : far > 0 ? _edge - _g.y : far * a.slope;
    const other = deck !== a.deck;
    a.deck = deck;
    // Right at the edge the ground says "deck". A little further in it says what you land on.
    if (!deck && a.below < 0.3) W.sample(x + a.inX * 0.08, z + a.inZ * 0.08, _g);
    // A wall with no deck falls away again right behind its edge. Nobody means to land there, so look at the side you came up.
    if (!deck && far < 0 && _g.nx * a.inX + _g.nz * a.inZ < -0.2) W.sample(x + a.inX * (0.08 - far), z + a.inZ * (0.08 - far), _g);
    if (deck || _g.ny < 0.9) set(_a, _g.nx, _g.ny, _g.nz);
    else if (other) set(_a, a.inX * 0.98, 0.2, a.inZ * 0.98);
    else copy(_a, n);
    // Facing another way the skis come down somewhere else, so look again until it fits.
    const fits = dot(_a, n) > 0.985;
    copy(n, _a);
    if (look > 0 && other && !deck) {
      // Lying out from the wall the skis are past the edge, and standing on the deck they are not there yet. That is too far out.
      a.below = Math.min(a.below, before);
      break;
    }
    if (fits && !other) break;
  }
  copy(a.spot, _p);
  copy(a.spotV, _v);
  if (a.fakie) set(a.spotV, -_v.x, -_v.y, -_v.z);
}

/** Where a rider like this one comes down, in meters below the edge. Less than a hand's width means out on the deck. */
function wanted(s, a) {
  const out = leansOut(s, a);
  if (s.help !== 'feet') return UNDER - 0.35 * clamp(out, -1, 1) * (1 - ramp(out, HARD - 0.1, HARD)); // held hard, it is decided later
  // With your own two feet the push is your own too. Let go of the crouch right at the edge, and don't lean out.
  return (a.popped ? 0.85 : 0.55) - 1.9 * Math.max(0, out - 0.15) + 0.5 * Math.max(0, -out);
}

/** The speed toward the pipe, and nothing else about how you fly. */
function inward(s, a, speed) {
  const { v } = s;
  const more = speed - (v.x * a.inX + v.z * a.inZ);
  v.x += a.inX * more;
  v.z += a.inZ * more;
}

/** Out over the deck, at least so fast that you come down standing on it. False if there is no time for that, or no legs. */
function stepOver(s, a) {
  const { v, p } = s;
  const up = rising(v, a);
  const high = Math.max(0, up) ** 2 / (2 * GRAVITY) + p.y - LONG - W.height(p.x - a.inX * 2.2, p.z - a.inZ * 2.2);
  const time = up / GRAVITY + Math.sqrt((2 * Math.max(0.1, high)) / GRAVITY);
  const most = HELP[s.help].pickGrab ? 2 : s.help === 'feet' ? Infinity : 2.5; // with help on nobody lets you break your legs out there
  if (time < 0.5 || high > most * legsOf(s)) return false;
  inward(s, a, Math.min(a.own, -2.3 / time)); // your middle hangs a meter inside the edge
  a.natural = 0;
  a.fakie = false;
  fallBack(s, a);
  return true;
}

/** No wall where you would come down, or more than legs take? `_g` is still what fallBack found under the skis. */
function bad(s, a) {
  const into = dot(_v, a.spotN);
  return a.deck || (into * into) / (2 * GRAVITY) > 0.6 * _g.surface.absorbs * legsOf(s);
}

/** So this is the end of the pipe, and the legs swallow the edge instead of pushing off it. */
function swallow(s, a) {
  s.v.y -= 0.28 * Math.max(0, rising(s.v, a));
  a.deck = false;
  copy(a.spotN, s.n);
}

/** The push at the edge, and once more if the pop comes a moment later. `s.v` already has the pop in it. */
export function pushOff(s, a) {
  const { v, n, wall } = s;
  if (a.popped) standUp(s);
  a.inX = -wall.x;
  a.inZ = -wall.z;
  a.dx = wall.dx;
  a.dz = wall.dz;
  const up = rising(v, a);
  a.slope = Math.min(8, Math.hypot(n.x, n.z) / n.y);
  a.deck = a.fakie = false;
  a.reach = Math.max(s.leg, mix(s.leg, LONG, ramp(up, 2, 6)));
  if (s.airTime === 0) a.own = v.x * a.inX + v.z * a.inZ;
  copy(a.spotN, n);
  const out = leansOut(s, a) > HARD && s.help !== 'feet';
  a.hold = out ? MEANT[s.help] : 0;
  const want = wanted(s, a);
  if ((want < 0.1 || (out && up < 3.2 && !HELP[s.help].pickGrab)) && stepOver(s, a)) return;
  let speed = 0.05;
  for (let i = 0; i < 9; i++) {
    inward(s, a, speed);
    copy(a.spotN, n); // look for the skis where the wall is, not where the last try ended
    fallBack(s, a);
    if (HELP[s.help].landing > 0 && bad(s, a)) {
      swallow(s, a);
      continue;
    }
    const miss = Math.max(0.3, want) - a.below;
    if (Math.abs(miss) < 0.1) break;
    speed = clamp(speed + clamp(miss / a.slope, -1, 1) / Math.max(0.15, a.lands - s.airTime), -1.5, 2);
  }
  for (let i = 0; i < 6 && HELP[s.help].landing > 0 && bad(s, a); i++) {
    swallow(s, a);
    fallBack(s, a);
  }

  // Which way round you come back. Going along the pipe you turn to where you are going, away from the wall.
  const along = v.x * a.inZ - v.z * a.inX;
  const there = a.spotV.x * a.inZ - a.spotV.z * a.inX;
  const turn = Math.atan2(v.y, Math.abs(along)) + Math.atan2(-a.spotV.y, Math.abs(there));
  a.fakie = !a.deck && turn > STRAIGHT;
  a.natural = a.fakie || a.deck ? 0 : -180 * Math.sign(along);
  if (a.fakie) fallBack(s, a);
}

/** Still leaning out long after the edge? Then you mean it, and you drift out over the deck. */
export function stepOut(s, a, dt) {
  if (a.hold <= 0) return;
  if (leansOut(s, a) < HARD) a.hold = 0;
  else if ((a.hold -= dt) <= 0) stepOver(s, a);
}

/** The frame that follows the flight, `t` seconds after the edge. */
export function wallPath(out, a, t) {
  const u = t / Math.max(0.05, a.lands);
  qslerp(out, a.path0, a.path1, smooth(u));
  if (a.deck) return out;
  const up = UPRIGHT * ramp(a.lands, 0.5, 1.7) * ramp(u, 0.03, 0.42) * ramp(u, 0.97, 0.58);
  return qmul(out, qaxis(_q, -a.inZ, 0, a.inX, up), out);
}

/** With help on, somebody keeps an eye on the edge for you in the last half second. */
export function keepIn(s, a, left, dt) {
  const help = HELP[s.help].landing;
  if (help === 0 || a.deck || left > 0.5 || left < 0.02) return;
  const off = a.below < 0.3 ? 0.35 - a.below : a.below > 1.5 ? 1.45 - a.below : 0;
  if (off === 0) return;
  const by = clamp(off / a.slope / left, -1, 1) * Math.min(1, (dt / left) * 3);
  s.v.x += a.inX * by;
  s.v.z += a.inZ * by;
}

/** Are the skis back on the wall? Fills `g` with what is under them. */
export function backOnWall(s, a, g) {
  const { p, v, q } = s;
  const n = a.spotN;
  const reach = Math.max(0.42, s.leg * dot(qrotate(_a, q, UP), n));
  const x = p.x - n.x * reach;
  const z = p.z - n.z * reach;
  const y = p.y - n.y * reach;
  W.sample(x, z, g);
  if ((y - g.y) * g.ny > 0 || rising(v, a) > -0.05 || s.airTime < 0.06) return false;
  if (g.ny < n.y + 0.3) return true;
  // Level ground: that is the edge. Skis that only brush it slide past, a hand further out they get stuck on it.
  W.sample(x + a.inX * BRUSH, z + a.inZ * BRUSH, g);
  if (y > g.y) return false;
  if (g.ny > n.y + 0.3) W.sample(x, z, g);
  return true;
}

/**
 * A landing on something steep that you did not take off from, seen from `p`: how it faces right where the skis will be,
 * not straight below you. Writes it into `n`.
 */
export function facing(n, p, g, stands) {
  set(n, g.nx, g.ny, g.nz);
  for (let i = 0; i < 2; i++) {
    W.sample(p.x - n.x * stands, p.z - n.z * stands, _g);
    if (_g.cut || _g.ny > STEEP) return n;
    set(n, (n.x + _g.nx) / 2, (n.y + _g.ny) / 2, (n.z + _g.nz) / 2);
    const l = 1 / length(n);
    set(n, n.x * l, n.y * l, n.z * l);
  }
  return n;
}
