// The small things that link one jump to the next: up on one end of your skis, a slash, a tap with the tips, and the moment
// in the air when you see that it will be all right.
//
// A press and a slash go on for a while. The skier doesn't say when they begin, so this watches the shot: `pressed` and
// `slashed` are the seconds they have lasted.

import { ramp } from '../sim/vec.js';
import { ANY, under } from './recipes.js';

const PRESSED = 0.05; // seconds before it is a press and not a wobble...
const BENT = 0.35; // ...and until the skis are bent so far that they give something back
const SLASHED = 0.08;

export function makeMarks(rig, ride, { shorts, hit, burst }) {
  const m = { pressed: 0.5, end: 0.5, slashed: 0.5, side: 0.5 };
  m.pressed = m.end = m.slashed = m.side = 0;

  /** Once a frame. */
  function settle(s, now) {
    const pressed = s.mode === 0 ? s.pressed || 0 : 0;
    const slashed = s.mode === 0 ? s.slashed || 0 : 0;
    const going = ramp(s.speed, 2, 12);
    if (pressed > PRESSED && m.pressed <= PRESSED) {
      // The other end comes up, and all of you is on this one: a creak, and the snow under it packs.
      m.end = Math.sign(s.pressing || 1);
      burst(ANY.bend, now, 0.05 * (0.5 + 0.5 * going), 0, 1, m.end > 0 ? 1.15 : 0.85);
      hit(shorts.thump, now + 0.03, 0.07, 1.5, 320);
      hit(shorts.tick, now + 0.01, 0.07, 0.6, 2600);
    } else if (pressed === 0 && m.pressed > PRESSED && s.mode === 0) {
      // Down again. Bent skis slap, and the longer they were bent the harder.
      const back = ramp(m.pressed, 0.05, BENT);
      hit(shorts.slap, now, 0.05 + 0.13 * back, m.end > 0 ? 1.1 : 0.9, 3000 + 2500 * back);
      hit(shorts.thump, now, 0.05 + 0.06 * back, 1.6, 360);
      burst(under(s).hop, now + 0.01, 0.022 * back);
    }
    // Across the hill: one wide tear, and a sheet of snow that comes down after it is over. The scrape itself is in snow.js.
    if (slashed > SLASHED && m.slashed <= SLASHED) {
      m.side = s.edgeL + s.edgeR > 0 ? 0.35 : -0.35;
      burst(ANY.slash, now, 0.085 * (0.3 + 0.7 * going), m.side);
      hit(shorts.thump, now, 0.1 * going, 1.35, 380);
      ride.spray = Math.max(ride.spray, 0.7 * going);
    } else if (slashed === 0 && m.slashed > SLASHED) burst(ANY.falls, now + 0.03, 0.035 * (0.3 + 0.7 * going), -m.side, 1 + Math.min(1, m.slashed));
    m.pressed = pressed;
    m.slashed = slashed;
  }

  /** The tips touch something on the way past: two light knocks, the second one higher. */
  function tap(now, s, side = 0) {
    const ear = side < 0 ? 0 : side > 0 ? 1 : -1;
    hit(shorts.slap, now, 0.16, 1.5, 6500, ear);
    hit(shorts.tick, now + 0.004, 0.14, 0.85, 8000, ear);
    hit(shorts.clack, now + 0.035, 0.07, 1.25, 7000, ear);
  }

  /** Found the ground: one short breath in, and for a moment the wind is gone. */
  function spot(now) {
    ride.spot = 0.15;
    burst(ANY.breath, now, 0.04, 0);
  }

  return { settle, tap, spot };
}
