// The air. "You leave the lip with all the spin you will ever have. In the air you can only
// change your shape: small is fast, big is slow." (p.46)
//
// The body is a torque-free spinning top: momentum L never changes, the shape does.
//   turning = L * quick  +  long axis * (L along the long axis) * (SLIM - 1) * quick
// `quick` runs from 1 stretched out to TUCK folded up. SLIM is how much more easily a body
// twists than tumbles. Corks, rodeos and mistys are not coded anywhere: they are what this
// line does when L points somewhere between straight up and sideways.
//
// Two things move the body without touching L, because real bodies do them too. Unwinding: the
// shoulders you wound up swing back and the skis come round to meet them. Arms: pull them in and
// a twist goes faster, spread them and it goes slower, while the flip doesn't notice.
//
// All of it happens inside a frame that follows the flight path, tilted back with the lip at
// the start and forward with the landing at the end, so one full turn is one full turn.

import { HELP, LIMITS, RAD, DRAG_STANDING, DRAG_CROUCHED, GRAVITY } from './numbers.js';
import * as W from './world.js';
import {
  clamp, copy, cross, dot, flatten, length, mix, qaxis, qbasis, qconj, qcopy, qmul, qnormalize,
  qrotate, qset, qslerp, quat, set, smooth, toward, vec,
} from './vec.js';

export const TUCK = 2.4; // p.46: a full tuck turns a flip more than twice as fast
export const SLIM = 3;
const FLIP_SHARE = 0.69; // tucked flips top out at this share of the top spin speed
const DROP_TILT = 26 * RAD; // how far a dropped shoulder tips the body in a flip
const SKI_WEIGHT = 0.13; // how much a kilo more on each foot slows you down (p.46)
const SNAP = 60 * RAD; // what is left of a full wind-up after the lip...
const SNAP_TIME = 0.14; // ...and how soon it is gone
const ARMS = 0.22; // how much faster or slower your arms can make a twist
const STANDS = 0.97; // metres from the skis to your middle as they touch down
const ROOM = 0.55; // seconds of air it takes before leaning means a flip. Less is just a hop
const FOLD = 5.5; // how fast you get small...
const UNFOLD = 4.4; // ...and how fast you open up again, in tucks a second

const UP = vec(0, 1, 0);
const AHEAD = vec(0, 0, -1);
const _a = vec();
const _b = vec();
const _c = vec();
const _q = quat();
const _r = quat();
const _g = W.makeSample();

export function makeFlight() {
  return {
    L: vec(), // momentum, in the path frame, scaled so |L| is the tumbling speed stretched out
    path: quat(), path0: quat(), path1: quat(), // the frame that follows the flight
    trick: quat(), // the body inside that frame
    lands: 0, // seconds from take-off to touchdown, as far as anyone can tell
    room: 0, // the same, if the pop still in your legs comes too
    stands: STANDS, hop: false, // how long the legs will be then, and whether this is just a hop
    spot: vec(), spotN: vec(0, 1, 0), spotV: vec(), // where, which way it faces, how fast
    thrown: false, carry: 0,
    dips: 0, turns: 0, // degrees tumbled and twisted
    shoulder: 0, // how far a shoulder is dropped, signed
    loose: false, // the bumper has been let go since the lip
    helped: 0, // radians of landing help used up
    drift: 0, tip: 0, // a badly timed pop tips you slowly back or forward: how fast, how far
    smallAt: -1, dropAt: -1, // when you were last small, and last dropped a shoulder
    opened: false, // Cruise has opened you up for the landing
    waiting: false, // no room for a trick yet, but the pop is still to come
    ahead: 0, snap: 0, since: 0, // the skis' head start, what is left to unwind, and since when
    slim: SLIM, // SLIM, with whatever the arms are doing
    dipsSeen: 0, under: false, // times you really went upside down, and whether you are now
    window: 0.05, half: 0, // seconds around the lip that counted as perfect, and the pop you got anyway
    throw: { wind: 0, x: 0, y: 0, set: 0 }, // what the hands did at the lip
    dir: 1, wind: 0, leanX: 0, leanY: 0,
    bailed: false, trip: false, vault: false, switched: false,
    popError: 0, popped: false, lipSpeed: 0, x: 0, z: 0, high: 0,
  };
}

