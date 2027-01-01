// "Button hints: none. If you are stuck for a minute, somebody says it once over the radio."
// (p.7) Nobody has a voice in stage 1, so it is the one line on the left. Each is said once,
// and again only to somebody who has been standing still for a whole minute.

import { liftAt } from '../sim/lift.js';
import { isSand } from '../sim/world.js';

const STUCK = 60; // seconds
const RUN_OUT = 7;

export function makeHints(skier, devices) {
  const SAY = {
    push: { keys: 'Tap Shift to push off.', pad: 'Tap A or Cross to push off.', said: false },
    back: { keys: 'Press 2 to go back to your marker.', pad: 'D-pad down takes you back to your marker.', said: false },
    pop: { keys: 'Hold Space on the way in. Let go at the edge.', pad: 'Squeeze the triggers on the way in. Let go at the edge.', said: false },
  };
  let still = 0;
  let lift = null; // the one you are standing at
  const offered = new Set(); // everybody finds out about a lift once
  let dull = 0; // seconds of jumping without a single pop
  let skied = false;
  let out = -1; // seconds since you landed and began to roll out
  let alone = false; // just taken back without asking
  let fell = false; // a fall takes you back as well, and that teaches nobody the key

  const say = (hint, again = false) => {
    if (hint.said && !again) return '';
    hint.said = true;
    return hint[devices.using];
  };

  return {
    tell(type, a, b) {
      if (type === 'pop' && a > 0.7 && b !== 0.1) {
        SAY.pop.said = true; // found it. A tap or a hop on the way doesn't count
        dull = 0;
      } else if (type === 'land' && b) out = 0;
      else if (type === 'back') {
        out = -1;
        if (a === 1) alone = true;
        else if (a === 0 && !fell) SAY.back.said = true; // found it. The map says "back" without a number
        fell = false;
      } else if (type === 'fall' || type === 'takeoff') {
        out = -1;
        fell = type === 'fall';
      }
    },
    /** What to say this frame, which is almost always nothing. */
    text(dt) {
      // Without this one key a jump takes half a minute, with it eight seconds. So it is said once, as soon as
      // you roll out for a while or are taken back without asking.
      if (out >= 0) out += dt;
      if (alone || out > RUN_OUT) {
        alone = false;
        out = -1;
        return say(SAY.back);
      }
      const here = skier.speed < 5 && skier.mode === 0 ? liftAt(skier.p.x, skier.p.z) : null;
      if (here !== lift) {
        lift = here;
        if (here && !offered.has(here.key)) {
          offered.add(here.key);
          return `${devices.using === 'pad' ? 'Y or Triangle' : 'F'}: ${here.name} takes you ${here.reach > 20 ? 'to the other side' : 'up'}.`;
        }
      }
      if (skier.speed > 1.5) {
        still = 0;
        skied = true;
        dull += dt;
        if (dull < STUCK || SAY.pop.said || isSand(skier.p.x, skier.p.z) || skier.mode !== 0 || skier.lipIn < 6) return '';
        return say(SAY.pop);
      }
      still += dt;
      if (still < STUCK) return '';
      still = 0;
      const m = skier.marker;
      const away = Math.hypot(skier.p.x - m.x, skier.p.z - m.z) > 8;
      return say(skied && away ? SAY.back : SAY.push, true); // stuck again is stuck again
    },
  };
}
