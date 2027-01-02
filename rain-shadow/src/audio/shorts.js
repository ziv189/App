// Everything short: a pop, a slap, a burst of snow.
//
// "Make nothing new while skiing" (p.22). A browser's own way to play a short sound is to make a
// new source each time and throw it away. Here every part is made once, before the first run:
//
//   play   a sound that was drawn as a curve. A value climbs from -1 to 1 and reads along the
//          curve, like a needle in a groove. Send it round again and the sound plays again.
//   puff   a burst of noise: noise that is always running, let out for a moment through a filter
//          that slides from one pitch to another. Snow and sand flying up.

import { RATE } from './loops.js';
import { makeFilter, NOISE, passes } from './knobs.js';

/** `of` is how many can sound at once, `side` how far apart left and right ones sit. */
const PLAYERS = {
  thump: { of: 3, side: 0 },
  slap: { of: 4, side: 0.4 }, // two ends of two skis
  crisp: { of: 1, side: 0 },
  dull: { of: 1, side: 0 },
  clack: { of: 3, side: 0.5 },
  ring: { of: 3, side: 0.6 },
  knock: { of: 1, side: 0 },
  tick: { of: 2, side: 0.5 },
  plant: { of: 2, side: 0.15 },
  pat: { of: 2, side: 0.35 },
  clang: { of: 4, side: 0.25 }, // two skis, and the kink may come before the knock has rung out
  thunk: { of: 3, side: 0.25 },
};
const PUFFS = 8;

/**
 * Players for curves that were drawn: `table` is like PLAYERS, `to` is where they go. Answers { play, stop } and one entry
 * for every name in the table.
 */
export function makeNeedles(ctx, drawings, table, to) {
  const start = ctx.currentTime;
  const open = Math.min(18000, ctx.sampleRate * 0.45); // a headset may play nothing higher than 8 kHz

  function player(curve, side) {
    const needle = ctx.createConstantSource();
    needle.offset.value = -1;
    const groove = ctx.createWaveShaper();
    groove.curve = curve;
    const loud = ctx.createGain();
    loud.gain.value = 0;
    const filter = makeFilter(ctx, 'lowpass', open, 0.5);
    needle.connect(groove).connect(loud).connect(filter);
    if (side) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = side;
      filter.connect(pan).connect(to);
    } else filter.connect(to); // in the middle: both ears get all of it
    needle.start(start);
    return { needle: needle.offset, loud: loud.gain, hz: filter.frequency, free: 0 };
  }

  const needles = {};
  for (const name in table) {
    const { of, side } = table[name];
    const curve = drawings.get(name);
    const list = [];
    for (let i = 0; i < of; i++) list.push(player(curve, i % 2 ? side : -side));
    needles[name] = { list, next: 0, seconds: curve.length / RATE };
  }

  /**
   * Play a short sound at a moment. `speed` makes it shorter and higher, `bright` is where its
   * filter closes (Hz). `side` picks a left (0) or right (1) one, -1 whichever is next.
   */
  needles.play = (kind, when, level, speed = 1, bright = 18000, side = -1) => {
    const { list } = kind;
    const first = side < 0 ? kind.next : side;
    for (let i = 0; i < list.length; i += side < 0 ? 1 : 2) {
      const p = list[(first + i) % list.length];
      if (p.free > when) continue;
      if (side < 0) kind.next = (first + i + 1) % list.length;
      const lasts = kind.seconds / speed;
      p.free = when + lasts + 0.004;
      p.hz.setValueAtTime(Math.min(bright, open), when);
      p.loud.setValueAtTime(level, when);
      p.needle.setValueAtTime(-1, when);
      p.needle.linearRampToValueAtTime(1, when + lasts);
      return;
    }
    // All of them busy: three at once hide a fourth.
  };

  /** Whatever of this kind is sounding dies away now. */
  needles.stop = (kind, when) => {
    for (const p of kind.list) {
      if (p.free <= when) continue;
      p.loud.cancelScheduledValues(when);
      p.loud.setTargetAtTime(0, when, 0.01);
      p.free = when + 0.06;
    }
  };
  return needles;
}

export function makeShorts(ctx, drawings, noises, to) {
  const shorts = makeNeedles(ctx, drawings, PLAYERS, to);

  const puffs = [];
  for (let i = 0; i < PUFFS; i++) {
    const loud = ctx.createGain();
    loud.gain.value = 0;
    const filter = makeFilter(ctx, 'bandpass', 1000, 0.7);
    const pan = ctx.createStereoPanner();
    noises[i % 2].connect(loud).connect(filter).connect(pan).connect(to);
    puffs.push({ filter, loud: loud.gain, hz: filter.frequency, q: filter.Q, pan: pan.pan });
  }
  let nextPuff = 0;

  /** A burst of noise: a row of recipes.js. `side` is left -1 to right 1. */
  shorts.puff = (row, when, level, side, longer, higher) => {
    const p = puffs[nextPuff];
    nextPuff = (nextPuff + 1) % PUFFS;
    const from = row.from * higher;
    const until = row.to * higher;
    p.loud.cancelScheduledValues(when);
    p.hz.cancelScheduledValues(when);
    p.filter.type = row.kind;
    p.q.setValueAtTime(row.q, when);
    p.pan.setValueAtTime(side, when);
    p.hz.setValueAtTime(from, when);
    p.hz.setTargetAtTime(until, when, row.slide * longer * 0.5);
    p.loud.setTargetAtTime(level / NOISE / passes(row.kind, Math.sqrt(from * until), row.q), when, row.rise * 0.4);
    p.loud.setTargetAtTime(0, when + row.rise + row.hold, row.fall * longer);
  };

  /** Let every burst die away now. */
  shorts.quiet = (now) => {
    for (let i = 0; i < PUFFS; i++) {
      puffs[i].loud.cancelScheduledValues(now);
      puffs[i].loud.setTargetAtTime(0, now, 0.02);
    }
  };

  return shorts;
}
