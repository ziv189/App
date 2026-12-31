// Getting ready on the way in: crouching, winding up, leaning (p.44, steps 1 to 3).

import { GROUND } from './legs.js';
import { HELP, RAD, WIND_FULL } from './numbers.js';
import { ramp, toward, turn } from './vec.js';

const COME_ROUND = 90 * RAD; // how far a full wind-up brings the skis round before they leave

/** Crouching, leaning and letting go. True at the moment you let go of a crouch. */
export function setUp(s, h, dt) {
  s.crouch = toward(s.crouch, h.squeeze, dt * (h.squeeze > s.crouch ? 5.5 : 6.5));
  s.deepest = Math.max(s.crouch, s.deepest - dt * 1.2);
  if (s.mode === GROUND) s.tuck = toward(s.tuck, s.crouch, dt * 9);
  const grip = h.grip;
  s.gripTop = Math.max(s.gripTop - dt * 0.6, grip);
  let letGo = false;
  // The squeeze that softened a landing isn't the start of the next pop, and neither is a hand
  // that was combing the snow. Let go of it first.
  if (grip < 0.15) {
    s.spent = false;
    if (!s.primed) s.byHand = false;
  }
  if (h.comb !== 0 || (h.sitBack && s.mode === GROUND && s.lipIn > 0.9)) s.spent = true;
  if (grip > 0.3 && !s.spent && s.mode === GROUND) {
    if (!s.primed) s.byHand = false;
    s.primed = true;
    if (Math.max(h.left, h.right) > 0.3) s.byHand = true;
  }
  if (s.primed && s.spent) s.primed = false;
  if (s.primed && grip < s.gripTop * 0.62) {
    letGo = true;
    s.primed = false;
    s.gripTop = grip;
  }

  // Leaning sets the axis of a trick, but the same stick steers. Back or forward is always
  // meant. Sideways only counts with a wind-up, or held hard on purpose, and never on Cruise.
  let x = h.leanX;
  const y = Math.abs(h.leanY) < 0.35 ? 0 : h.leanY;
  s.aside = y === 0 && h.wind === 0 && Math.abs(x) > 0.8 ? s.aside + dt : 0;
  if (y === 0 && h.wind === 0) {
    if (HELP[s.help].pickGrab || s.aside < 0.2) x = 0;
  } else if (Math.abs(x) < (y === 0 ? 0.6 : 0.3)) x = 0;
  // Remember the strongest lean of the last moments: thumbs leave the stick before the trigger.
  const said = s.said;
  const size = Math.hypot(x, y);
  if (size >= said.size || s.time - said.at > 0.13 + s.lag) {
    said.x = x;
    said.y = y;
    said.size = size;
    said.at = s.time;
  }
  return letGo;
}

export function windUp(s, h, dt) {
  if (h.wind !== 0) {
    if (s.windDir !== h.wind) s.wind = s.windTime = 0;
    s.windDir = h.wind;
    s.wind = Math.min(1, s.wind + dt / WIND_FULL);
    s.windTime += dt;
    s.windHeld = s.time;
  } else if (s.time - s.windHeld > 0.085 + s.lag) {
    // Let go with no jump coming and the skis swing round under you: a half turn on the snow.
    // Let go early before a jump and it unwinds into nothing: a safe straight air (p.53).
    if (s.wind > 0.35 && s.pivot === 0 && s.butter === 0 && !s.byHand && s.lipIn > 0.9 && s.speed > 1) {
      s.pivot = s.windDir * Math.PI;
      s.wind = 0;
      s.on('pivot');
    }
    s.wind = Math.max(0, s.wind - dt * 4);
    s.windTime = 0;
  }
}

/**
 * A big spin starts on the snow: wound right up and right down, the skis come round under you
 * on the last meters of the ramp. It is half of the bible's "plus 180 degrees for the wind-up before the
 * lip" (p.47). Lean for a flip, or let go early, and they come back.
 */
export function comeRound(s, dt) {
  const spinning = s.windTime > 0 && s.setting > 0.5 && s.said.size < 0.3 && !s.sand;
  // Only from right down on your heels: with both triggers all the way in.
  const deep = ramp(s.crouch, 0.87, 0.98);
  const goal = spinning ? s.windDir * s.wind * COME_ROUND * deep * ramp(s.lipIn, 0.17, 0.0) : 0;
  if (goal === 0 && s.ahead === 0) return;
  const before = s.ahead;
  s.ahead = spinning ? goal : toward(before, 0, dt * 7);
  turn(s.f, s.n, s.ahead - before);
}
