// Throwing a trick: what your hands did at the lip, turned into spin (p.44, steps 3 to 5). "You leave
// the lip with all the spin you will ever have" (p.46), so this runs once. air.js takes it from here.

import { SLIM, TUCK, UNFOLD } from './air.js';
import { armSpin, butterSpin } from './brink.js';
import { handTime } from './handplant.js';
import { DRAG_STANDING, GRAVITY, HELP, LIMITS, RAD } from './numbers.js';
import { lookForRails, lostIt, meetsRail, softLip } from './railaim.js';
import { planTurn } from './railoff.js';
import {
  clamp, copy, cross, dot, flatten, length, qaxis, qbasis, qconj, qcopy, qmul, qnormalize, qrotate, quat, set, vec,
} from './vec.js';
import { STEEP } from './steep.js';
import { facing, fallBack, pushOff } from './vert.js';
import * as W from './world.js';

const FLIP_SHARE = 0.72; // tucked flips top out at this share of the top spin speed
const SKI_WEIGHT = 0.13; // how much a kilo more on each foot slows you down (p.46)
const SNAP = 50 * RAD; // what is left of a full wind-up after the lip. air.js lets it out
const STANDS = 0.97; // meters from the skis to your middle as they touch down
const ROOM = 0.55; // seconds of air it takes before leaning means a flip. Less is just a hop
const ONE_UP = 0.56; // how upright the axis of a cork with a single dip stands
const ONE_ROOM = 2.4; // and how many seconds of air it takes
const FASTER = 1.3; // and no more than that is added to a spin that somebody has thrown
const LONG = 0.7; // seconds on the way to a rail. With more than that there is time to go over, and to steer the spin with your size

const UP = vec(0, 1, 0);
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
    thrown: false, leant: false, carry: 0,
    dips: 0, turns: 0, // degrees tumbled and twisted
    shoulder: 0, // how far a shoulder is dropped, signed
    loose: false, // the bumper has been let go since the lip
    helped: 0, // radians of landing help used up
    drift: 0, tip: 0, slowly: 1, // a badly timed pop tips you slowly back or forward: how fast, how far, and slower in flow, where there is more time for it
    smallAt: -1, dropAt: -1, // when you were last small, and last dropped a shoulder
    waiting: false, // no room for a trick yet, but the pop is still to come
    ahead: 0, snap: 0, since: 0, // the skis' head start, what is left to unwind, and since when
    slim0: SLIM, slim: SLIM, // how slim this throw is, and that with whatever the arms are doing
    finding: false, // the hands have let go and the body is bringing the turn home
    ready: false, spotted: 0, // whether opening up now lands it, and the last landing that was announced
    dipsSeen: 0, under: false, // times you really went upside down, and whether you are now
    window: 0.05, // seconds around the lip that counted as perfect
    throw: { wind: 0, x: 0, y: 0, set: 0 }, // what the hands did at the lip
    dir: 1, wind: 0, leanX: 0, leanY: 0,
    bailed: false, trip: false, vault: false, flat: false, half: false, butter: 0, tips: 0, plant: 0, hand: 0, switched: false,
    from: 0, over: 0, slant: 1, held: false, lean: quat(), // on one hand: how high it began, how far round you are, how steep the snow is, and how you stood before
    came: vec(), quick: 1, lofted: false, // how you came over the edge, how much of that was flow, and whether it has been turned upward (rush.js)
    popError: 0, popped: false, lipSpeed: 0, x: 0, z: 0, high: 0,
    // Rails (railaim.js, railoff.js). The one this flight comes down on, where, which way along it, how far off its line it
    // would be, and how long the legs may be as they get there.
    unseen: false, // and whether it only turned up in the last moment
    rail: null, railAt: 0, railWay: 1, miss: 0, fits: 9, aim: vec(),
    reaching: false, lentX: 0, lentZ: 0, // whether the feet are on their way to it, and the m/s that this has added to your flight
    leaves: null, beside: false, sideways: false, fromRail: false, // the one you just stepped off, jumping over to the next one, skis across
    planned: false, toRail: false, face: 0, goal: 0, tilt: quat(), // a turn that ends exactly when the skis touch
    quiet: false, // the sticks still hold your balance, so they don't move your feet yet
    wall: false, deck: false, fakie: false, natural: 0, // up over the edge of a wall (vert.js): whether it is the deck you come down on, and how you turn by yourself
    inX: 0, inZ: 0, dx: 0, dz: 0, own: 0, slope: 0, below: 0, hold: 0, reach: 0, // the way back into the pipe, how its edge falls along the hill, how fast the wall alone throws you that way, how steep it is, how far under its edge you land, how long you have been leaning out, and how long your legs will be
  };
}

