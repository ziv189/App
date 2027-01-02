// One piece (or one short song) going round, on two decks. You hear one of them. The other is started in secret at another
// place, so that a moment from now it will be exactly on the beat, and then you hear that one: this is how a landing or a
// lip falls on the beat of the music and not beside it.
//
//   sources -> a switch for each track and deck -> how loud each track is -> out
//                                                  (bass and beat through one more: `low`)
//
// The browser can't move a source that is playing, and one that has stopped can't start again. So every jump uses up a few
// of them. They are made ahead of time, one in a frame, and never at the lip or on the landing (`stock`).

import { gain } from './tone.js';

const WHOLE = 'all'; // a song has only one track, and this is its name
const SPARE = 3; // sets of sources that wait
const SWITCH = 0.0013; // a third of the time it takes to go from one deck to the other
const FULL = 5; // the step at which everything is there. More than that are the levels of flow...
const FIRST = -6; // ...and on the first of them, which is that step, what only flow has still holds back, dB
const AHEAD = 0.008; // the sound machine works this far ahead of its own clock

/** `names` are the tracks there can be. */
export function makePlayer(ctx, names, to) {
  const all = [...names, WHOLE];
  const bus = (value, next) => {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(next);
    return node;
  };
  const out = bus(0, to);
  const low = bus(1, out);
  const loud = {};
  for (const name of all) loud[name] = bus(name === WHOLE ? 1 : 0, name === 'bass' || name === 'beat' ? low : out);
  const makeDeck = () => {
    const d = { nodes: {}, switches: {}, on: false, t0: 0, p0: 0 };
    for (const name of all) d.switches[name] = bus(0, loud[name]);
    return d;
  };
  const decks = [makeDeck(), makeDeck()];
  let heard = decks[0];
  let other = decks[1];
  let tape = null; // { seconds, from, to, buffers: { name: AudioBuffer } }
  let spare = []; // [name, node]
  let old = []; // [when it may go, node]
  let waiting = false; // is the other deck running in secret?

  function make(name) {
    const node = ctx.createBufferSource();
    node.buffer = tape.buffers[name];
    node.loop = true;
    node.loopStart = tape.from;
    node.loopEnd = tape.to;
    return node;
  }

  function take(name) {
    const i = spare.findIndex((s) => s[0] === name);
    return i < 0 ? make(name) : spare.splice(i, 1)[0][1];
  }

  /** Where a deck is on its tape at a moment. */
  function placeOf(d, t) {
    const p = d.p0 + t - d.t0;
    if (p < tape.to) return p;
    return tape.from + ((p - tape.from) % (tape.to - tape.from));
  }

  function run(d, when, at) {
    d.on = true;
    d.t0 = when;
    d.p0 = at;
    for (const name in tape.buffers) start(d, name, when, at);
  }

  function start(d, name, when, at) {
    const node = take(name);
    node.connect(d.switches[name]);
    node.start(when, Math.max(0, at));
    d.nodes[name] = node;
  }

  function halt(d, when) {
    d.on = false;
    for (const name in d.nodes) {
      d.nodes[name].stop(when);
      old.push([when + 0.2, d.nodes[name]]);
    }
    d.nodes = {};
  }

  const turn = (d, on, when, glide = SWITCH) => {
    for (const name of all) {
      const { gain: g } = d.switches[name];
      g.cancelScheduledValues(when);
      g.setTargetAtTime(on, when, glide);
    }
  };

  const player = {
    out: out.gain, low: low.gain,
    get tape() {
      return tape;
    },
    get playing() {
      return tape !== null && heard.on;
    },

    /** Put a tape in. It may still be missing tracks: they come in with arrive(). */
    load(t) {
      player.stop(ctx.currentTime);
      spare = [];
      tape = { from: 0, to: t.seconds, ...t };
    },

    /** Play from a place on the tape, in seconds. */
    start(when, at = 0) {
      when = Math.max(when, ctx.currentTime + AHEAD);
      player.forget();
      run(heard.on ? other : heard, when, at);
      if (other.on) {
        waiting = true;
        player.cut(when);
      } else turn(heard, 1, when);
    },

    /** One more track has been drawn. */
    arrive(name, buffer) {
      tape.buffers[name] = buffer;
      if (!heard.on) return;
      const when = ctx.currentTime + 0.06;
      for (const d of decks) if (d.on) start(d, name, when, placeOf(d, when));
    },

    /** Where the one you hear is, in seconds. */
    place: (t) => (heard.on ? placeOf(heard, t) : 0),

    /** Get the other deck going, unheard, so that at `when` it will be at `at`. False if it is too late for that. */
    ready(when, at) {
      const from = Math.max(ctx.currentTime + AHEAD, when - 0.25);
      if (from > when - 0.004 || !heard.on) return false;
      player.forget();
      let p = at - (when - from);
      if (p < 0) p += tape.to - tape.from;
      run(other, from, p);
      waiting = true;
      return true;
    },

    get waiting() {
      return waiting;
    },

    /** How far the waiting deck is from where it should be, in seconds, if the moment is now. */
    off: (now, at) => placeOf(other, now) - at,

    /** Now it is the other one you hear. */
    cut(when) {
      if (!waiting) return;
      waiting = false;
      turn(other, 1, when);
      turn(heard, 0, when);
      halt(heard, when + 0.02);
      [heard, other] = [other, heard];
    },

    /** It didn't come to that. */
    forget() {
      if (other.on) halt(other, ctx.currentTime);
      waiting = false;
    },

    /** How loud each track is for a step of the combination, in `glide` seconds. */
    levels(layers, step, when, glide) {
      for (const name of names) {
        const db = layers[name][Math.min(step, FULL)] + (name === 'flow' && step === FULL ? FIRST : 0);
        loud[name].gain.cancelScheduledValues(when);
        loud[name].gain.setTargetAtTime(db <= -90 ? 0 : gain(db), when, glide);
      }
    },

    fade(goal, when, glide) {
      out.gain.cancelScheduledValues(when);
      out.gain.setTargetAtTime(goal, when, glide);
    },

    /** The whole thing runs down like a tape somebody puts a thumb on. It won't come back: cut() away from it. */
    sag(when, seconds) {
      for (const name in heard.nodes) {
        const { playbackRate } = heard.nodes[name];
        playbackRate.setValueAtTime(1, when);
        playbackRate.linearRampToValueAtTime(0.45, when + seconds);
      }
    },

    stop(when) {
      for (const d of decks) if (d.on) halt(d, when);
      waiting = false;
    },

    /** Once a frame, while nothing is happening: one source more for later, and the used ones go. */
    stock() {
      if (old.length && old[0][0] < ctx.currentTime) old.shift()[1].disconnect();
      if (!tape) return;
      for (const name in tape.buffers) {
        let n = 0;
        for (const s of spare) if (s[0] === name) n++;
        if (n < SPARE) {
          spare.push([name, make(name)]);
          return;
        }
      }
    },

    /** Take the tape out and let go of the memory. */
    empty() {
      player.stop(ctx.currentTime);
      spare = [];
      tape = null;
    },
  };
  return player;
}
