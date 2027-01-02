// Sliding on a rail (p.43 and p.54). You come down on it or ski onto it, the skis turn across it, a bumper swaps them
// round, letting go of a crouch pops you off wherever you are, and where it runs out you fly with the speed you had.
//
// railaim.js finds the rail, railoff.js is the way off, and railname.js says what you did.

import { settleFeet } from './feet.js';
import { measureLanding } from './land.js';
import { railsNear } from './land/rails.js';
import { AIR, FOLDED, RAIL } from './legs.js';
import { popStrength } from './lip.js';
import { DRAG_CROUCHED, DRAG_STANDING, GRAVITY, legsOf, LIMITS, RAD, SURFACES } from './numbers.js';
import { RISING } from './railaim.js';
import { pressOnSteel } from './press.js';
import { balance, crouch, lightFeet, LOCK, shoulders, turnBy, turnSkis } from './railhands.js';
import { makePlace, nearestOn, placeAt, upOn, wayAt } from './railline.js';
import { gotOn } from './railname.js';
import { leaveRail, lookPast, stepOff, tapOff, wide, wrap } from './railoff.js';
import { runsIntoRail, startsHere } from './railside.js';
import { hitTree } from './ride.js';
import { fall } from './tumble.js';
import {
  addScaled, clamp, copy, cross, dot, flatten, mix, normalize, qaxis, qbasis, qmul, qnormalize, qrotate, quat, ramp, scale, set, share, turn, vec,
} from './vec.js';
import * as W from './world.js';

/** What a rail is made of: friction under skis that lie across it, and the hardest drop you ride away from on Real, in meters. "Steel is fast and wood is slow." */
const MADE = {
  steel: { friction: 0.045, absorbs: 1.8 },
  plastic: { friction: 0.07, absorbs: 2.2 },
  wood: { friction: 0.1, absorbs: 2 },
};
const madeOf = (r) => MADE[r.made] || SURFACES[r.made] || MADE.steel;
const KIND = { round: 1, flat: 2, box: 3, log: 4, wire: 5, edge: 6 };
const TUBE = 7; // something round and as thick as a body: the skis may lie along it, one boot before the other

const STIFF = { cruise: 0.95, session: 0.85, feet: 0.78 }; // how much of a drop straight legs take, as in land.js
const KNEES_BEFORE = 0.26;
export const NEARLY = 0.2; // the sine of 11 degrees: skis closer to straight than that go to the side of the stick, or of the last rail
const CROOKED = 12; // degrees further over than a landing on snow lets you be

const LEANS = 0.34; // radians the whole body is over when you are about to fall off

const SHORT = 3.5; // meters: on something as short as that you can put down only your tips or your tails, and go over them...
const TAP = 0.25; // ...after so many seconds of leaning on it

const STANDS = 0.84; // meters from the rail to your middle: tall, in all four clips, and bent at the hips...
const SINKS = 0.7; // ...until you sink once, in the last third of a second before its end
const SITS = 0.5;
const SOFT = 7.5; // rad/s: how softly the legs carry you over a kink, and...
const DAMP = 1.8; // ...how soon they are calm again

const AHEAD = vec(0, 0, -1);
const _next = vec();
const _up = vec();
const _f = vec();
const _q = quat();
const _g = W.makeSample();
const _at = makePlace();

export function makeSlide() {
  return {
    rail: null, // the one you are on
    last: null, offAt: -9, // the one before, and when you came off it
    at: 0, way: 1, speed: 0, // meters along it, which way you go (1 from its start to its end), and how fast
    dir: vec(0, 0, -1), side: vec(1, 0, 0), // the way it runs here, and what lies to the right of that
    time: 0, // seconds on it
    turn: 0, side1: 1, // radians the skis are turned from the way you go, left positive, and the side they were last on
    rest: 0, whole: 0, clock: 0, long: 1, // the turn that is going on: what is left of it, all of it, for how long already, how long it takes
    again: 0, // a swap asked for while another one was going on
    wheel: 0, spins: 0, counted: 0, light: 0, // turning on and on: which way, the radians since the bumper went down, how many halves of that were told, and how light the feet are
    buried: null, buriedAt: -9, // the one that ran into the snow, and when
    tip: 0, tips: 0, lastTip: 0, // balance: -1 is off the left side, 1 off the right, and how fast that changes
    bank: 0, // leaning into a curve
    rise: 0, // m/s that the body comes up from the rail
    beside: 0, drifts: 0, behind: 0, // how far the body still is from being over its feet, just after touching
    pressed: 0, held: 0, answered: false, old: false, windAt: -9, // the bumper that is down, for how long, whether it already made a swap, whether it was down before, and when it last was
    spent: false, // this squeeze softened the landing and is not the start of a pop
    past: 0, next: null, looked: false, // seconds of air after its end, and the rail that they lead to
    leaving: false, already: 0, // turning the skis straight on the last meters, and how far
    tap: 0, lasted: 0, // only the tips on it (1) or the tails (-1), and how long you were on the one before
    steps: 0, // m/s that the feet step over on the snow, onto its line
    line: false, said: [], word: '', spoke: false, spun: 0, from: 0, // what has been done since you left the snow (railname.js), and the last of it, if it was more than sliding
    up: 0, across: 0, front: false, made: 'steel', takes: 0, // what went wrong: how high it caught you, how far across it, whether too soon, and what it takes
  };
}