/** Fly on from here with nobody touching anything, and see where the skis meet the ground, or a rail. */
export function forecast(s, a, again = false) {
  if (a.wall) {
    fallBack(s, a);
    return;
  }
  const p = _a;
  const v = _b;
  copy(p, s.p);
  copy(v, s.v);
  const dt = s.landIn < 0.5 ? 1 / 160 : 1 / 80;
  let t = 0;
  let last = 1;
  lookForRails(a, again);
  for (; t < 7; t += dt) {
    const k = length(v) * DRAG_STANDING;
    v.x -= v.x * k * dt;
    v.y -= (GRAVITY + v.y * k) * dt;
    v.z -= v.z * k * dt;
    if (s.gust > 0) {
      // Nobody knows how long a gust lasts. Count on it as it is now.
      v.x += W.wind.x * W.wind.carry * s.gust * dt;
      v.y += W.wind.lift * s.gust * dt;
      v.z += W.wind.z * W.wind.carry * s.gust * dt;
    }
    p.x += v.x * dt;
    p.y += v.y * dt;
    p.z += v.z * dt;
    const part = meetsRail(s, a, p, v, dt);
    if (part >= 0) {
      a.lands = s.airTime + Math.max(0.01, t + dt * part);
      copy(a.spot, p);
      return;
    }
    W.sample(p.x, p.z, _g);
    const gap = (p.y - _g.y) * _g.ny - a.stands;
    if (gap <= 0 && t > 0.04 && dot(v, set(_c, _g.nx, _g.ny, _g.nz)) < 0) {
      t += (dt * gap) / Math.max(1e-6, last - gap); // back up to the moment of touching
      break;
    }
    last = gap;
  }
  if (lostIt(a)) {
    forecast(s, a, true);
    return;
  }
  a.lands = s.airTime + Math.max(0.02, t + dt);
  copy(a.spot, p);
  let { nx, nz } = _g;
  if (_g.cut) {
    // A jump is cut square. Nobody lies down in the air for its side walls, so lean no more than the hill does.
    const level = Math.hypot(v.x, v.z) || 1;
    const sx = -v.z / level;
    const sz = v.x / level;
    const aside = nx * sx + nz * sz;
    const less = clamp(aside, -0.3, 0.3) - aside;
    nx += sx * less;
    nz += sz * less;
  }
  const up = Math.max(0.5, _g.ny);
  const l = 1 / Math.hypot(nx, up, nz);
  set(a.spotN, nx * l, up * l, nz * l);
  copy(a.spotV, v);
  if (_g.ny < STEEP && !_g.cut) facing(a.spotN, p, _g, a.stands);
}

/** The orientation of somebody riding straight down the landing. */
export function aimPath(q, n, v) {
  copy(_c, v);
  if (_c.x * _c.x + _c.z * _c.z < 0.04) set(_c, -1, 0, 0);
  flatten(_c, n);
  return qbasis(q, n, _c);
}