/** Fly on from here with nobody touching anything, and see where the skis meet the ground. */
export function forecast(s, a) {
  const p = _a;
  const v = _b;
  copy(p, s.p);
  copy(v, s.v);
  const dt = s.landIn < 0.5 ? 1 / 160 : 1 / 80;
  let t = 0;
  let last = 1;
  for (; t < 7; t += dt) {
    const k = length(v) * DRAG_STANDING;
    v.x -= v.x * k * dt;
    v.y -= (GRAVITY + v.y * k) * dt;
    v.z -= v.z * k * dt;
    p.x += v.x * dt;
    p.y += v.y * dt;
    p.z += v.z * dt;
    W.sample(p.x, p.z, _g);
    const gap = (p.y - _g.y) * _g.ny - a.stands;
    if (gap <= 0 && t > 0.04 && dot(v, set(_c, _g.nx, _g.ny, _g.nz)) < 0) {
      t += (dt * gap) / Math.max(1e-6, last - gap); // back up to the moment of touching
      break;
    }
    last = gap;
  }
  a.lands = s.airTime + Math.max(0.02, t + dt);
  copy(a.spot, p);
  set(a.spotN, _g.nx, _g.ny, _g.nz);
  copy(a.spotV, v);
}

/** The orientation of somebody riding straight down the landing. */
function aimPath(q, n, v) {
  copy(_c, v);
  if (_c.x * _c.x + _c.z * _c.z < 0.04) set(_c, -1, 0, 0);
  flatten(_c, n);
  return qbasis(q, n, _c);
}

/** Leaving the ground. `s.v` already has the pop in it, `a.throw` what the hands did. */
export function takeOff(s, a) {
  s.airTime = 0;
  a.dips = a.turns = a.shoulder = a.helped = a.tip = 0;
  a.loose = a.opened = a.under = false;
  a.smallAt = a.dropAt = -1;
  a.dipsSeen = 0;
  a.slim = SLIM;
  a.x = s.p.x;
  a.z = s.p.z;
  a.high = s.p.y;
  // A hop on the flat is over before the legs are straight, so they come up with you instead.
  s.landIn = 9;
  a.stands = Math.min(STANDS, s.leg + 0.01);
  forecast(s, a);
  a.hop = a.lands < 0.5 || a.vault; // on a pole the skis just hang there
  if (!a.hop) a.stands = STANDS;
  if (!a.popped && s.primed) {
    s.v.y += LIMITS[s.limit].pop;
    forecast(s, a);
    a.room = a.lands;
    s.v.y -= LIMITS[s.limit].pop;
    forecast(s, a);
  } else {
    forecast(s, a);
    a.room = a.lands;
  }
  s.landIn = a.lands;

  aimPath(a.path0, s.n, s.v);
  aimPath(a.path1, a.spotN, a.spotV);
  qcopy(a.path, a.path0);

  // The body as it stands on the lip, seen from the path.
  qbasis(_q, s.n, s.f);
  qaxis(_r, s.f.x, s.f.y, s.f.z, s.lean);
  qmul(_q, _r, _q);
  qconj(_r, a.path0);
  qmul(a.trick, _r, _q);
  qnormalize(a.trick);
  throwTrick(s, a);
}