export const railKind = (r) => (r ? (r.kind === 'round' && wide(r) ? TUBE : KIND[r.kind] || 2) : 0);

/** Stood up somewhere else, or fell: nothing of it is left. */
export function forgetRail(s) {
  const o = s.slide;
  o.rail = o.next = null;
  o.line = false;
  o.said.length = 0;
  o.time = o.turn = o.tip = o.steps = 0;
}

// -------------------------------------------------------------------------------------------------- getting on

/** In the air, after the skis have moved: on the rail they were heading for, or into one? True if the flight is over. */
export function railsInTheAir(s, h, dt) {
  if (railsNear(s.base.x, s.base.z) === undefined) return false;
  const a = s.flight;
  if (a.rail !== null) {
    nearestOn(a.rail, s.base.x, s.base.z, _at);
    wayAt(a.rail, _at.s, a.railWay, _next);
    upOn(_up, _next);
    if (_at.past === 0 && (s.base.y - _at.y) * _up.y < 0.01 && dot(s.v, _up) < RISING) {
      getOn(s, h, a.rail, _at, a.railWay, true);
      return true;
    }
  }
  const r = runsIntoRail(s, dt, _at);
  if (r !== null) getOn(s, h, r, _at, _at.way, true);
  return s.mode !== AIR;
}

/** On the snow: onto a low start, or into something that is in the way. */
export function railsOnSnow(s, h, dt) {
  const r = startsHere(s, dt, _at);
  if (r !== null) getOn(s, h, r, _at, _at.way, false);
  else runsIntoRail(s, dt, _at);
}

