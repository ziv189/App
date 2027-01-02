// Off a rail: popped, run out of it, or over the side. And how far the skis turn until they touch again: worked out for
// the time there is, so every normal way off ends on your feet, forward or backward, whatever the help level (p.54).

import { clearHands } from './feet.js';
import { AIR } from './legs.js';
import { popWindow } from './lip.js';
import { LIMITS, RAD } from './numbers.js';
import { placeAt, wayAt } from './railline.js';
import { forecast, takeOff } from './throw.js';
import { pressHeld } from './press.js';
import { offSteel } from './rush.js';
import { justGoing } from './setup.js';
import { addScaled, clamp, copy, qaxis, qconj, qmul, qnormalize, qslerp, quat, scale, set, share, vec } from './vec.js';

export const PUSH = 0.9; // m/s more than off snow: steel doesn't give under your skis
const HOP = 1.9; // m/s: spinning off takes at least that much of a jump...
const SPINS = 0.42; // ...and this many seconds of air, for three quarters of a turn on Real
const ASIDE = 2.3; // m/s to the side, if you lean there as you pop...
const FARTHEST = 5; // ...and up to this much if another rail is waiting on that side
const QUICKEST = 14; // rad/s: nobody turns faster than that, however little time there is
const BIG = 0.5; // wound up this far, it is more than the nearest quarter turn
const FULL = 0.97;
const FLIPS = 0.75; // seconds of air it takes to go once over off steel...
const AIRY = 0.95; // ...and with that much you don't have to be exact about it, so the legs push as hard as it takes...
const PART = 0.1; // ...in steps of this many m/s
const VAULT = 1.9; // m/s up from the tips of your skis, as much as from a pole...
const KEPT = 0.85; // ...and what is left of your speed

const STRAIGHT = quat();
const _p = vec();
const _v = vec();
const _q = quat();

/** An angle brought back to between minus and plus half a turn. */
export const wrap = (angle) => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

/** Wide enough to slide with the skis straight. */
export const wide = (r) => r.kind === 'box' || r.wide >= 0.4;

/** Off the end, or off the top because you let go of a crouch: `popped` is how good that was, 0 if the rail ran out. */
export function leaveRail(s, h, popped) {
  const o = s.slide;
  const wound = s.time - o.windAt <= 0.12 + s.lag ? s.wind : 0;
  set(_v, o.dir.x * o.speed, o.dir.y * o.speed, o.dir.z * o.speed);
  const lift = popped > 0 ? popped * (offSteel(s, _v, s.n, PUSH) + PUSH) : 0;
  const aside = popped > 0 && Math.abs(h.leanX) > 0.55 ? Math.sign(h.leanX) : 0;
  flyOff(s, h, popped, lift, aside * ASIDE, wound);
}

/** Tips or tails down on something short, and the skis that have bent throw you over them. */
export function tapOff(s, h) {
  const o = s.slide;
  o.speed *= KEPT;
  flyOff(s, h, 1, VAULT, 0, 0, o.tap * (s.switched ? -1 : 1));
}

/** Lost your balance, or stood still: down beside it, and on you ride. */
export function stepOff(s, h, side) {
  flyOff(s, h, 0, 0.3, side * 1.2, 0);
}

function flyOff(s, h, popped, lift, aside, wound, tapped = 0) {
  const o = s.slide;
  const a = s.flight;
  const { v, n } = s;
  set(v, o.dir.x * o.speed, o.dir.y * o.speed, o.dir.z * o.speed);
  addScaled(v, n, lift);
  s.mode = AIR;
  s.airTime = s.landIn = 0;
  a.lipSpeed = s.speed;
  a.window = popWindow(s);
  a.popped = popped > 0;
  a.popError = NaN;
  a.drift = a.butter = a.plant = a.hand = a.ahead = 0;
  a.trip = a.vault = a.flat = false;
  a.slowly = a.quick = 1;
  a.switched = s.switched;
  a.throw.wind = a.throw.x = a.throw.y = a.throw.set = a.throw.time = 0;
  a.stands = Math.min(0.97, s.leg + 0.01);
  a.fromRail = a.quiet = true;
  a.sideways = Math.abs(Math.sin(o.turn)) > 0.5;
  a.leaves = aside !== 0 ? o.rail : null;
  a.beside = aside !== 0 && popped > 0;
  a.rail = null;
  if (a.beside) aside = reach(s, a, o.side, aside);
  else if (wound >= BIG) hop(s, a, Math.max(0, HOP - lift), (SPINS * 760) / LIMITS[s.limit].spin);
  else if (lift === 0 && s.help === 'cruise') hop(s, a, 0, 9);
  addScaled(v, o.side, aside);

  o.last = o.rail;
  o.offAt = s.time;
  o.lastTip = o.tip;
  o.rail = null;
  o.from = o.turn;
  o.lasted = o.time;
  o.time = 0;
  s.press = s.swing = s.setting = s.lean = s.leanRate = 0;
  s.popReady = s.popError = 0;
  clearHands(s);
  const over = popped > 0.5 && !a.beside && goesOver(s, a, popped, wound, tapped);
  takeOff(s, a);
  a.waiting = false;
  // You leave it exactly as you were standing on it.
  qmul(a.trick, qconj(_q, a.path0), s.q);
  qnormalize(a.trick);
  // Over it is momentum from here on (air.js), and everything else is a turn that ends when the skis touch.
  if (!over || !a.leant) {
    a.ahead = a.snap = 0;
    planTurn(s, a, wound, s.windDir, h.leanY < -0.5 && !pressHeld(s, h), o.already);
    a.turns = o.already / RAD;
  }
  s.pitch = s.sway = s.wind = s.windTime = 0;
  set(s.footing, 0, 0, 0);
  s.on('offrail', popped);
}

