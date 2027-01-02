// What your hands do on a rail (p.43, p.44). Sticks are balance, bumpers turn you round, triggers make you small and
// letting go of them pops you off.

import { RAD, WIND_FULL } from './numbers.js';
import { pressHeld } from './press.js';
import { swapped } from './railname.js';
import { wide, wrap } from './railoff.js';
import { clamp, smooth, toward } from './vec.js';

// Balance: how fast a little too far over becomes more, how much holds it back, what the stick does about it, and how
// much the rail itself sways you. On Cruise nobody ever falls off by themselves.
const BALANCE = {
  cruise: { falls: 0, holds: 0, stick: 0, sways: 0 },
  session: { falls: 2.4, holds: 3, stick: 6, sways: 0.35 },
  feet: { falls: 8.4, holds: 3, stick: 11, sways: 0.8 },
};

export const LOCK = 0.16; // seconds to turn the skis a quarter round
const SWAP = 0.36; // and half round...
const LIGHT = 0.16; // ...with the feet this many meters lighter in the middle of it
const HOLDS = 0.25; // seconds: held longer than this after a swap, you keep on turning...
const WHEEL = 500 * RAD; // ...this fast, until you let go...
const CARRIES = 270 * RAD; // ...and with this much behind you the end of the rail throws you off like a full wind-up
const NEAR = 0.3; // radians: let go as close to lying across as this, before or after, and there you stop
const LATE = 0.8; // seconds to the end: a bumper pressed later than this winds you up instead
const TAP = 0.22; // seconds: shorter than this is a tap
const CATCH = 0.4; // seconds after touching, a squeeze is not just soft knees any more
const QUICKEST = 0.27; // seconds the skis need for the quarter back to straight

/** Triggers. True at the moment you let go of a crouch. */
export function crouch(s, o, h, dt) {
  const grip = h.comb !== 0 ? 0 : Math.max(h.left, h.right);
  const small = Math.max(grip, h.wind !== 0 && !o.old ? 0.35 : 0);
  s.crouch = toward(s.crouch, small, dt * (small > s.crouch ? 5.5 : 6.5));
  s.deepest = Math.max(s.crouch, s.deepest - dt * 1.2);
  s.tuck = toward(s.tuck, s.crouch, dt * 9);
  s.goes = h.leanY > 0.35 ? Math.min(1.2, s.goes + dt) : Math.max(0, s.goes - dt * 0.35);
  const { said } = s;
  const held = pressHeld(s, h); // a nose press isn't the beginning of a front flip
  const size = held ? 0 : Math.hypot(h.leanX, h.leanY);
  if (held || size >= said.size || s.time - said.at > 0.13 + s.lag) {
    said.x = held ? 0 : h.leanX;
    said.y = held ? 0 : h.leanY;
    said.size = size;
    said.at = s.time;
  }
  // One trigger while you lean that way is a glove on the rail.
  s.dragL = toward(s.dragL, h.comb < 0 ? 1 : 0, dt * 5);
  s.dragR = toward(s.dragR, h.comb > 0 ? 1 : 0, dt * 5);
  s.gripTop = Math.max(s.gripTop - dt * 0.6, grip);
  if (grip < 0.15 || o.time > CATCH) o.spent = false;
  if (grip > 0.3 && !o.spent) s.primed = true;
  if (!s.primed || grip >= s.gripTop * 0.62) return false;
  s.primed = false;
  s.gripTop = grip;
  return h.comb === 0;
}

/**
 * Bumpers: "turn to swap or spin off". Early on, pressing one is a swap, and holding on is another and another, until you
 * let go or the end comes and the turn carries you off. Pressed toward the end, or crouched, it winds you up for the way
 * off. `ends` is how many seconds of rail are left.
 */
export function shoulders(s, o, h, ends, dt) {
  const down = h.wind;
  if (down === 0 || o.time > CATCH) o.old = false;
  const low = Math.max(h.left, h.right) > 0.3;
  if (down !== 0 && !o.old) {
    if (down !== o.pressed) {
      o.pressed = down;
      o.held = s.wind = 0;
      o.answered = ends > LATE && !low;
      o.spins = 0;
      if (o.answered) swap(s, o, down);
    }
    o.held += dt;
    if (o.answered && (o.leaving || o.held < HOLDS)) return;
    if (o.answered) o.wheel = down;
    s.windDir = down;
    s.wind = o.answered ? Math.min(1, Math.abs(o.spins) / CARRIES) : Math.min(1, s.wind + dt / WIND_FULL);
    s.windTime += dt;
    o.windAt = s.time;
    return;
  }
  if (o.pressed !== 0) {
    if (o.wheel !== 0) settles(s, o);
    if (!o.answered && o.held < TAP && ends > SWAP && !low) {
      swap(s, o, o.pressed);
      s.wind = 0;
    }
    o.pressed = 0;
  }
  if (s.time - o.windAt > 0.12 + s.lag) s.wind = Math.max(0, s.wind - dt * 4);
  if (s.wind === 0) s.windTime = 0;
}