/** Leaving the ground. `s.v` already has the pop in it, `a.throw` what the hands did. */
export function takeOff(s, a) {
  s.airTime = 0;
  a.dips = a.turns = a.shoulder = a.helped = a.tip = a.lentX = a.lentZ = 0;
  a.loose = a.under = a.reaching = a.unseen = false;
  a.smallAt = a.dropAt = -1;
  a.dipsSeen = 0;
  a.slim = a.slim0 = SLIM;
  a.ready = a.finding = false;
  a.spotted = 0;
  a.x = s.p.x;
  a.z = s.p.z;
  a.high = s.p.y;
  if (a.wall) pushOff(s, a);
  // A hop on the flat is over before the legs are straight, so they come up with you instead.
  s.landIn = 9;
  a.stands = Math.min(STANDS, s.leg + 0.01);
  forecast(s, a);
  if (!a.fromRail) softLip(s, a);
  a.hop = (a.lands < 0.5 && !a.wall) || a.vault || a.hand !== 0; // on a pole the skis just hang there
  if (!a.hop) {
    a.stands = STANDS;
    forecast(s, a);
    if (a.popped && !a.wall && a.lands < 0.42) {
      // Jumped off the flat right out of a deep crouch: with long legs you would touch again on the way up. So they stay bent.
      a.hop = true;
      a.stands = Math.min(STANDS, s.leg + 0.01);
    }
  }
  if (a.hand !== 0) a.room = a.lands = handTime(a, s.leg);
  else if (!a.popped && s.primed) {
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
  if (a.wall && !a.fromRail) {
    // Nobody goes up a wall without leaning on his edges, with the skis a little behind. What is left of that at the top
    // belongs to the way up and not to the trick, or every flip would come down just as crooked as it began.
    qrotate(_a, qaxis(_r, s.f.x, s.f.y, s.f.z, s.lean), s.n);
    const way = s.switched ? -1 : 1;
    aimPath(a.path0, _a, Math.abs(a.ahead) < 0.05 ? set(_b, s.f.x * way, s.f.y * way, s.f.z * way) : s.v);
  }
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
  const time = Math.max(0.24, a.lands - s.airTime); // a half turn takes legs at least that long
  const hop = (time < ROOM || (a.hop && a.popped && !a.vault)) && !a.trip;
  a.since = s.airTime;
  a.snap = 0;
  a.half = false;
  // Rolled off a small edge still crouched: whether this becomes a trick depends on the pop.
  a.waiting = hop && !a.popped && s.primed;
  if (a.waiting) {
    set(a.L, 0, 0, 0);
    a.thrown = false;
    a.carry = 0;
    return;
  }

  if (a.butter || a.plant) {
    // Off the crest with a turn that ends on your feet: round on your tips, or once over your arm.
    a.dir = a.butter || 1;
    a.wind = a.leanY = a.carry = 0;
    a.leanX = a.plant;
    a.thrown = a.half = true;
    a.turns += a.ahead / RAD;
    if (a.butter) set(a.L, 0, butterSpin(a, time), 0);
    else set(a.L, 0, 0, armSpin(a, qrotate(_a, a.trick, UP), time));
    return;
  }

  a.slim0 = SLIM; // a late pop throws again
  const size = Math.hypot(leanX, leanY);
  const l = size || 1;
  const toRail = a.rail !== null && help.landing > 0 && time < LONG; // nobody means a flip with a rail in front of them
  const leaned = hop || toRail ? 0 : size * depth;
  const lean = leaned < 0.3 ? 0 : Math.min(1, Math.pow((leaned - 0.2) / 0.6, 0.75));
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
    if (toRail && wind > 0) {
      // Spinning onto a rail: thumbs can't feel how long a third of a second is, so the turn fits the air there is.
      a.turns += a.ahead / RAD;
      set(a.L, 0, 0, 0);
      planTurn(s, a, wind, a.dir, false, a.ahead);
      return;
    }
    if (hop && (help.landing > 0 || a.flat)) {
      // A little hop on the flat has room for exactly one half turn, if you wound up for it.
      y = wind > 0.45 ? (a.dir * Math.PI) / (SLIM * time) : 0;
      a.thrown = a.half = y !== 0;
    } else {
      a.snap = a.dir * wind * SNAP * (s.sand || help.pickGrab ? 0.4 : 1); // sand gives your feet less to hold on to
      if (help.pickGrab && wind > 0 && !a.wall) {
        // On Cruise you throw just as much as lands on a half turn if you do nothing at all up there. Get small and it is more.
        const own = Math.abs(a.snap) + Math.abs(a.ahead);
        const turning = SLIM * (time + ((TUCK - 1) * s.tuck * s.tuck) / (2 * UNFOLD)); // what is left of the crouch makes you quick at first
        const goal = Math.max(1, Math.round((Math.abs(y) * turning + own) / Math.PI)) * Math.PI;
        y = (a.dir * Math.max(0, goal - own)) / turning;
      }
    }
  } else {
    a.snap = -a.ahead; // a flip starts from square feet
    if (wind > 0 && help.landing > 0) {
      // An axis where every dip brings you round to straight or switch. Real skiers feel for
      // this; thumbs can't, so anything but Both Feet does it for you.
      const total = Math.hypot(flat, y);
      const raw = 1 + (Math.abs(y) / total) * (SLIM - 1); // turns for every dip
      const stretched = (total * a.room) / (2 * Math.PI); // dips if you stay long
      const folded = (total * (a.room + (TUCK - 1) * (a.room - 0.35))) / (2 * Math.PI); // or small
      let perDip = raw > 2.2 ? 2.35 : raw > 1.8 ? 2 : 1.5;
      // With room for three dips and too much speed for one, less than a full wind-up can stay
      // less. That is the triple cork 1440. The arms make it come out even.
      if (raw < 1.45 && stretched > 1.2 && folded > 2.8) perDip = 4 / 3;
      if (wind > 0.85 && lean < 0.62 && a.room > ONE_ROOM) {
        // Wound right up and only a little over: one slow dip, and everything else round the long axis. Cork 1260 or 1440.
        const around = clamp(Math.round(0.95 * a.room * 2) / 2, 2, 3); // turns about the long axis
        const slow = (2 * Math.PI) / (1.72 * a.room - 0.5); // one dip, with a hand on a ski
        a.slim0 = 1 + around / ONE_UP;
        y = a.dir * slow * ONE_UP;
        flat = slow * Math.sqrt(1 - ONE_UP * ONE_UP);
      } else {
        const up = (perDip - 1) / (SLIM - 1);
        y = a.dir * total * up;
        flat = total * Math.sqrt(1 - up * up);
      }
    }
  }
  if (a.thrown) a.turns += a.ahead / RAD;
  // Letting go of the crouch makes you long. So every flip and cork begins slowly, and folds into its speed.
  a.leant = lean > 0;
  if (a.leant && a.popped) s.tuck = 0;
  // Leaning back rolls you about your right side, leaning right about where you're heading.
  set(a.L, (-leanY / l) * flat, y, (-leanX / l) * flat);
  // You throw from the way you are standing, so a body already tipped over tips the axis too.
  const up = qrotate(_a, a.trick, UP);
  cross(_b, UP, up);
  const sin = length(_b);
  if (sin > 1e-4) {
    // The same bend taken faster lays you further over. That is flow, and no reason to come down crooked.
    qaxis(_q, _b.x / sin, _b.y / sin, _b.z / sin, Math.atan2(sin, up.y) / (a.quick * a.quick));
    qrotate(a.L, _q, a.L);
  }
}

