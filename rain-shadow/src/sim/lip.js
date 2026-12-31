// The edge, and the pop. "Within 50 milliseconds is perfect. Late costs height, early costs
// direction." (p.44) Everything about when you let go is in this file.

import { GRAVITY, HELP, LIMITS, POP_EARLY, POP_LATE, POP_PERFECT, POP_REACH, RAD } from './numbers.js';
import { lateThrow } from './throw.js';
import * as W from './world.js';
import { ramp } from './vec.js';

/** Seconds until the ground falls away in front of you, or Infinity. */
export function lookForLip(s) {
  const { v, base } = s;
  if (Math.hypot(v.x, v.z) < 2) return Infinity;
  // Go along the path in fiftieths of a second. As soon as the ground four steps on lies clearly
  // under where you would fly to, there is an edge in between.
  const lag = 0.02;
  const sx = v.x * lag;
  const sz = v.z * lag;
  let x = base.x;
  let z = base.z;
  let y0 = W.height(x - sx, z - sz);
  let y1 = base.y;
  let y2 = W.height(x + sx, z + sz);
  let y3 = W.height(x + 2 * sx, z + 2 * sz);
  let y4 = W.height(x + 3 * sx, z + 3 * sz);
  let y5 = W.height(x + 4 * sx, z + 4 * sz);
  const fall = 0.5 * GRAVITY * (4 * lag) * (4 * lag);
  for (let i = 0; i < 56; i++) {
    const slope = y1 - y0;
    if (y1 + slope * 4 - fall - y5 > 0.045) return i * lag + findEdge(s, x, z);
    x += sx;
    z += sz;
    y0 = y1;
    y1 = y2;
    y2 = y3;
    y3 = y4;
    y4 = y5;
    y5 = W.height(x + 4 * sx, z + 4 * sz);
  }
  return Infinity;
}

/** The edge itself: the first place from here where the ground bends away faster than you fall. */
export function findEdge(s, x, z) {
  const { v } = s;
  const fine = 0.004;
  let a = W.height(x - v.x * fine, z - v.z * fine);
  let b = W.height(x, z);
  for (let i = 0; i < 24; i++) {
    const c = W.height(x + v.x * fine * (i + 1), z + v.z * fine * (i + 1));
    if (a + c - 2 * b < -1.2 * GRAVITY * fine * fine) return (i + 0.5) * fine;
    a = b;
    b = c;
  }
  return 0.08;
}

/** How long around the lip still counts as perfect, at this speed. */
export function popWindow(s) {
  return Math.max(POP_PERFECT, POP_REACH / Math.max(2, s.speed));
}

/** On Cruise thumbs that miss the lip by a bit still get half a pop out of it. */
export function popFloor(s) {
  return HELP[s.help].pickGrab ? 0.5 * popStrength(s) : 0;
}

export function popStrength(s) {
  return 0.25 + 0.75 * ramp(s.deepest, 0.05, 0.85); // even a quick tap gives something
}

/** Let go on the ground. Returns how hard to hop right now, or 0 if it waits for the lip. */
export function letGoOfCrouch(s) {
  const past = s.time - s.edgeAt; // over a round edge the boots cross it before they lift
  const lip = past >= 0 && past < 0.08 ? -past : s.lipIn;
  if (!s.byHand && lip > 0.9) return 0; // the knees only bent for a wind-up
  const strength = popStrength(s);
  const ahead = lip + s.lag; // by the picture they saw, the lip was this far off
  const early = ahead - popWindow(s);
  const calm = HELP[s.help].pickGrab; // Cruise doesn't hop about on the way up to a lip
  if (early <= POP_EARLY || (calm && lip < 1.2)) {
    // Early costs direction (p.44): legs that straighten before the last, steepest metre of the
    // kicker push you flat instead of up.
    const worth = early <= 0 ? 1 : Math.max(0, 0.95 - 0.91 * (early / POP_EARLY));
    s.popReady = Math.max(popFloor(s), strength * worth);
    s.popError = -ahead;
    return 0;
  }
  if (s.lipIn < 0.45) s.popError = -ahead; // so the lip can say you were early
  const room = ramp(lip, 0.25, 0.7); // closer than that there is no time to hop, only to stand up
  // There is nothing to push against in sand that is falling away.
  return strength * room * (s.sand && W.onBrink(s.base.x, s.base.z) ? 1 - W.slump.amount : 1);
}

/** Let go after the lip. Fine at first, then late costs height (p.44). */
export function popLate(s) {
  const a = s.flight;
  const t = s.airTime - s.lag;
  const late = t - a.window;
  if (a.popped || a.trip || late > POP_LATE) return;
  const worth = late <= 0 ? 1 : 0.94 * (1 - late / POP_LATE);
  const strength = Math.max(popFloor(s), popStrength(s) * worth);
  s.v.y += LIMITS[s.limit].pop * strength;
  a.popped = true;
  a.popError = t;
  if (late > 0) a.drift = -Math.min(6, late * 30) * RAD; // tips sink
  lateThrow(s, a);
  s.on('pop', strength, judgedPop(s));
}

/**
 * The pop error on the scale everybody else uses, where 0.05 is the edge of perfect. A hop with
 * no lip under it is neither early nor late, and nothing to celebrate either.
 */
export function judgedPop(s) {
  const { popError, window } = s.flight;
  return Number.isNaN(popError) ? 0.1 : (popError * POP_PERFECT) / window;
}
