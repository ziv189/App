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

import { DRAG_CROUCHED, DRAG_STANDING, GRAVITY, HELP, LIMITS, RAD } from './numbers.js';
import { carried, rollOver } from './handplant.js';
import { turnOff } from './railoff.js';
import { aimPath, forecast } from './throw.js';
import { keepIn, stepOut, wallPath } from './vert.js';
import {
  clamp, cross, dot, length, mix, qaxis, qconj, qcopy, qmul, qnormalize, qrotate, qset, qslerp, qtoward, quat, ramp, set,
  smooth, toward, vec,
} from './vec.js';
import * as W from './world.js';

export const TUCK = 2.4; // p.46: a full tuck turns a flip more than twice as fast
export const SLIM = 3;
const DROP_TILT = 26 * RAD; // how far a dropped shoulder tips the body in a flip
const SNAP_TIME = 0.14; // how soon a wind-up is all the way out
const ARMS = 0.22; // how much faster or slower your arms can make a twist...
const WIDE = { cruise: 0.5, session: 0.36, feet: 0 }; // ...once they have nothing else to hold
const FOLD = 5.5; // how fast you get small...
export const UNFOLD = 4.4; // ...and how fast you open up again, in tucks a second
const FOLDS = 0.22; // how small you get by yourself after a throw
const FIND = { cruise: 170, session: 110, feet: 0 }; // degrees of a turn that a body finds by itself once the hands have let go
const TAIL = 0.2; // seconds before the snow in which the legs are long again
const REACT = 0.3; // seconds from seeing something to doing something about it
const LATE = 0.12; // and how late is too late to lie down for something else
const SOON = 0.45; // seconds after the lip before anybody looks for the snow
const HANG = 0.45; // how much longer you are with the head up than in the middle of a flip, and how much smaller with it down
const FOLLOW = 5; // rad/s: how fast a body follows the curve of its flight, at most