/**
 * A flip or a cork off steel: the same hands as at a lip, both the pop and the lean. It needs the air to come round, so off
 * a low rail over flat snow there is none. Sideways is not in it, because that means jumping over to the next rail.
 */
function goesOver(s, a, popped, wound, tapped) {
  const { said } = s; // the strongest lean of the last moments, because thumbs leave the stick before the trigger
  const y = tapped || (s.time - said.at > 0.14 + s.lag || (said.y > 0 && justGoing(s)) ? 0 : said.y);
  if (Math.abs(y) < 0.6) return false;
  a.stands = 0.97; // legs are long by then
  forecast(s, a);
  if (a.lands < FLIPS) return false;
  for (let more = 0; more < 1.5 && a.lands < AIRY; more += PART) {
    addScaled(s.v, s.n, PART);
    forecast(s, a);
  }
  a.throw.wind = wound * s.windDir;
  a.throw.x = tapped ? 0 : said.x;
  a.throw.y = y;
  a.throw.set = popped;
  // The skis lie across it, and nobody goes over like that: they come round straight as you leave, while the shoulders go.
  a.ahead = wrap(s.slide.turn - (a.switched ? Math.PI : 0));
  return true;
}

/** Lean to a side as you pop, and if there is another rail on that side, you jump just as far as it takes. */
function reach(s, a, side, aside) {
  const { v } = s;
  copy(_v, v);
  let best = Infinity;
  let speed = aside;
  for (let by = 1.4; by <= FARTHEST; by += 0.6) {
    copy(v, _v);
    addScaled(v, side, by * Math.sign(aside));
    a.rail = null;
    forecast(s, a);
    if (a.rail === null || Math.abs(a.miss) >= best) continue;
    best = Math.abs(a.miss);
    speed = clamp(by * Math.sign(aside) - a.miss / Math.max(0.1, a.lands), -FARTHEST, FARTHEST);
  }
  copy(v, _v);
  return speed;
}

/**
 * Legs do what it takes: jump high enough to get to the next rail, or for `enough` seconds of air. Nobody on Cruise has to
 * know that a gap is a little too wide, and nobody at all how long three quarters of a turn take.
 */
function hop(s, a, lift, enough) {
  const { v, n } = s;
  const least = lift;
  addScaled(v, n, lift);
  forecast(s, a);
  while (a.rail === null && a.lands < enough && lift < 2.6) {
    lift += 0.5;
    addScaled(v, n, 0.5);
    forecast(s, a);
  }
  if (a.rail === null && a.lands < enough) addScaled(v, n, least - lift); // no use
}

/** How long you will be in the air after the end of this rail, and whether another one is waiting there. */
export function lookPast(s) {
  const o = s.slide;
  const a = s.flight;
  const { p, v } = s;
  copy(_p, p);
  copy(_v, v);
  const end = o.way > 0 ? o.rail.length : 0;
  placeAt(o.rail, end, p);
  p.y += s.leg;
  scale(wayAt(o.rail, end, o.way, v), o.speed);
  a.stands = Math.min(0.97, s.leg + 0.01);
  a.sideways = Math.abs(Math.sin(o.turn)) > 0.5;
  a.leaves = a.rail = null;
  a.beside = false;
  forecast(s, a);
  o.past = a.lands;
  o.next = a.rail;
  o.looked = true;
  copy(p, _p);
  copy(v, _v);
}