/** Half a turn around on the rail, the way of the bumper. From straight on a box it is a quarter, and then you are across. */
function swap(s, o, dir) {
  if (o.rest !== 0) {
    o.again = dir;
    return;
  }
  const along = Math.abs(Math.sin(o.turn)) < 0.5;
  o.spins = 0;
  o.counted = along ? 0 : 1; // from straight on a box the first quarter is nothing yet
  let word = '';
  turnBy(o, along ? (dir * Math.PI) / 2 : dir * Math.PI, along ? LOCK * 1.3 : SWAP);
  if (!along) {
    o.light = LIGHT;
    word = swapped(o, dir);
  }
  o.tips += 0.25 * dir * BALANCE[s.help].sways;
  s.on('swap', dir, word);
}

/** Let go while you keep turning, and you come to rest the next time the skis lie well: across, or also along a wide one. */
function settles(s, o) {
  const dir = o.wheel;
  const every = wide(o.rail) ? Math.PI / 2 : Math.PI;
  const offset = wide(o.rail) ? 0 : Math.PI / 2;
  const k = (o.turn * dir - offset) / every;
  const rest = (Math.ceil(k - NEAR / every) - k) * every;
  tellHalves(s, o, Math.abs(o.spins) + rest);
  o.wheel = 0;
  s.wind = s.windTime = 0;
  turnBy(o, rest * dir, 0.12);
  if (rest < NEAR) return;
  // The second half of an even turn, so that it goes on as fast as it was.
  turnBy(o, 2 * rest * dir, (3 * rest) / WHEEL);
  o.clock = o.long / 2;
  o.rest = rest * dir;
}

/** Every time you are half round it counts once more, a little before you are there. */
function tellHalves(s, o, turned) {
  while (turned > Math.PI * (o.counted + 0.85)) {
    const from = o.turn - o.wheel * (Math.abs(o.spins) - Math.PI * o.counted);
    o.counted++;
    s.on('swap', o.wheel, swapped(o, o.wheel, from));
  }
}

/** Begin to turn the skis by this much, in so many seconds. */
export function turnBy(o, angle, seconds) {
  o.whole = o.rest = angle;
  o.long = Math.max(0.05, seconds);
  o.clock = 0;
  o.light = 0;
}

/** Light feet in the middle of a swap: meters that the body comes up. Turning on and on, the skis only just clear it. */
export const lightFeet = (o) => (o.wheel !== 0 ? LIGHT / 2 : o.rest !== 0 ? o.light * Math.sin(Math.PI * Math.min(1, o.clock / o.long)) : 0);

/** One step of whatever turn is going on. */
export function turnSkis(s, o, h, ends, dt) {
  let by = 0;
  if (o.leaving || straightens(s, o, h, ends)) {
    by = o.rest * Math.min(1, dt / Math.max(dt, ends + o.past - 0.05));
    o.rest -= by;
    o.already += by;
  } else if (o.wheel !== 0) {
    by = o.wheel * WHEEL * dt;
    o.rest = o.again = 0;
  } else if (o.rest !== 0) {
    const was = smooth(o.clock / o.long);
    o.clock += dt;
    by = o.clock >= o.long ? o.rest : o.whole * (smooth(o.clock / o.long) - was);
    o.rest = o.clock >= o.long ? 0 : o.rest - by;
  }
  o.turn = wrap(o.turn + by);
  s.swing = by / dt;
  if (o.pressed !== 0) o.spins += by;
  if (o.wheel !== 0) tellHalves(s, o, Math.abs(o.spins));
  if (o.rest === 0 && o.again !== 0) {
    if (ends > SWAP) swap(s, o, o.again);
    o.again = 0;
  }
}

/** Hardly any air after the end? Then the skis have to come round while they are still on it. */
function straightens(s, o, h, ends) {
  if (!o.looked || o.next !== null || ends + o.past > QUICKEST) return false;
  if (s.wind > 0.45 && o.pressed !== 0) return false; // you are about to spin off, and that takes a jump with it
  o.rest = (h.leanY < -0.5 && !pressHeld(s, h)) || Math.abs(o.turn) > 2.36 ? wrap(Math.PI - o.turn) : -o.turn;
  o.leaving = true;
  return true;
}

/** Sideways stick. */
export function balance(s, o, h, dt) {
  const b = BALANCE[s.help];
  const x = Math.abs(h.leanX) < 0.08 ? 0 : h.leanX;
  if (b.falls === 0 || h.comb !== 0) {
    // With help, or with a glove down on it, you only lean.
    const goal = h.comb !== 0 ? 0.5 * h.comb : 0.5 * x;
    o.tips += ((goal - o.tip) * 42 - o.tips * 12) * dt;
  } else {
    const sway = b.sways * Math.sin(o.time * 4.3 + o.side1);
    o.tips += (b.falls * o.tip - b.holds * o.tips + b.stick * x + sway) * dt;
  }
  o.tip = clamp(o.tip + o.tips * dt, -1, 1);
}
