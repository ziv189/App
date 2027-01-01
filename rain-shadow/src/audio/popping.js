// Leaving the ground, and hands on skis.
//
// Nothing on the screen ever says how well you timed a pop, so the pop has to (p.44). A perfect
// one is crisp and it climbs, and nothing else in the game does that. It also buys you a deeper
// quiet at the top.

import { mix, ramp } from '../sim/vec.js';
import { ANY, under } from './recipes.js';

const PERFECT = 0.05; // seconds either side of the lip
const LOST = 0.2; // by now a pop is worth nothing
const HOP = 0.1; // exactly this is what the skier says when there was no lip at all

export function makePopping(rig, ride, { shorts, hit, burst }) {
  const holding = [false, false]; // each hand, left and right
  const held = new Float64Array(2);

  /** The scrape of your skis stops (p.71). */
  function takeoff(now, s) {
    rig.touch(0, now);
    ride.floor = 0.28; // how much wind is left at the top. A good pop makes it less
    burst(under(s).leave, now, s.sand ? 0.018 + 0.001 * s.speed : 0.01 + 0.0008 * s.speed);
  }

  /** `strength` 0 to 1, `error` in seconds: early is negative. */
  function pop(strength, error, now, s) {
    const off = Math.abs(error);
    const loud = 0.3 + 0.7 * strength;
    if (error === 0 || error === HOP || Number.isNaN(error)) {
      // Nothing to be early or late for: a plain hop. A knock and a push, but no climb.
      ride.floor = 0.12;
      hit(shorts.slap, now, 0.26 * loud, 1.12, s.sand ? 1400 : 5000);
      hit(shorts.thump, now, 0.17 * loud, 1.7, 420);
      burst(under(s).hop, now, 0.03 * loud);
    } else if (off < PERFECT) {
      ride.floor = 0.07;
      hit(shorts.crisp, now, 0.55 * loud, 1, s.sand ? 7500 : 15000);
      hit(shorts.thump, now, 0.2 * loud, 1.8, 420);
      burst(under(s).climb, now, (s.sand ? 0.045 : 0.035) * loud);
    } else {
      // Just off, and it comes apart: a dull slap, then the push behind it. The further off, the
      // darker, the softer and the later. Too early sounds heavy and too late sounds hollow, so
      // you know which way to move your thumbs.
      const bad = ramp(off, PERFECT, LOST);
      const early = error < 0;
      const late = now + 0.02 + 0.045 * bad;
      ride.floor = mix(0.16, 0.28, bad);
      hit(shorts.slap, now, 0.24 * loud * (1 - bad), early ? 0.85 : 1.1, mix(1400, 600, bad));
      hit(shorts.dull, late, mix(0.28, 0.22, bad) * loud, early ? 0.85 : 1.25, mix(1300, 420, bad));
      if (early) hit(shorts.thump, late + 0.015, 0.15 * loud * (1 - 0.5 * bad), 1.25, 260);
      burst(ANY.sag, late, 0.03 * loud, 0, 1, mix(1, 0.55, bad));
    }
  }

  /** A glove closes on the edge of a ski. */
  function grab(now, s) {
    const left = s.grabL !== null;
    const right = s.grabR !== null;
    if (left || !right) hit(shorts.pat, now, 0.13, 1, 5200, 0);
    if (right) hit(shorts.pat, now + (left ? 0.018 : 0), 0.13, 1, 5200, 1);
  }

  /** And lets go. How long it is from this tick to the landing is how late you dared to. */
  function settle(s, now) {
    for (let i = 0; i < 2; i++) {
      const hold = i ? s.holdR : s.holdL;
      if (s.mode !== 1) holding[i] = false;
      else if (hold > 0.9) holding[i] = true;
      else if (holding[i] && hold < held[i]) {
        holding[i] = false;
        hit(shorts.tick, now, 0.1, 0.8, 4200, i);
      }
      held[i] = hold;
    }
  }

  return { takeoff, pop, grab, settle };
}