const UP = vec(0, 1, 0);
const AHEAD = vec(0, 0, -1);
const _a = vec();
const _b = vec();
const _c = vec();
const _q = quat();
const _r = quat();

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

  const onArm = carried(s, a, dt);
  const k = length(s.v) * mix(DRAG_STANDING, DRAG_CROUCHED, s.tuck);
  s.v.x -= s.v.x * k * dt;
  if (!onArm) s.v.y -= (GRAVITY + s.v.y * k) * dt;
  s.v.z -= s.v.z * k * dt;
  s.gust = W.gust(s.p.x, s.p.z, s.time);
  if (s.gust > 0) {
    const { wind } = W;
    s.v.x += wind.x * wind.carry * s.gust * dt;
    s.v.y += wind.lift * s.gust * dt;
    s.v.z += wind.z * wind.carry * s.gust * dt;
  }
  s.p.x += s.v.x * dt;
  s.p.y += s.v.y * dt;
  s.p.z += s.v.z * dt;
  if (s.p.y > a.high) a.high = s.p.y;

  if (!onArm && ((s.tick & 7) === 0 || s.landIn < 0.5)) {
    const snow = a.rail === null;
    forecast(s, a);
    // A rail that only turns up under your skis in the last moment is too late to lean for.
    a.unseen = a.rail !== null && (a.unseen || (snow && s.landIn < LATE));
    if (!a.unseen) aimPath(a.path1, a.spotN, a.spotV);
  }
  const left = Math.max(0, a.lands - t);
  s.landIn = left;
  // On Cruise nobody comes down on folded legs just because a key is still held: in the last moment they get long by themselves.
  // Not over steel: there it is the turning that has to fit, and who is small still turns.
  if (HELP[s.help].pickGrab && a.rail === null && left < 0.3 && h.squeeze > 0.4) h.squeeze = 0.4;
  // In the smallest hops nobody knows where they end, so don't follow every new guess at once.
  if (a.wall) {
    stepOut(s, a, dt);
    keepIn(s, a, left, dt);
    qtoward(a.path, wallPath(_q, a, t), FOLLOW * dt);
  } else qtoward(a.path, qslerp(_q, a.path0, a.path1, smooth(t / Math.max(0.05, a.lands))), FOLLOW * dt);

  // Shape. Getting small takes a fifth of a second, opening up a little longer. A gentle squeeze
  // just before touchdown is soft knees, not a tuck: the legs go down and the arms stay as they
  // are. In an upright spin only the arms count, so there it keeps you turning.
  const total = length(a.L);
  const soft = left < 0.3 && h.squeeze < 0.6;
  let small = clamp(h.squeeze * 1.12, 0, 1);
  // Nobody turns evenly. Head up you grow and hang there for a moment, head down you fold and whip through. That is how
  // somebody watching can count a double. With both hands all the way in you stay a ball.
  if (a.leant && small > 0.35 && left > 0.3 && t > 0.3) {
    const upright = 1 - 2 * (a.trick.x * a.trick.x + a.trick.z * a.trick.z);
    small = clamp(small - HANG * (1 - ramp(h.squeeze, 0.7, 0.84)) * upright, 0.1, 1);
  }
  if (left < 0.3) small = clamp((h.squeeze - 0.6) * 2.5, 0, 1);
  if (soft && h.squeeze > 0.15 && Math.abs(a.L.y) > total * 0.9) small = s.tuck;
  if (a.leant) small = Math.max(small, FOLDS * ramp(t, 0.12, 0.3) * ramp(t, 0.7, 0.45)); // stretch, fold, stretch (p.12)
  if (small > 0.4 && t > 0.3) a.smallAt = t; // what is left of the run-in crouch doesn't count
  // On Cruise a turn comes home by itself, also for somebody who has never heard of getting small.
  const may = a.smallAt >= 0 || (HELP[s.help].pickGrab && t > SOON);
  if (a.thrown && a.hand === 0 && !a.half && !a.planned && !a.hop && may && left > 0.02) small = finish(s, a, h, small, left);
  else a.ready = a.finding = false;
  if (a.hand === 0) s.tuck = toward(s.tuck, small, dt * (small > s.tuck ? FOLD : UNFOLD));
  const quick = a.half ? 1 : 1 + (TUCK - 1) * s.tuck; // the half turn of a hop is exact, whatever your size

  if (a.hand !== 0) rollOver(s, a, dt);
  else if (a.planned) turnOff(s, a, left, dt);
  else if (a.thrown) {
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
    // Each step only goes this small part of the way to the goal, so the goal lies that much further ahead.
    const part = 1 - Math.exp(-dt / 0.2);
    qaxis(_q, 0, 1, 0, home + (off - home) * (1 - dt / swing / part) + (a.carry * dt) / part);
    qaxis(_r, 1, 0, 0, a.tip);
    qmul(_q, _q, _r);
    qslerp(a.trick, a.trick, _q, part);
  }
  if (a.hand === 0 && !a.planned) landingHelp(s, a, quick, left, dt);

  qmul(s.q, a.path, a.trick);
  qnormalize(s.q);
  // Feet over your head, or not? A trick is called by the times you really went under (p.58).
  const from = a.wall ? a.trick : s.q; // off a wall you lie in the air anyway, so there it is your own turning that counts
  const upY = 1 - 2 * (from.x * from.x + from.z * from.z);
  if (upY < 0 && !a.under) a.dipsSeen++;
  a.under = upY < (a.under ? 0.2 : 0);

  // Legs: folded in a tuck, reaching for the ground at the end unless you are still holding on.
  // In a small air over the edge of a wall they stay as short as they left it, or the skis would hang on the deck.
  const back = a.wall && !a.deck ? a.reach + 0.01 : 0.98;
  const reach = a.hop ? a.stands : left < 0.24 && h.squeeze < 0.6 ? back : mix(Math.min(0.93, back), 0.56, s.tuck);
  s.leg = toward(s.leg, a.rail === null ? reach : Math.min(reach, a.fits), dt * 3.4);
}

/**
 * Where does this turn end if the hands let go now? While they still hold on, that is what the head looks for: `a.ready`
 * says that opening up now lands it, and everybody hears 'spot' once for every landing there could be.
 * After that the body opens just as fast as the rest of the turn needs: long at once if it is nearly done, knees up a
 * moment longer if it isn't. It adds no spin. Only the shape decides, as it always does.
 */
