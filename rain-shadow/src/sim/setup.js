// Getting ready on the way in: crouching, winding up, leaning (p.44, steps 1 to 3).

import { GROUND } from './legs.js';
import { popWindow } from './lip.js';
import { HELP, LIMITS, RAD, WIND_FULL } from './numbers.js';
import { butterUp, pressHeld } from './press.js';
import { ramp, toward, turn } from './vec.js';

export const COME_ROUND = 90 * RAD; // how far a full wind-up brings the skis round before they leave

const GO = 0.8; // seconds of leaning forward that can still be the beginning of a trick
const GOING = 1.2; // and more than this counts for nothing more
const TAP = 0.6; // how good a pop a tap at the edge is
const AGAIN = 0.2; // seconds: a bumper tapped for less than that while the skis come round sends them half a turn further...
const AFTER = 0.15; // ...and for this long after they have come round
const HALVES = 4; // and no further than that: twice round

/** With help on, nobody flips or trips from holding the key that gets them going. */
export const justGoing = (s) => s.goes > GO && HELP[s.help].landing > 0;

/**
 * On Cruise, Space tapped at the edge like the jump key of any other game. There is no time to fold and
 * stretch, so the tap is the pop itself, and a small one. Holding and letting go gives you more.
 */
function tapped(s, h) {
  if (h.squeeze <= 0.1) s.tapped = false;
  else if (!s.tapped && s.crouch < 0.05 && Math.max(h.left, h.right) > 0) {
    const a = s.flight;
    if (s.mode === GROUND && s.lipIn < 0.22) {
      s.tapped = true;
      s.popReady = TAP;
      s.popError = -(popWindow(s) + 0.02);
    } else if (s.mode !== GROUND && s.airTime < 0.2 && !a.popped && !a.trip && !a.butter && !a.plant) {
      s.tapped = true;
      s.v.y += LIMITS[s.limit].pop * TAP;
      a.popped = true;
      a.popError = a.window + 0.02;
      s.on('pop', TAP, 0.06);
    }
  }
  // Still holding on? Then it is a tuck.
  if (s.tapped && (s.mode === GROUND || s.airTime < 0.2)) h.squeeze = h.grip = 0;
}

/** Crouching, leaning and letting go. True at the moment you let go of a crouch. */
export function setUp(s, h, dt) {
  if (HELP[s.help].pickGrab) tapped(s, h);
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
  // Two triggers never open in the same instant. Right at a lip, the one that is a moment late is still part of the pop.
  // Anywhere else it is a hand on its way to the snow.
  if (Math.min(h.left, h.right) > 0.25) s.bothAt = s.time;
  const late = s.primed && !s.sand && s.lipIn < 0.3 && s.time - s.bothAt < 0.08;
  if ((h.comb !== 0 && !late) || (h.sitBack && s.mode === GROUND && s.lipIn > 0.9)) s.spent = true;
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
  // meant. Sideways only counts with a wind-up, or held hard with both sticks, and never on Cruise.
  // Forward that has been held all the way in means "go", not "flip": only the last moments throw (p.44, step 3).
  // Lift the key for a moment and it still means go: it fades, it doesn't start again.
  const held = pressHeld(s, h); // up on the tips or the tails both sticks mean that, until you let go of them
  s.goes = h.leanY > 0.35 && !held ? Math.min(GOING, s.goes + dt) : Math.max(0, s.goes - dt * 0.35);
  let x = held ? 0 : h.leanX;
  const y = held || Math.abs(h.leanY) < 0.35 || (h.leanY > 0 && justGoing(s)) ? 0 : h.leanY;
  s.aside = y === 0 && h.wind === 0 && h.both && Math.abs(x) > 0.8 ? s.aside + dt : 0;
  if (y === 0 && h.wind === 0) {
    if (HELP[s.help].pickGrab || s.aside < 0.2) x = 0;
  } else if (Math.abs(x) < (y === 0 ? 0.6 : 0.3) || (s.steep > 0 && !h.both)) x = 0; // one stick held to the side is what takes you up a wall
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
  // A bumper that is still down from the last trick is not a new wind-up.
  if (h.wind === 0) s.windOld = false;
  if (s.windOld) return;
  if (h.wind !== 0) {
    if (s.windDir !== h.wind) s.wind = s.windTime = 0;
    s.windDir = h.wind;
    s.wind = Math.min(1, s.wind + dt / WIND_FULL);
    s.windTime += dt;
    s.windHeld = s.time;
  } else if (s.time - s.windHeld > 0.085 + s.lag) {
    // A tap in the middle of a half turn and it goes on into the next one: a 360 on the snow, and on.
    const turning = s.pivot !== 0 ? Math.sign(s.pivot) : s.time - s.pivotAt < AFTER ? s.pivotWay : 0;
    if (s.windTime > 0 && s.windTime < AGAIN && turning === s.windDir && s.halves < HALVES && s.butter === 0 && s.lipIn > 0.9) {
      s.pivot += s.windDir * Math.PI;
      s.halves++;
      s.wind = s.windTime = 0;
      s.on('pivot');
      return;
    }
    // Let go with no jump coming and the skis swing round under you: a half turn on the snow.
    // Let go early before a jump and it unwinds into nothing: a safe straight air (p.53).
    if (s.wind > 0.35 && s.pivot === 0 && s.butter === 0 && !(s.primed && s.byHand) && s.lipIn > 0.9 && s.speed > 1) {
      if (s.wind < 0.85 || !butterUp(s)) {
        s.pivot = s.windDir * Math.PI;
        s.halves = 1;
        s.on('pivot');
      }
      s.wind = 0;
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
  // Only from right down on your heels: with both triggers all the way in. Letting go at the lip is part of the
  // same movement, and nobody feels twenty milliseconds, so for the last tenth of a second it still counts.
  const deep = ramp(s.crouch, 0.87, 0.98);
  if (deep >= s.heels) {
    s.heels = deep;
    s.heelsAt = s.time;
  } else if (s.time - s.heelsAt > 0.1 + s.lag) s.heels = toward(s.heels, deep, dt * 10);
  const goal = spinning ? s.windDir * s.wind * COME_ROUND * s.heels * ramp(s.lipIn, 0.17, 0.0) : 0;
  if (goal === 0 && s.ahead === 0) return;
  const before = s.ahead;
  s.ahead = goal !== 0 && Math.abs(goal) >= Math.abs(before) ? goal : toward(before, goal, dt * 7);
  turn(s.f, s.n, s.ahead - before);
}
