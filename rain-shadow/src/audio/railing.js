// A rail, heard: the knock and the ring when your skis meet it, a tick from each ski at every kink, two more when they
// come down again after a swap. And then nothing, the moment you leave (p.71). The scrape in between is in hard.js.

import { makeTicks } from '../sim/railtick.js';
import { mix, ramp } from '../sim/vec.js';
import { hardUnder, PLASTIC, STEEL, WOOD } from './hard.js';
import { ANY, SNOW } from './recipes.js';

export function makeRailing(rig, ride, { shorts, random, either, hit, burst }) {
  const ticks = makeTicks();
  const coming = { now: false, drop: 0.5 };
  let round = 0; // 1 while the skis swing round above it

  /** One ski on it. `bright` is where the sound stops (Hz), for steel. */
  function ski(what, when, level, speed, bright, side) {
    if (what === PLASTIC) hit(shorts.thunk, when, level * 1.15, speed, bright * 0.42, side);
    else if (what === WOOD) hit(shorts.knock, when, level * 1.1, speed * 1.25, bright * 0.5, side);
    else hit(shorts.clang, when, level, speed * (what === STEEL ? 1 : 0.5), bright, side);
  }

  /** Told of it a moment before the shot knows what it is made of. */
  function touch(drop) {
    coming.now = true;
    coming.drop = drop;
  }

  function land(drop, now, s) {
    const what = hardUnder(s);
    const big = Math.min(1, Math.pow(Math.max(0, drop) / 1.8, 0.6)); // 0 if you simply ski onto it
    const first = either();
    const later = now + 0.01 + 0.028 * random(); // never both skis at once
    rig.touch(1, now + 0.012, 0.006);
    ski(what, now, 0.13 + 0.17 * big, 1, 3400 + 2600 * big, first);
    ski(what, later, 0.09 + 0.13 * big, 1.07, 3000 + 2200 * big, 1 - first);
    hit(shorts.slap, now, 0.06 + 0.2 * big, 1.05, what === STEEL ? 4200 : 2200, first);
    if (big > 0.05) {
      hit(shorts.thump, now, 0.04 + 0.34 * big, mix(1.5, 1.05, big), 340);
      burst(ANY.cloth, now + 0.03, 0.008 + 0.022 * big);
    }
  }

  function swap(now) {
    burst(ANY.cloth, now + 0.03, 0.014);
  }

  /** `popped` 0 if it just ran out. */
  function leave(popped, now) {
    rig.touch(0, now);
    ride.floor = mix(0.28, 0.1, popped);
    round = 0;
    burst(SNOW.leave, now, 0.005 + 0.01 * popped); // the bit of snow that lay there
    if (popped <= 0) return;
    const loud = 0.3 + 0.7 * popped;
    hit(shorts.slap, now, 0.2 * loud, 1.15, 4600);
    hit(shorts.thump, now, 0.13 * loud, 1.7, 420);
  }

  function settle(s, now) {
    if (coming.now && s.mode === 3) {
      coming.now = false;
      land(coming.drop, now, s);
    } else if (s.mode !== 3) coming.now = false;
    const kink = Math.abs(ticks(s));
    if (s.mode !== 3) return;
    const what = hardUnder(s);
    if (kink > 0) {
      ski(what, now, 0.05 + 0.13 * kink, 1.45, 3400 + 2800 * kink, -1);
      hit(shorts.tick, now, 0.1 + 0.12 * kink, 0.9, 5600);
    }
    const turning = s.railTime > 0.3 ? ramp(Math.abs(s.swing), 3, 9) : 0;
    if (round > 0.5 && turning < 0.25) {
      round = 0;
      ski(what, now, 0.11, 1.05, 3600, 0);
      ski(what, now + 0.02 + 0.02 * random(), 0.09, 1.12, 3300, 1);
    } else round = Math.max(round, turning);
  }

  return { touch, swap, leave, settle };
}
