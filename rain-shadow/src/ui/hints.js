// Who teaches you to ski: nobody but the one line on the left. Every lesson is one short sentence, said once, and only when
// you can use it right away: the pop a moment before your first jump, the spin before the next one, the rail when you come
// at a rail. Whoever does a thing by themselves is never told about it. And whoever stands still for a minute hears the
// keys again that get them going.

import { liftAt } from '../sim/lift.js';
import { GROUND, RAIL } from '../sim/legs.js';
import { isSand, pieces, railsNear } from '../sim/world.js';

const STUCK = 60; // seconds
const RUN_OUT = 7;
const PAUSE = 7; // seconds between two lessons
const SOON = [1.7, 5.5]; // seconds before a lip in which there is time to read and to do it
const BESIDE = 5; // meters off to the side at which a lip is still meant
const RAIL_AHEAD = [14, 22, 30, 38]; // meters
const LOOK = 0.25; // seconds between two looks at what lies ahead

const WORDS = {
  push: { keys: 'Tap Shift to push off.', pad: 'Tap A or Cross to push off.' },
  back: { keys: 'Press 2 to go back to your marker.', pad: 'D-pad down takes you back to your marker.' },
  pop: { keys: 'Hold Space, and let go at the edge.', pad: 'Squeeze both triggers, and let go at the edge.' },
  spin: { keys: 'Hold Q or E until the edge, and you spin.', pad: 'Hold a bumper until the edge, and you spin.' },
  grab: { keys: 'In the air, hold Z or X to grab a ski.', pad: 'In the air, hold one trigger to grab a ski.' },
  flip: { keys: 'Hold S as you let go of Space: a backflip.', pad: 'Pull the stick back as you let go: a backflip.' },
  rail: { keys: 'A rail: ski straight at it, hold Space, let go just before it.', pad: 'A rail: ski straight at it, squeeze, let go just before it.' },
  links: { keys: 'The black line is your time. Turn, hop or slash, and it fills up.', pad: 'The black line is your time. Turn, hop or slash, and it fills up.' },
  press: { keys: 'S and Down together: up on your tails.', pad: 'Both sticks back: up on your tails.' },
  flow: { keys: 'Fill the gray line: in flow, everything counts three times.', pad: 'Fill the gray line: in flow, everything counts three times.' },
  higher: { keys: 'Now the blue line: flow piles up. Next is five times.', pad: 'Now the blue line: flow piles up. Next is five times.' },
};
/** What is taught before a lip, one thing for every jump. */
const JUMPS = ['pop', 'spin', 'grab', 'flip'];

/**
 * `score` is play.score, `known` a set of lessons somebody has had before, and `learned(key)` is told about a new one.
 * Without a score nothing is said about combinations.
 */