function finish(s, a, h, small, left) {
  const total = length(a.L);
  const flat = Math.abs(a.L.y) > total * 0.8; // an upright spin lands every half turn, anything else once a dip
  const rate = flat ? total * a.slim : total; // rad/s stretched out
  const done = (flat ? Math.abs(a.turns) + a.dips : a.dips) * RAD;
  const unit = flat ? Math.PI : 2 * Math.PI;
  const opening = ((TUCK - 1) * s.tuck * s.tuck) / (2 * UNFOLD); // seconds of turning that are still in the opening legs
  const ahead = FIND[s.help] === 0 && h.squeeze > 0.3 ? rate * (TUCK - 1) * s.tuck * 0.2 : 0; // on Both Feet the moment is over at once, so you hear of it early
  const ends = done + rate * (left + opening) + ahead;
  const past = LIMITS[s.limit].save * 0.5 * RAD; // a little too far is still a landing
  const goal = Math.ceil((ends - past) / unit);
  const short = goal * unit - ends;
  const size = ((goal * unit - done) / rate - left) / (Math.max(0.05, left - TAIL) * (TUCK - 1)); // how small you have to stay to get there
  let finds = goal > 0 && (short <= past || (short <= FIND[s.help] * RAD && size < 0.85));
  if (finds && !flat && HELP[s.help].landing === 0) {
    // Nobody brings the twist home for you either, so it has to come out even by itself.
    const twist = a.turns * RAD + (goal * unit - done) * (dot(a.L, qrotate(_a, a.trick, UP)) / total) * (a.slim - 1);
    finds = Math.abs(Math.sin(twist)) < Math.sin(LIMITS[s.limit].save * RAD);
  }
  if (h.squeeze > (left < 0.3 ? 0.6 : 0.3)) {
    a.finding = false;
    a.ready = finds && left > TAIL;
    // Nobody is told about a chance that is over before he can take it.
    const lasts = FIND[s.help] === 0 || short > rate * (TUCK - 1) * s.tuck * REACT;
    if (a.ready && lasts && goal !== a.spotted && s.airTime > SOON) {
      a.spotted = goal;
      s.on('spot', goal);
    }
    return small;
  }
  a.ready = false;
  // One that is out of reach would only fold you up again right over the snow. Coming back to a wall there is always a little more time.
  a.finding = FIND[s.help] > 0 && goal > 0 && short > -past && short <= FIND[s.help] * RAD && (a.wall || size < 1);
  if (flat && FIND[s.help] > 0) {
    // A little past the last half turn, and no time for another one? Arms wide, and the spin slows down.
    const before = (goal - 1) * unit;
    const slower = size > 0.9 && before > done ? clamp((before - done) / (ends - done), 1 - ARMS, 1) : 1;
    a.slim = slower > 1 - ARMS ? a.slim0 * slower : a.slim0;
    // Soft knees are no tuck: what is left of it would carry you past the half turn you are bringing home.
    if (!a.wall && left < 0.3 && (a.finding || before > done - past)) small = 0;
    if (a.slim < a.slim0) return small;
  }
  return a.finding ? Math.max(small, clamp(size, 0, 0.95)) : small;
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
  a.slim = a.slim0;
  if (Math.abs(a.L.y) > total * 0.8) return; // an upright spin is up to you
  const opening = s.tuck / UNFOLD;
  const done = a.dips / 360;
  const now = done + (total * (left + (opening * (TUCK - 1) * s.tuck) / 2)) / (2 * Math.PI);
  const dips = Math.max(1, Math.ceil(now - 0.15));
  const rest = dips - done;
  const perDip = (dot(a.L, qrotate(_a, a.trick, UP)) / total) * (a.slim0 - 1);
  if (rest < 0.05 || Math.abs(perDip) < 0.02) return;
  const so = a.turns / 360;
  const ends = so + rest * perDip;
  const goal = Math.sign(ends) * (Math.round((dips + Math.abs(ends)) * 2) / 2 - dips);
  const arms = a.finding ? WIDE[s.help] : ARMS;
  const faster = clamp((goal - so) / (rest * perDip), 1 - arms, 1 + arms);
  a.slim = 1 + (a.slim0 - 1) * faster;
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
  a.tip += a.drift * a.slowly * dt;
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

/** The nearest orientation that lands: on your feet, straight or switch. On a rail the skis may lie across it too. */
function upright(out, q, rail) {
  const heading = headingOf(q);
  if (rail !== null) return qaxis(out, 0, 1, 0, (Math.round(heading / (Math.PI / 2)) * Math.PI) / 2);
  return qaxis(out, 0, 1, 0, Math.abs(heading) > Math.PI / 2 ? Math.PI : 0);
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
  upright(_clean, _help, a.rail);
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