/** A late pop made the jump longer, or turned a roll off an edge into a jump after all. */
export function lateThrow(s, a) {
  if (a.wall && !a.deck) pushOff(s, a);
  else forecast(s, a);
  if (a.hop && a.lands > 0.5 && !a.vault) {
    a.hop = false;
    a.stands = STANDS;
    forecast(s, a);
  }
  if (!a.fromRail) softLip(s, a);
  if (a.waiting) throwTrick(s, a);
  else if (HELP[s.help].pickGrab && a.thrown && !a.leant && !a.half && !a.planned && !a.wall && !a.butter && !a.plant && a.rail === null) comesOut(s, a);
  else if (a.rail !== null && a.thrown && !a.planned && !a.leant && HELP[s.help].landing > 0) planTurn(s, a, a.wind, a.dir, false, a.turns * RAD);
}

/** On Cruise a spin ends on a half turn by itself. If the pop has made the jump longer, in flow by a whole second, it has to be another one. */
function comesOut(s, a) {
  const time = Math.max(0.1, a.lands - s.airTime);
  const turning = SLIM * (time + ((TUCK - 1) * s.tuck * s.tuck) / (2 * UNFOLD));
  const own = Math.abs(a.turns) * RAD + Math.abs(a.snap); // has come round already, or will without a throw
  const spins = Math.abs(a.L.y) * turning;
  if (spins < 0.1) return;
  let goal = Math.max(1, Math.round((own + spins) / Math.PI)) * Math.PI;
  if (goal - own > spins * FASTER) goal -= Math.PI;
  const k = Math.max(0, goal - own) / spins;
  set(a.L, a.L.x * k, a.L.y * k, a.L.z * k);
}