// --------------------------------------------------------------------------------------------- how far you turn

/** Which way the body points along its flight, left positive. */
const headingOf = (q) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));

/**
 * A turn that ends as the skis touch: across the next rail, or forward or backward on the snow. Let go of everything and
 * it is the nearest way to forward. Wound up (0 to 1) it goes the way of the shoulders, and further the more you were
 * and the longer there is to turn. `back` is pulling the stick back for coming off backward, `done` what the skis have
 * already turned on the way to the edge, in radians.
 */
export function planTurn(s, a, wound, dir, back, done = 0) {
  const from = headingOf(a.trick);
  a.planned = true;
  a.face = from;
  a.thrown = wound > 0.12;
  a.toRail = a.rail !== null;
  // What is not turning is leaning, and that fades out on the way.
  qmul(a.tilt, a.trick, qaxis(_q, 0, 1, 0, -from));
  a.goal = goalFor(a, from, back);
  if (!a.thrown) return;
  const offset = a.toRail ? Math.PI / 2 : 0;
  const first = dir > 0 ? Math.ceil((from + 0.35 - offset) / Math.PI) : Math.floor((from - 0.35 - offset) / Math.PI);
  let turn = Math.abs(offset + first * Math.PI - from);
  // Another half turn, as long as the shoulders are wound up for it and the air is long enough.
  const fastest = LIMITS[s.limit].spin * RAD * Math.max(0.05, a.lands - 0.03);
  for (let more = turn + Math.PI; ; more += Math.PI) {
    const big = more + Math.abs(done) > 2.1 * Math.PI; // further than a 360
    if (wound < (big ? FULL : BIG) || more > fastest * (big ? 0.82 : 0.97)) break;
    turn = more;
  }
  a.goal = from + dir * turn;
}

/** Nobody asked for a turn: the nearest way to lie across the next rail, or to come off forward. */
function goalFor(a, from, back) {
  if (!a.toRail) return back || Math.abs(from) > 2.36 ? Math.PI * (Math.sign(from) || 1) : 0;
  const offset = wide(a.rail) && Math.abs(Math.sin(from)) < 0.64 ? 0 : Math.PI / 2;
  return offset + Math.PI * Math.round((from - offset) / Math.PI);
}

/** One step of that turn. */
export function turnOff(s, a, left, dt) {
  if ((a.rail !== null) !== a.toRail) landsElsewhere(a, left);
  const rest = a.goal - a.face;
  const by = clamp(rest * Math.min(1, (1.15 * dt) / Math.max(dt, left - 0.025)), -QUICKEST * dt, QUICKEST * dt);
  a.face += by;
  a.turns += by / RAD;
  qslerp(a.tilt, a.tilt, STRAIGHT, share(dt, 0.1));
  qmul(a.trick, a.tilt, qaxis(_q, 0, 1, 0, a.face));
  qnormalize(a.trick);
}

/**
 * Stepped off something as high as the ground next to it, and there was no time to come round? Then the landing counts as
 * if they had, and the skis swing the rest of the way on the snow. Returns how far that is.
 */
export function comesRound(s, a) {
  if (a.planned && a.toRail) {
    // Down on the snow just short of the rail that this turn was meant for.
    a.toRail = false;
    a.goal = a.thrown ? Math.PI * Math.round(a.face / Math.PI) : goalFor(a, a.face, false);
  }
  const rest = a.planned ? a.goal - a.face : 0;
  if (Math.abs(rest) < 0.02 || Math.abs(rest) > 1.8) return 0;
  qmul(s.q, s.q, qaxis(_q, 0, 1, 0, rest));
  return rest;
}

/** It isn't the rail after all, or it is: then the turn has to end a quarter earlier or later. */
function landsElsewhere(a, left) {
  a.toRail = a.rail !== null;
  if (!a.thrown) {
    a.goal = goalFor(a, a.face, false);
    return;
  }
  const offset = a.toRail ? Math.PI / 2 : 0;
  const k = (a.goal - offset) / Math.PI;
  const onward = a.goal >= a.face ? Math.ceil(k - 1e-6) : Math.floor(k + 1e-6);
  const short = a.goal >= a.face ? onward - 1 : onward + 1;
  const far = Math.abs(offset + onward * Math.PI - a.face) > left * 12; // no time for that much more
  a.goal = offset + (far ? short : onward) * Math.PI;
}