function getOn(s, h, r, at, way, flew) {
  const o = s.slide;
  const a = s.flight;
  const { p, v, n, base } = s;
  wayAt(r, at.s, way, o.dir);
  upOn(_up, o.dir);
  cross(o.side, o.dir, _up);
  let drop = 0;
  if (flew) {
    copy(n, _up);
    _g.nx = n.x;
    _g.ny = n.y;
    _g.nz = n.z;
    const m = measureLanding(s, a, _g);
    drop = m.drop;
    const lim = LIMITS[s.limit];
    const knees = s.crouch > 0.06 && s.time - s.kneesAt < KNEES_BEFORE;
    o.takes = madeOf(r).absorbs * legsOf(s) * (knees ? 1 : STIFF[s.help]);
    s.last.drop = drop;
    o.made = r.made;
    if (drop > o.takes || Math.hypot(m.pitch, m.roll) > lim.save + CROOKED) {
      fall(s, drop > o.takes ? 'hard' : 'leaning', m);
      return;
    }
    s.pitch = m.pitch * RAD;
    s.sway = m.roll * RAD;
    qrotate(_f, s.q, AHEAD);
    if (Math.abs(dot(_f, n)) > 0.985) copy(_f, s.f);
  } else {
    copy(_f, s.f);
    s.sway += s.lean; // from a turn on the snow
  }
  const crossing = dot(v, o.side);
  o.turn = Math.atan2(dot(cross(_up, o.dir, _f), n), dot(o.dir, _f));

  // Across it, to the side the skis are turned to already. On a wide box you may stay as straight as you came.
  const aside = Math.sin(o.turn);
  let goal = Math.abs(o.turn) < Math.PI / 2 ? 0 : Math.PI;
  o.tap = flew && r.length < SHORT && Math.min(h.left, h.right) < 0.5 ? h.press : 0;
  if (o.tap !== 0) s.pressing = o.tap;
  else if (!wide(r) || Math.abs(aside) >= 0.64) {
    if (Math.abs(aside) > NEARLY) o.side1 = Math.sign(aside);
    else if (Math.abs(h.leanX) > 0.25) o.side1 = -Math.sign(h.leanX);
    goal = (o.side1 * Math.PI) / 2;
  }
  const rest = wrap(goal - o.turn);
  turnBy(o, rest, LOCK * Math.sqrt(Math.abs(rest) / (Math.PI / 2)));
  gotOn(s, o, a, r, flew ? a.turns + Math.sign(a.turns) * Math.abs(a.dips) + o.rest / RAD : 0, flew);

  o.rail = r;
  o.at = at.s;
  o.way = way;
  o.speed = Math.max(0, dot(v, o.dir));
  o.time = 0;
  o.again = o.past = o.already = o.steps = o.bank = o.wheel = o.spins = o.counted = 0;
  o.looked = o.leaving = false;
  // The body is where it is. Whatever is missing to stand over the rail, it finds in the next tenth of a second.
  upOn(_up, o.dir);
  set(_f, p.x - at.x, p.y - at.y, p.z - at.z);
  s.leg = clamp(dot(_f, _up) / dot(n, _up), FOLDED, 1);
  addScaled(_f, n, -s.leg);
  o.beside = dot(_f, o.side);
  o.behind = dot(_f, o.dir);
  o.drifts = clamp(crossing, -5, 5);
  o.rise = clamp(dot(v, n), -9, 3);
  // Coming in crooked is where losing your balance begins.
  o.tip = 0;
  o.tips = clamp(crossing * 0.22 + o.beside * 0.5 + (s.sway || 0) * 1.2 + 0.2 * Math.sign(crossing || a.miss || 1), -1.1, 1.1);
  set(s.footing, base.x - at.x, base.y - at.y, base.z - at.z);
  copy(base, at);

  o.old = h.wind !== 0;
  o.pressed = o.held = 0;
  o.windAt = -9;
  o.spent = Math.max(h.left, h.right) > 0.15;
  s.gripTop = 0;
  s.wind = s.windTime = s.setting = s.popReady = s.popError = 0;
  s.primed = s.spent = s.byHand = s.windOld = false;
  s.pressing = o.tap;
  s.pressed = s.pressFor = 0;
  s.pressOld = h.press !== 0 ? 1 : 0;
  s.lipIn = Infinity;
  s.airTime = s.landIn = s.said.size = 0;
  s.lean = s.leanRate = s.swing = s.pivot = s.ahead = s.shaky = s.give = 0;
  s.edgeL = s.edgeR = s.slipL = s.slipR = s.looseL = s.looseR = s.plow = s.spread = s.hard = s.dig = s.slab = s.shove = 0;
  s.press = GRAVITY;
  s.flown = true;
  s.surface = SURFACES[r.made] || SURFACES.steel;
  s.mode = RAIL;
  stand(s, o);
  s.on('rail', drop, r.made, r.name);
}

// ------------------------------------------------------------------------------------------------------- on it