/** Turn the wind-up and the lean into momentum. Runs once, at the lip. */
function throwTrick(s, a) {
  const { wind: thrown, x: leanX, y: leanY, set: depth } = a.throw;
  const help = HELP[s.help];
  const top = (LIMITS[s.limit].spin * RAD) / (1 + SKI_WEIGHT * (s.ski.weight - 1.9));
  const spinMost = top / (SLIM * TUCK);
  const flipMost = (top * FLIP_SHARE) / TUCK;
  const way = s.switched ? -1 : 1;
  const time = Math.max(0.2, a.lands - s.airTime);
  const hop = time < ROOM && !a.trip;
  a.since = s.airTime;
  a.snap = 0;
  // Rolled off a small edge still crouched: whether this becomes a trick depends on the pop.
  a.waiting = hop && !a.popped && s.primed;
  if (a.waiting) {
    set(a.L, 0, 0, 0);
    a.thrown = false;
    a.carry = 0;
    return;
  }

  const size = Math.hypot(leanX, leanY);
  const l = size || 1;
  const leaned = hop ? 0 : size * depth;
  let lean = leaned < 0.3 ? 0 : Math.min(1, Math.pow((leaned - 0.2) / 0.6, 0.75));
  if (help.pickGrab && lean > 0) lean = 1; // on Cruise you either lean or you don't
  let wind = Math.abs(thrown);
  if (wind < 0.06) wind = 0;
  a.dir = thrown >= 0 ? 1 : -1;
  // What the hands did, in the body's own terms. The name comes from this (p.53).
  a.wind = wind;
  a.leanX = (leanX / l) * (lean > 0 ? Math.min(1, leaned) : 0) * way;
  a.leanY = (leanY / l) * (lean > 0 ? Math.min(1, leaned) : 0) * way;

  // One pair of legs: the harder you go over, the less is left for going round.
  let y = a.dir * wind * spinMost * (1 - 0.45 * lean * lean);
  let flat = lean * flipMost * (a.trip ? 1.66 : 1); // a trip turns your speed into the flip
  a.thrown = wind > 0 || lean > 0;
  // Leave the ground in the middle of a turn and a little of the turn comes with you.
  a.carry = help.pickGrab ? 0 : s.swing * (help.landing > 0 ? 0.25 : 0.5);
  if (lean === 0) {
    if (hop && help.landing > 0) {
      // A little hop on the flat has room for exactly one half turn, if you wound up for it.
      y = wind > 0.45 ? (a.dir * Math.PI) / (SLIM * time) : 0;
      a.thrown = y !== 0;
    } else a.snap = a.dir * wind * SNAP;
  } else {
    a.snap = -a.ahead; // a flip starts from square feet
    if (wind === 0) {
      if (help.pickGrab) flat = wholeTurns(s, flat, time, flipMost);
    } else if (help.landing > 0) {
      // An axis where every dip brings you round to straight or switch. Real skiers feel for
      // this; thumbs can't, so anything but Both Feet does it for you.
      let total = Math.hypot(flat, y);
      const raw = 1 + (Math.abs(y) / total) * (SLIM - 1); // turns for every dip
      const stretched = (total * a.room) / (2 * Math.PI); // dips if you stay long
      const folded = (total * (a.room + (TUCK - 1) * (a.room - 0.35))) / (2 * Math.PI); // or small
      let perDip = raw > 2.2 ? 2.35 : raw > 1.8 ? 2 : 1.5;
      // With room for three dips and too much speed for one, less than a full wind-up can stay
      // less. That is the triple cork 1440. The arms make it come out even.
      if (!help.pickGrab && raw < 1.45 && stretched > 1.2 && folded > 2.8) perDip = 4 / 3;
      const up = (perDip - 1) / (SLIM - 1);
      if (help.pickGrab) total = wholeTurns(s, total, time, flipMost);
      y = a.dir * total * up;
      flat = total * Math.sqrt(1 - up * up);
    }
  }
  if (a.thrown) a.turns += a.ahead / RAD;
  // Leaning back rolls you about your right side, leaning right about where you're heading.
  set(a.L, (-leanY / l) * flat, y, (-leanX / l) * flat);
  // You throw from the way you are standing, so a body already tipped over tips the axis too.
  const up = qrotate(_a, a.trick, UP);
  cross(_b, UP, up);
  const sin = length(_b);
  if (sin > 1e-4) {
    qaxis(_q, _b.x / sin, _b.y / sin, _b.z / sin, Math.atan2(sin, up.y));
    qrotate(a.L, _q, a.L);
  }
}

/**
 * The throw that finishes a whole number of turns stretched out, if this jump has the room. If
 * it doesn't, the throw that finishes one turn folded up, if anybody could throw that hard.
 */
function wholeTurns(s, speed, time, most) {
  const quick = TUCK - 1;
  const long = time + ((s.tuck / UNFOLD) * quick * s.tuck) / 2; // you leave folded and open up
  const turns = (speed * long) / (2 * Math.PI);
  if (turns < 0.62) {
    const small = time + quick * Math.max(0, time - 0.34);
    return Math.max(speed, Math.min(most * 1.1, (2.06 * Math.PI) / small));
  }
  let whole = Math.max(1, Math.round(turns));
  while (whole > 1 && (whole * 2 * Math.PI) / long > most * 1.06) whole--; // more than you have
  return (whole * 2 * Math.PI) / long;
}

/** A late pop made the jump longer. Whoever gets help throwing it gets the throw to fit again. */
export function lateThrow(s, a) {
  const time = a.lands - s.airTime;
  forecast(s, a);
  if (a.hop && a.lands > 0.5 && !a.vault) {
    a.hop = false;
    a.stands = STANDS;
    forecast(s, a);
  }
  if (a.waiting) throwTrick(s, a);
  if (!a.thrown || a.waiting || !HELP[s.help].pickGrab) return;
  const more = a.lands - s.airTime;
  if (more > time) {
    const k = Math.max(0.6, time / more);
    a.L.x *= k;
    a.L.y *= k;
    a.L.z *= k;
  }
}

