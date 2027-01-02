// When the dive begins, how long it takes, and how fast the mountain runs meanwhile. Nothing is drawn in here, so a test can
// play all of it in no time.
//
// The dive is for the moment after a combination got big enough for flow. It must not cost anybody the run: it waits until you
// stand on the snow with nothing coming for a while, or until you hang at the top of a long jump. Then the mountain nearly
// stops, and you come out where you went in.

import { ramp } from '../../sim/vec.js';

/** Seconds at which each shot begins. `free` is when the mountain runs again as it should. */
export const LONG = { iris: 0.4, brain: 0.95, ribs: 1.5, out: 2.05, end: 2.4, free: 2.7 };
/** Once in a run is enough for all of it. After that: eye, one heartbeat, out. */
export const SHORT = { iris: 0.22, brain: 0.52, ribs: 0.52, out: 0.85, end: 1.15, free: 1.45 };

/** The heart beats once in there, lub and dub, and is counted back from the end, as in audio/music/music.js. */
export const lub = (shots) => shots.end - 0.85;
const thump = (t) => (t < 0 ? 0 : Math.min(1, t / 0.06) * Math.exp(-Math.max(0, t - 0.06) / 0.11));
export const pulse = (t) => Math.max(thump(t), 0.62 * thump(t - 0.27));

const ALMOST = 0.02; // how fast the mountain runs in there. Never nothing at all, or the cloth would take it for a cut
const STOPS = 0.12; // seconds
const SETTLED = 0.25; // seconds on the snow after a landing
const CLEAR = 1.2; // and nothing to do for so long
const PATIENCE = 7; // seconds of waiting for a good moment. Then flow begins without the pictures
const DEEP = 0.5; // how much slower the top of a long jump is
const smooth = (x) => x * x * (3 - 2 * x);

export function makeWhen() {
  let ground = 0; // seconds on the snow
  const when = {
    waits: false, // flow is on, and the dive hasn't been yet
    waited: 0,
    t: -1, // seconds into the dive, or -1
    shots: LONG,
    dives: 0, // in this run
    steady: false,

    /** Flow has begun. */
    wish() {
      when.waits = true;
      when.waited = 0;
    },
    /** It is over, before or after the dive. */
    drop() {
      when.waits = false;
      when.t = -1;
    },
    /** A new run: the long one is for the first time again. */
    fresh() {
      when.drop();
      when.dives = 0;
      ground = 0;
    },

    /** Is this a moment to look away? `free(s)` says whether anything stands in the way of the next second. */
    good(s, free) {
      if (s.going > 0) return false; // on the way to somewhere else
      if (s.mode === 0) return ground > SETTLED && s.lipIn > CLEAR && s.shaky < 0.35 && s.pivot === 0 && s.speed > 3 && free(s);
      if (s.mode !== 1 || s.hand !== 0) return false;
      return s.airTime + s.landIn > 1.5 && Math.abs(s.v.y) < 1.6 && s.landIn > 0.7;
    },

    /** After every picture. Answers 'dive' when it begins, 'late' if there was no good moment, 'free' when it is all over. */
    next(dt, s, free) {
      ground = s.mode === 0 ? ground + dt : 0;
      if (when.t >= 0) {
        when.t += dt;
        if (when.t < when.shots.free) return '';
        when.t = -1;
        return 'free';
      }
      if (!when.waits) return '';
      when.waited += dt;
      if (when.good(s, free)) {
        when.waits = false;
        when.shots = when.dives++ > 0 || when.steady ? SHORT : LONG;
        when.t = 0;
        return 'dive';
      }
      if (when.waited < PATIENCE) return '';
      when.waits = false;
      return 'late';
    },

    /**
     * Any key: straight to the way out. Answers whether there was anything to skip. Hands that are skiing are always pressing
     * something, so in the first moment it doesn't count, or nobody would ever see the long one.
     */
    skip() {
      if (when.t < (when.shots === LONG ? 0.5 : 0.2) || when.t >= when.shots.out) return false;
      when.t = when.shots.out;
      return true;
    },

    /** How fast the mountain runs, 1 is as always. `level` is how much of flow there is, 0 to 1. */
    rate(s, level) {
      const { t, shots } = when;
      if (t >= 0) {
        if (t < shots.out) return Math.max(ALMOST, 1 - smooth(Math.min(1, t / STOPS)) * (1 - ALMOST));
        return ALMOST + (1 - ALMOST) * smooth(Math.min(1, (t - shots.out) / (shots.free - shots.out)));
      }
      if (level <= 0 || s.mode !== 1 || s.hand !== 0) return 1;
      return 1 - DEEP * level * Math.exp(-((s.v.y / 2.2) ** 2)) * ramp(s.airTime + s.landIn, 1.1, 1.6);
    },
  };
  return when;
}
