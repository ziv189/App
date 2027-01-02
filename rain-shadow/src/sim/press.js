// Up on your tips or your tails (p.55): "Lean onto your tips or tails until the other end lifts, then turn on it. Skis store
// the bend and give it back when you let go. A butter is a takeoff you carry with you."
//
// One stick goes, brakes and steers. Both of them the same way is a press: W and Up for the nose, S and Down for the tails.
// Nobody does that by accident, and it costs nothing but time. Wind up in it and let go, and you turn round on that one end:
// a short wind-up is half a turn that stays on the snow, a full one throws you off it for a whole turn.

import { leave } from './jump.js';
import { FLOW, popOf } from './numbers.js';
import { addScaled, ramp, scale, toward, turn } from './vec.js';

const FAST = 3; // m/s: slower than this both sticks mean what they always did
const AFTER = 0.08; // seconds: two thumbs never move at the same moment, and one is not enough
const ROOM = 0.9; // seconds before a lip the other end comes down, because there both sticks mean a flip
const MOST = 4.5; // seconds until the legs give up. The longest in the clips is 4.2
const LANDED = 0.2; // seconds after a landing before you can get up on one end
const BUMP = 0.3; // seconds of air that are only a bump on the way
export const PRESS_TURN = 5.5; // rad/s: on one end you come round slower than on flat skis
const ROUND = 0.4; // seconds on the tips before a whole turn leaves the snow...
const SPIN = 6.6; // rad/s by then...
const LIFT = 3.1; // m/s: what the bent skis give back
const SPACE = 1.1; // seconds without a lip that a whole turn needs

// Why sticks that are still held can't be the beginning of a press: they are from before the landing, or the last press
// only just ended, and then they mean nothing at all until you let go of them.
const BEFORE = 1;
const ENDED = 2;

/** Are the sticks busy with that, or still held from it? Then they don't brake, and they don't mean a flip. */
export const pressHeld = (s, h) => s.pressed > 0 || s.pressFor > 0 || (s.pressOld === ENDED && h.press !== 0);

/** Once every step on the snow, before anything else reads the sticks. */
export function pressEnds(s, h, dt) {
  // Feet still pulled back from a tail grab are no press. Let go of the sticks once.
  if (s.time - s.landedAt < 2 * dt && !(s.pressed > 0 && s.last.air < BUMP)) {
    s.pressed = s.pressing = 0;
    s.pressOld = BEFORE;
  }
  if (h.press === 0) s.pressOld = 0;
  const can = s.pressOld === 0 && !s.sand && s.speed > FAST && s.steep === 0 && !s.piped && s.lipIn > ROOM
    && Math.min(h.left, h.right) < 0.5 && s.kick === 0 && (s.pressed > 0 || s.time - s.landedAt > LANDED);
  s.pressFor = can && h.press !== 0 && h.press * s.pressing >= 0 ? s.pressFor + dt : 0;
  const on = s.pressFor > AFTER || (s.butter !== 0 && !s.sand);
  if (on) s.pressed += dt;
  else if (s.pressed > 0) {
    s.pressed = 0;
    s.pressOld = ENDED;
  }
  if (s.pressed > MOST && s.butter === 0) {
    s.pressed = s.pressFor = 0;
    s.pressOld = BEFORE; // and whoever still pulls them back now wants to stop
    s.shaky = Math.max(s.shaky, 0.3);
  }
  s.pressing = toward(s.pressing, s.pressed > 0 ? h.press || Math.sign(s.pressing) : 0, dt * 5.5);
}

/** The same on steel, where nothing has to be far away for it. */
export function pressOnSteel(s, h, dt) {
  if (h.press === 0) s.pressOld = 0;
  const can = s.pressOld === 0 && h.press !== 0 && Math.min(h.left, h.right) < 0.5 && s.crouch < 0.3; // crouched, they mean a flip off it
  s.pressFor = can && h.press * s.pressing >= 0 ? s.pressFor + dt : 0;
  if (s.pressFor > AFTER) s.pressed += dt;
  else if (s.pressed > 0) {
    s.pressed = 0;
    s.pressOld = ENDED;
  }
  s.pressing = toward(s.pressing, s.pressed > 0 ? h.press : 0, dt * 5.5);
}

/** Let go of a full wind-up in a press. True if that is the beginning of a whole turn. */
export function butterUp(s) {
  if (s.pressed === 0 || s.lipIn < SPACE || s.speed < FAST) return false;
  s.butter = s.windDir;
  s.buttered = s.round = 0;
  s.primed = false; // those bent knees were for the turn
  s.on('pivot');
  return true;
}

/** Round on that end, and then off the snow with what the skis give back. True while it goes on. */
export function snowButter(s, dt) {
  if (s.butter === 0 || s.sand) return false;
  s.buttered += dt;
  const by = s.butter * SPIN * ramp(s.buttered, 0, 0.16) * dt;
  turn(s.f, s.n, by);
  s.round += by;
  s.swing = by / dt;
  scale(s.v, Math.exp(-0.12 * dt));
  if (s.buttered < ROUND) return true;
  s.flight.tips = Math.sign(s.pressing) || 1;
  addScaled(s.v, s.n, Math.max(LIFT + FLOW.pop * s.rush, popOf(s)));
  s.pressed = s.pressing = s.pressFor = 0;
  leave(s, 1);
  return true;
}