/**
 * Turn a body in the air for `dt` seconds. Tumbling happens about the momentum, twisting about
 * the body's own long axis, and the two don't disturb each other, so this is exact however
 * long dt is. Returns the twisting speed.
 */
function tumble(q, L, total, quick, slim, dt) {
  const up = qrotate(_b, q, UP);
  const twist = dot(L, up) * (slim - 1) * quick;
  qaxis(_q, L.x / total, L.y / total, L.z / total, total * quick * dt);
  qmul(q, _q, q);
  qaxis(_q, 0, 1, 0, twist * dt);
  qmul(q, q, _q);
  qnormalize(q);
  return twist;
}

export function flyStep(s, a, h, dt) {
  s.airTime += dt;
  const t = s.airTime;

  const k = length(s.v) * mix(DRAG_STANDING, DRAG_CROUCHED, s.tuck);
  s.v.x -= s.v.x * k * dt;
  s.v.y -= (GRAVITY + s.v.y * k) * dt;
  s.v.z -= s.v.z * k * dt;
  s.p.x += s.v.x * dt;
  s.p.y += s.v.y * dt;
  s.p.z += s.v.z * dt;
  if (s.p.y > a.high) a.high = s.p.y;

  if ((s.tick & 7) === 0 || s.landIn < 0.5) {
    forecast(s, a);
    aimPath(a.path1, a.spotN, a.spotV);
  }
  const left = Math.max(0, a.lands - t);
  s.landIn = left;
  qslerp(a.path, a.path0, a.path1, smooth(t / Math.max(0.05, a.lands)));

  // Shape. Getting small takes a fifth of a second, opening up a little longer. A gentle squeeze
  // just before touchdown is soft knees, not a tuck: the legs go down and the arms stay as they
  // are. In an upright spin only the arms count, so there it keeps you turning.
  const total = length(a.L);
  const soft = left < 0.3 && h.squeeze < 0.6;
  let small = clamp(h.squeeze * 1.12, 0, 1);
  if (left < 0.3) small = clamp((h.squeeze - 0.6) * 2.5, 0, 1);
  if (soft && h.squeeze > 0.15 && Math.abs(a.L.y) > total * 0.9) small = s.tuck;
  if (HELP[s.help].pickGrab) small = pickSize(s, a, small, total, left);
  s.tuck = toward(s.tuck, small, dt * (small > s.tuck ? FOLD : UNFOLD));
  if (small > 0.4) a.smallAt = t;
  const quick = 1 + (TUCK - 1) * s.tuck;

  if (a.thrown) {
    dropShoulder(s, a, h, qrotate(_a, a.trick, UP), total, dt);
    if ((s.tick & 7) === 0 && HELP[s.help].landing > 0) useArms(s, a, total, left);
    const twist = tumble(a.trick, a.L, total, quick, a.slim, dt);
    a.dips += (total * quick * dt) / RAD;
    a.turns += (twist * dt) / RAD;
    if (a.snap !== 0 && t - a.since < SNAP_TIME + dt) unwind(a, t - a.since, dt);
  } else {
    // Nothing thrown, so you do what anybody does: get your feet back under you.
    a.carry *= 1 - dt / 0.7;
    a.shoulder = toward(a.shoulder, h.wind * DROP_TILT * 0.5, (DROP_TILT / 0.16) * dt); // only for show
    drift(s, a, dt);
    // Skis that left the ground drifting sideways swing round to where you are going.
    const off = headingOf(a.trick);
    const home = Math.abs(off) > Math.PI / 2 ? Math.sign(off) * Math.PI : 0;
    const swing = HELP[s.help].landing === 0 ? 0.9 : 0.3;
    qaxis(_q, 0, 1, 0, home + (off - home) * (1 - dt / swing) + a.carry * dt);
    qaxis(_r, 1, 0, 0, a.tip);
    qmul(_q, _q, _r);
    qslerp(a.trick, a.trick, _q, 1 - Math.exp(-dt / 0.2));
  }
  landingHelp(s, a, quick, left, dt);

  qmul(s.q, a.path, a.trick);
  qnormalize(s.q);
  // Feet over your head, or not? A trick is called by the times you really went under (p.58).
  const upY = 1 - 2 * (s.q.x * s.q.x + s.q.z * s.q.z);
  if (upY < 0 && !a.under) a.dipsSeen++;
  a.under = upY < (a.under ? 0.2 : 0);

  // Legs: folded in a tuck, reaching for the ground at the end unless you are still holding on.
  const reach = a.hop ? a.stands : left < 0.24 && h.squeeze < 0.6 ? 0.98 : mix(0.93, 0.56, s.tuck);
  s.leg = toward(s.leg, reach, dt * 3.4);
}