export function makeHints(skier, devices, { score = null, known = new Set(), learned = () => {} } = {}) {
  let still = 0;
  let lift = null; // the one you are standing at
  const offered = new Set(); // everybody finds out about a lift once
  let skied = false;
  let out = -1; // seconds since you landed and began to roll out
  let alone = false; // just taken back without asking
  let fell = false; // a fall takes you back as well, and that teaches nobody the key
  let wait = 2; // seconds until the next lesson
  let look = 0;
  let lips = null; // every jump there is
  let ahead = null; // the next jump in front of you...
  let taught = null; // ...and the last one that something was said about

  const has = (key) => known.has(key);
  function done(key) {
    if (known.has(key)) return;
    known.add(key);
    learned(key);
  }
  function say(key, again = false) {
    if (has(key) && !again) return '';
    done(key);
    wait = PAUSE;
    return WORDS[key][devices.using];
  }

  /** Seconds until the next lip in front of you, or Infinity. */
  function lipAhead() {
    const { p, v } = skier;
    const l = Math.hypot(v.x, v.z) || 1;
    let least = Infinity;
    ahead = null;
    lips ||= pieces.filter((q) => q.lip && q.frame);
    for (let i = 0; i < lips.length; i++) {
      const { lip, frame } = lips[i];
      if ((v.x * frame.fx + v.z * frame.fz) / l < 0.85) continue;
      const x = lip.x - p.x;
      const z = lip.z - p.z;
      const on = (x * v.x + z * v.z) / l;
      if (on <= 0 || on >= least || Math.abs(x * v.z - z * v.x) / l > BESIDE) continue;
      least = on;
      ahead = lips[i];
    }
    return least / l;
  }

  /** Is there a rail in front of you that you could still get on? */
  function railAhead() {
    const { x, z } = skier.p;
    const l = Math.hypot(skier.v.x, skier.v.z) || 1;
    for (const far of RAIL_AHEAD) if (railsNear(x + (skier.v.x / l) * far, z + (skier.v.z / l) * far)) return true;
    return false;
  }

  /** The lesson for this moment, or ''. */
  function lesson(dt) {
    wait -= dt;
    if (wait > 0 || (look -= dt) > 0) return '';
    look = LOOK;
    if (skier.mode !== GROUND || skier.speed < 5 || isSand(skier.p.x, skier.p.z)) return '';
    const lip = skier.v ? lipAhead() : Infinity;
    const soon = lip < SOON[1];
    if (lip > SOON[0] && soon && ahead !== taught) {
      const key = JUMPS.find((k) => !has(k));
      if (key) {
        taught = ahead;
        return say(key);
      }
    }
    if (soon) return '';
    if (!has('rail') && skier.v && railAhead()) return say('rail');
    if (!score || !has('pop')) return ''; // one thing after another
    const { combo, flow } = score;
    if (combo.on && flow.level === 1 && !has('higher') && skier.time - flow.began > 3) return say('higher');
    if (combo.on && !flow.on) {
      if (!has('links')) return combo.left < 0.75 ? say('links') : '';
      if (!has('press') && combo.left < 0.8) return say('press');
      if (!has('flow') && combo.raw > flow.next * 0.2) return say('flow');
    }
    return '';
  }

  return {
    tell(type, a, b) {
      if (type === 'pop' && a > 0.7 && b !== 0.1) done('pop'); // found it. A tap or a hop on the way doesn't count
      else if (type === 'grab') done('grab');
      else if (type === 'rail') done('rail');
      else if (type === 'land' && b) {
        out = 0;
        if (skier.last?.degrees >= 160) done('spin');
        if (skier.flight?.dipsSeen > 0) done('flip');
      } else if (type === 'back') {
        out = -1;
        if (a === 1) alone = true;
        else if (a === 0 && !fell) done('back'); // found it. The map says "back" without a number
        fell = false;
      } else if (type === 'fall' || type === 'takeoff') {
        out = -1;
        fell = type === 'fall';
      }
    },
    /** What to say this frame, which is almost always nothing. */
    text(dt) {
      if (skier.pressed > 0.5) done('press');
      if (score?.flow.on) done('flow');
      if (score?.flow.level > 1) done('higher');
      // Without this one key a jump takes half a minute, with it eight seconds. So it is said once, as soon as
      // you roll out for a while or are taken back without asking.
      if (out >= 0) out += dt;
      if (alone || out > RUN_OUT) {
        alone = false;
        out = -1;
        const back = say('back');
        if (back) return back;
      }
      const here = skier.speed < 5 && skier.mode === GROUND ? liftAt(skier.p.x, skier.p.z) : null;
      if (here !== lift) {
        lift = here;
        if (here && !offered.has(here.key)) {
          offered.add(here.key);
          return `${devices.using === 'pad' ? 'Y or Triangle' : 'F'}: ${here.name} takes you ${here.reach > 20 ? 'to the other side' : 'up'}.`;
        }
      }
      if (skier.speed > 1.5 || skier.mode === RAIL) {
        still = 0;
        skied = true;
        return lesson(dt);
      }
      still += dt;
      if (still < STUCK) return '';
      still = 0;
      const m = skier.marker;
      const away = Math.hypot(skier.p.x - m.x, skier.p.z - m.z) > 8;
      return say(skied && away ? 'back' : 'push', true); // stuck again is stuck again
    },
  };
}