export function railStep(s, h, dt) {
  const o = s.slide;
  const r = o.rail;
  o.time += dt;
  settleFeet(s, dt);
  const ends = (o.way > 0 ? r.length - o.at : o.at) / Math.max(0.5, o.speed); // seconds to its end
  if (ends < 0.7 && (s.tick & 15) === 0) lookPast(s);

  if (o.tap === 0) pressOnSteel(s, h, dt);
  const letGo = crouch(s, o, h, dt) && o.tap === 0;
  if (o.tap === 0) shoulders(s, o, h, ends, dt);
  turnSkis(s, o, h, ends, dt);
  balance(s, o, h, dt);

  // Gravity along its slope, and friction by what it is made of.
  const { dir, side } = o;
  const k = mix(DRAG_STANDING, DRAG_CROUCHED, s.crouch) * o.speed;
  const pull = -GRAVITY * dir.y;
  const slows = madeOf(r).friction * Math.min(25, s.press);
  o.speed += (pull - slows - k * o.speed) * dt;
  o.at += o.way * o.speed * dt;
  wayAt(r, o.at, o.way, _next);

  // Where it bends, the body keeps going the way it went. The legs take the difference.
  const { n } = s;
  o.rise += (dir.x * n.x + dir.y * n.y + dir.z * n.z - (_next.x * n.x + _next.y * n.y + _next.z * n.z)) * o.speed;
  const curve = ((_next.x * side.x + _next.y * side.y + _next.z * side.z) * o.speed) / dt; // m/s² to the right
  o.bank += (clamp(Math.atan2(curve, GRAVITY), -0.6, 0.6) - o.bank) * share(dt, 0.1);
  const tall = mix(SINKS, STANDS, ramp(ends, 0.08, 0.34));
  const want = Math.min(0.97, mix(tall, SITS, s.crouch) + lightFeet(o));
  const push = SOFT * SOFT * (want - s.leg) - 2 * SOFT * DAMP * 0.5 * o.rise;
  o.rise += push * dt;
  s.leg += o.rise * dt;
  if (s.leg < FOLDED + 0.04 || s.leg > 1) {
    s.leg = clamp(s.leg, FOLDED + 0.04, 1);
    o.rise = 0;
  }
  s.press = Math.max(0, GRAVITY * n.y + push);

  // The feet follow a kink at once. The body takes a moment to lean the new way.
  copy(dir, _next);
  upOn(_up, dir);
  addScaled(n, _up, share(dt, 0.1));
  normalize(n);
  normalize(cross(side, dir, n));
  placeAt(r, o.at, s.base);
  stand(s, o, dt);

  if (o.tap !== 0 && (o.time > TAP || ends < 2 * dt)) tapOff(s, h);
  else if (letGo) leaveRail(s, h, popStrength(s));
  else if (o.way > 0 ? o.at >= r.length : o.at <= 0) leaveRail(s, h, 0);
  else if (Math.abs(o.tip) >= 1) stepOff(s, h, Math.sign(o.tip));
  else if (o.speed < 0.5 && pull <= slows) stepOff(s, h, Math.sign(o.tip) || 1); // out of speed: one step down beside it
  else {
    const ground = W.height(s.base.x, s.base.z) - s.base.y;
    if (ground > 0.8) fall(s, 'wall');
    else if (ground > (r.kind === 'edge' ? 0.25 : 0.03)) {
      leaveRail(s, h, 0); // it runs into the snow
      o.buried = r;
      o.buriedAt = s.time;
    }
    else {
      const tree = W.treeAt(s.p.x, s.p.z, 0.24);
      if (tree && s.base.y < tree.y + tree.height) hitTree(s, tree);
    }
  }
}

/** Everything that follows from where you are on it: the body over the feet, the skis, the speed. */
function stand(s, o, dt = 0) {
  const { p, v, n, f, base } = s;
  const { dir, side } = o;
  if (dt > 0) {
    // Over your feet again like a weight on a soft spring, and then it stays there.
    o.drifts += (-196 * o.beside - 28 * o.drifts) * dt;
    o.beside += o.drifts * dt;
    o.behind *= 1 - Math.min(1, dt / 0.09);
    s.pitch *= 1 - Math.min(1, dt / 0.11);
    s.sway *= 1 - Math.min(1, dt / 0.13);
    scale(s.footing, 1 - Math.min(1, dt / 0.05));
  }
  const over = o.bank + o.tip * LEANS;
  const c = Math.cos(over);
  const t = Math.sin(over);
  set(_up, n.x * c + side.x * t, n.y * c + side.y * t, n.z * c + side.z * t);
  copy(p, base);
  addScaled(p, _up, s.leg);
  addScaled(p, side, o.beside);
  addScaled(p, dir, o.behind);
  set(v, dir.x * o.speed, dir.y * o.speed, dir.z * o.speed);
  addScaled(v, n, o.rise);
  addScaled(v, side, o.drifts);
  copy(f, dir);
  flatten(f, n);
  turn(f, n, o.turn);
  cross(s.r, f, n);
  qbasis(s.q, n, f);
  qmul(s.q, qaxis(_q, dir.x, dir.y, dir.z, over), s.q);
  qmul(s.q, qaxis(_q, f.x, f.y, f.z, s.sway), s.q);
  qmul(s.q, qaxis(_q, s.r.x, s.r.y, s.r.z, -s.pitch), s.q);
  qnormalize(s.q);
  s.speed = o.speed;
  s.switched = Math.abs(o.turn) > (s.switched ? 1.4 : 1.75);
}