/** The shoulders swing back, and the skis come round to meet them. */
function unwind(a, t, dt) {
  const by = a.snap * (smooth(t / SNAP_TIME) - smooth((t - dt) / SNAP_TIME));
  qaxis(_q, 0, 1, 0, by);
  qmul(a.trick, a.trick, _q);
  a.turns += by / RAD;
}

/**
 * How would you land if you opened up at the next chance? If the twist is a little off a half
 * turn there, pull the arms in or spread them to make it fit.
 */
function useArms(s, a, total, left) {
  a.slim = SLIM;
  if (Math.abs(a.L.y) > total * 0.8) return; // an upright spin is up to you
  const opening = s.tuck / UNFOLD;
  const done = a.dips / 360;
  const now = done + (total * (left + (opening * (TUCK - 1) * s.tuck) / 2)) / (2 * Math.PI);
  const dips = Math.max(1, Math.ceil(now - 0.15));
  const rest = dips - done;
  const perDip = (dot(a.L, qrotate(_a, a.trick, UP)) / total) * (SLIM - 1);
  if (rest < 0.05 || Math.abs(perDip) < 0.02) return;
  const so = a.turns / 360;
  const ends = so + rest * perDip;
  const goal = Math.sign(ends) * (Math.round((dips + Math.abs(ends)) * 2) / 2 - dips);
  const faster = clamp((goal - so) / (rest * perDip), 1 - ARMS, 1 + ARMS);
  a.slim = 1 + (SLIM - 1) * faster;
}

/** Pop early and your tips slowly come up, pop late and they sink. Feet back or forward fix it. */
function drift(s, a, dt) {
  if (a.drift === 0 && a.tip === 0) return;
  const pull = -(s.feet.ly + s.feet.ry) / 2; // feet back pulls the tips down
  const against = clamp(pull * Math.sign(a.tip || a.drift), 0, 1);
  if (against > 0.15) {
    a.drift = toward(a.drift, 0, against * 60 * RAD * dt);
    a.tip = toward(a.tip, 0, against * 24 * RAD * dt);
  }
  a.tip += a.drift * dt;
}

/**
 * Cruise knows when to be small in a flip. It stays folded until opening up would bring you round
 * to your feet, and then opens. Squeeze and it goes for as many as the jump has room for.
 */
function pickSize(s, a, small, total, left) {
  if (!a.thrown || Math.abs(a.L.y) > total * 0.9) return small; // an upright spin is up to you
  const speed = total / RAD;
  const done = a.dips;
  const unit = 360;
  const opening = s.tuck / UNFOLD;
  // Where this ends if you open up now, and where if you stay small as long as you can.
  const now = done + speed * (left + opening * ((TUCK - 1) * s.tuck) * 0.5);
  const tucked = Math.max(0, left - 0.2);
  const folding = Math.min(tucked, (1 - s.tuck) / FOLD);
  const most = done + speed * (left + (TUCK - 1) * (tucked - folding * 0.5 * (1 - s.tuck)));
  const fits = Math.floor(most / unit + 0.06);
  const goal = Math.max(1, small > 0.4 ? fits : Math.min(fits, Math.ceil(now / unit - 0.07))) * unit;
  if (now >= goal - 3) a.opened = true;
  else if (now < goal - 12) a.opened = false;
  return a.opened || left < 0.2 ? 0 : 1;
}

/** p.46: "Dropping a shoulder in the middle of a flip starts a twist." No new momentum. */
function dropShoulder(s, a, h, up, total, dt) {
  // The hand that threw the spin has to let go before it can drop a shoulder.
  if (h.wind === 0) a.loose = true;
  const goal = a.loose ? h.wind * DROP_TILT : 0;
  const before = a.shoulder;
  a.shoulder = toward(before, goal, (DROP_TILT / 0.16) * dt);
  const by = a.shoulder - before;
  if (by === 0) return;
  cross(_b, up, a.L);
  const across = length(_b);
  if (across < total * 0.45) return; // an upright spin has no flip to turn into a twist
  if (goal !== 0) a.dropAt = s.airTime;
  set(_b, _b.x / across, _b.y / across, _b.z / across);
  qaxis(_q, _b.x, _b.y, _b.z, by);
  qmul(a.trick, _q, a.trick);
  qnormalize(a.trick);
}

