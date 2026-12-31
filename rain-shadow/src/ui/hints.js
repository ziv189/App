// "Button hints: none. If you are stuck for a minute, somebody says it once over the radio."
// (p.7) Nobody has a voice in stage 1, so it is the one line on the left. Each is said once.

import { isSand } from '../sim/world.js';

const STUCK = 60; // seconds

export function makeHints(skier, devices) {
  const SAY = {
    push: { keys: 'Tap Shift to push off.', pad: 'Tap A or Cross to push off.', said: false },
    back: { keys: 'Press 2 to go back to your marker.', pad: 'D-pad down takes you back to your marker.', said: false },
    pop: { keys: 'Hold Space on the way in. Let go at the edge.', pad: 'Squeeze the triggers on the way in. Let go at the edge.', said: false },
  };
  let still = 0;
  let dull = 0; // seconds of jumping without a single pop
  let skied = false;

  const say = (hint) => {
    if (hint.said) return '';
    hint.said = true;
    return hint[devices.using];
  };

  return {
    tell(type) {
      if (type === 'pop') {
        SAY.pop.said = true; // found it
        dull = 0;
      }
    },
    /** What to say this frame, which is almost always nothing. */
    text(dt) {
      if (skier.speed > 1.5) {
        still = 0;
        skied = true;
        dull += dt;
        if (dull < STUCK || SAY.pop.said || isSand(skier.p.x) || skier.mode !== 0 || skier.lipIn < 6) return '';
        return say(SAY.pop);
      }
      still += dt;
      if (still < STUCK) return '';
      still = 0;
      const m = skier.marker;
      const away = Math.hypot(skier.p.x - m.x, skier.p.z - m.z) > 8;
      return say(skied && away ? SAY.back : SAY.push);
    },
  };
}
