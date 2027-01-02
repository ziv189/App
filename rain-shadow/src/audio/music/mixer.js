// The way the music goes from its tapes to your ears, and everything that is turned on that way.
//
//   two players -+                                                            extras (heart, sub, kick) -+
//   two songs ---+-> low shelf -> low-pass, low-pass -> high-pass -> gate ------------------------------+-> limiter -> half in ../rig.js
//
// It has a limiter of its own: in the one of the game every kick drum would push the skis down. Nothing in here decides
// anything. music.js says what it should sound like, and this turns the knobs.

import { makeFilter } from '../knobs.js';
import { makeNeedles } from '../shorts.js';
import { PING } from './strikes.js';
import { TRACKS } from './way.js';
import { makePlayer } from './player.js';
import { gain } from './tone.js';

const EXTRAS = {
  heart: { of: 3, side: 0 }, sub: { of: 2, side: 0 }, boot: { of: 2, side: 0 }, boom: { of: 1, side: 0 },
  crackle: { of: 2, side: 0.4 }, climb: { of: 1, side: 0 }, crash: { of: 2, side: 0.15 },
  // only for the higher levels of flow
  blood: { of: 3, side: 0.12 }, breath: { of: 1, side: 0 }, throb: { of: 3, side: 0.08 }, ping: { of: 8, side: 0.62 },
  threadLow: { of: 4, side: 0.3 }, threadMid: { of: 6, side: 0.55 }, threadHigh: { of: 6, side: 0.75 },
};
export const OPEN = 18000;

/** A knob that remembers where it was sent, so that it isn't sent there again sixty times a second. */
function makeDial(param, at) {
  let goal = at;
  param.value = at;
  return {
    get goal() {
      return goal;
    },
    to(value, when, glide) {
      if (Math.abs(value - goal) <= Math.abs(goal) * 0.002) return;
      goal = value;
      param.cancelScheduledValues(when);
      param.setTargetAtTime(value, when, glide);
    },
  };
}

export function makeMixer(ctx, drawings, to) {
  const open = Math.min(OPEN, ctx.sampleRate * 0.45);
  const bus = (value, next) => {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(next);
    return node;
  };
  const level = bus(0.53, to); // full music ends up at about -20 dB, and the skis are still to be heard over it
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 6;
  limiter.ratio.value = 4;
  limiter.attack.value = 0.005;
  limiter.release.value = 0.12;
  limiter.connect(bus(0.62, level)); // takes back what the browser adds on its own (see ../rig.js)
  const extras = bus(1, limiter);
  const gate = bus(1, limiter);
  // Two gentle low-passes, one after the other, close like one steep one.
  const high = makeFilter(ctx, 'highpass', 10, 0.7);
  const second = makeFilter(ctx, 'lowpass', open, 1.3);
  const first = makeFilter(ctx, 'lowpass', open, 0.54);
  const shelf = makeFilter(ctx, 'lowshelf', 120, 0.7);
  shelf.connect(first).connect(second).connect(high).connect(gate);
  const needles = makeNeedles(ctx, drawings, EXTRAS, extras);
  const hz = [makeDial(first.frequency, open), makeDial(second.frequency, open)];

  const mixer = {
    ctx, input: shelf, needles,
    players: [makePlayer(ctx, TRACKS, shelf), makePlayer(ctx, TRACKS, shelf)],
    all: makeDial(gate.gain, 1),
    cut: makeDial(high.frequency, 10), // what is lower than this goes away
    low: makeDial(shelf.gain, 0), // dB, for songs, which have no bass of their own to turn down
    level: makeDial(level.gain, 0.53),
    /** Nothing above this pitch. */
    dark(f, when, glide) {
      f = Math.min(f, open);
      for (const dial of hz) dial.to(f, when, glide);
    },
    get hz() {
      return hz[0].goal;
    },
    /** One of the extras. `db` is its peak before the limiter. */
    hit: (name, when, db, speed = 1, bright = OPEN) => needles.play(needles[name], when, gain(db), speed, bright, -1),
    /** A small bell on a note, in the left ear (0) or in the right one (1). */
    glass: (when, db, note, side) => needles.play(needles.ping, when, gain(db), 2 ** ((note - PING) / 12), 9000, side),
    quiet: (name, when) => needles.stop(needles[name], when),
  };
  return mixer;
}