/** Which way the skis point, left of the flight path, even when leaning far over. */
function headingOf(q) {
  const f = qrotate(_c, q, AHEAD);
  const u = qrotate(_b, q, UP);
  return Math.atan2(-(f.x - u.x * f.y), -(f.z - u.z * f.y));
}

/** The nearest orientation that lands: on your feet, straight or switch. */
function upright(out, q) {
  return qaxis(out, 0, 1, 0, Math.abs(headingOf(q)) > Math.PI / 2 ? Math.PI : 0);
}

const _help = quat();
const _clean = quat();

/** p.45: Cruise turns you up to 25 degrees toward clean, Session up to 10, Both Feet not at all. */
function landingHelp(s, a, quick, left, dt) {
  const most = HELP[s.help].landing * RAD;
  if (most === 0 || left > 0.5 || left < 0.004 || a.helped >= most) return;
  // How will this land if nothing changes?
  qcopy(_help, a.trick);
  const total = length(a.L);
  if (a.thrown) tumble(_help, a.L, total, quick, a.slim, left);
  upright(_clean, _help);
  // The turn from where you are heading to clean.
  qconj(_help, _help);
  qmul(_help, _clean, _help);
  if (_help.w < 0) qset(_help, -_help.x, -_help.y, -_help.z, -_help.w);
  const sin = Math.hypot(_help.x, _help.y, _help.z);
  const off = 2 * Math.atan2(sin, _help.w);
  if (off < 0.004 || off > most + LIMITS[s.limit].save * RAD * 1.5) return;
  const by = Math.min((Math.min(off, most - a.helped) / Math.max(0.012, left - 0.02)) * dt, 3.2 * dt);
  a.helped += by;
  qaxis(_help, _help.x / sin, _help.y / sin, _help.z / sin, by);
  qmul(a.trick, _help, a.trick);
  qnormalize(a.trick);
}

const _n = vec();
const _f = vec();
const _r3 = vec();
const _t = vec();
export const judged = { heading: 0, pitch: 0, roll: 0, tilt: 0, drop: 0, short: 0, switched: false, speed: 0 };

/**
 * How far off is this landing? Heading against the way you are moving, lean against the slope,
 * and the hit as a drop onto flat ground (p.46).
 */
export function measureLanding(s, a, g) {
  set(_n, g.nx, g.ny, g.nz);
  const up = qrotate(_a, s.q, UP);
  qrotate(_f, s.q, AHEAD);
  if (Math.abs(dot(_f, _n)) > 0.985) copy(_f, s.f);
  flatten(_f, _n);
  cross(_r3, _f, _n);
  const down = -dot(s.v, _n);
  copy(_t, s.v);
  _t.x += _n.x * down;
  _t.y += _n.y * down;
  _t.z += _n.z * down;
  const speed = length(_t);
  let heading = 0;
  let switched = false;
  if (speed > 1.2) {
    const ahead = dot(_t, _f);
    const side = dot(_t, _r3);
    heading = Math.atan2(side, ahead); // + when the skis have turned left of where you're going
    if (Math.abs(heading) > Math.PI / 2) {
      switched = true;
      heading -= Math.sign(heading) * Math.PI;
    }
  } else {
    switched = s.switched;
  }
  judged.heading = heading / RAD;
  judged.switched = switched;
  const over = dot(up, _n);
  judged.pitch = Math.atan2(dot(up, _f), over) / RAD; // + is over the tips
  judged.roll = Math.atan2(dot(up, _r3), over) / RAD;
  judged.tilt = Math.acos(clamp(over, -1, 1)) / RAD;
  judged.drop = (down * down) / (2 * GRAVITY);
  // Short of the landing (1) or past it (-1), going by the way you were turning.
  if (Math.abs(a.L.y) > 0.15 * length(a.L)) judged.short = -Math.sign(heading) * Math.sign(a.L.y);
  else if (Math.abs(a.L.x) > 0.1) judged.short = Math.sign(judged.pitch) * (switched ? -1 : 1) * Math.sign(a.L.x);
  else judged.short = 0;
  judged.speed = speed;
  return judged;
}

