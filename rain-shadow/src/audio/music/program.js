// What is on the air: one of our pieces, a short song that goes round, or a long one that is played to its end. music.js
// treats all three the same way and asks each of them only for what it can do.
//
//   { name, tracks, beat, first, drops, left(), ... }   `beat` is 0 if there is nothing to fall on
//
// A long song would fill 90 MB if it were taken apart, so the browser plays it itself (an <audio> element). It can't be moved
// without a gap. So the beat is met by playing it a hair faster or slower while you are in the air.

import { gain } from './tone.js';

const LOUD = -14; // dB: what the loud parts of a song are brought to. Our own pieces are there at full music
const BEND = 0.04; // how much faster or slower a long song may go

/** How much a song has to be turned up or down, in dB. Nobody wants to reach for a knob between two songs. */
export function trimOf(song) {
  if (!song || !Number.isFinite(song.level)) return 0;
  const room = 20 * Math.log10(Math.max(song.peak, 0.05)); // peaks may reach 6 dB over the top, the limiter takes those
  return Math.max(-12, Math.min(9, LOUD - song.level, 6 - room));
}

/** One of our pieces, or a short song, on a player. `tape` is { name, seconds, buffers }. */
export function onPlayer(player, tape, about, song = null) {
  const sure = !song || song.sure >= 0.25;
  const loop = song?.loop;
  const program = {
    name: tape.name, tape, tracks: !song, song, way: about?.way || null, layers: about?.layers || null,
    beat: sure ? 60 / (song || about).bpm : 0, swing: about?.swing ?? 0.5,
    first: song ? (loop ? loop.from : song.first) : 0,
    drops: about ? about.drops : loop ? [loop.from] : song.drop !== null ? [song.drop] : [],
    notes: song?.notes || null,
    start(when, at = 0) {
      player.load(loop ? { ...tape, from: loop.from, to: loop.to } : tape);
      player.start(when, at);
    },
    place: (t) => player.place(t),
    left: () => Infinity, // it goes round
    ready: (when, at) => player.ready(when, at),
    off: (now, at) => player.off(now, at),
    get waiting() {
      return player.waiting;
    },
    cut: (when) => player.cut(when),
    forget: () => player.forget(),
    bend() {},
    levels: (step, when, glide) => program.tracks && player.levels(program.layers, step, when, glide),
    low: (db, when, glide) => {
      player.low.cancelScheduledValues(when);
      player.low.setTargetAtTime(gain(db), when, glide);
    },
    fade: (on, when, glide) => player.fade(on ? gain(song ? trimOf(song) : 0) : 0, when, glide),
    sag: (when, seconds) => player.sag(when, seconds),
    arrive: (name, buffer) => player.arrive(name, buffer),
    stock: () => player.stock(),
    stop: (when) => player.stop(when),
    empty: () => player.empty(),
  };
  return program;
}

/** A long song on an <audio> element. `line` is { el, gain } from makeLines, `url` where the browser finds it. */
export function onLine(line, name, url, song) {
  const { el } = line;
  const program = {
    name, tape: null, tracks: false, way: null, layers: null, waiting: false,
    song: null, beat: 0, first: 0, drops: [], notes: null,
    /** What has been found out about the song, perhaps while it plays. */
    learn(heard) {
      program.song = heard;
      if (!heard) return;
      program.beat = heard.sure >= 0.25 ? 60 / heard.bpm : 0;
      program.first = heard.first;
      program.drops = [...new Set([...(heard.drop !== null ? [heard.drop] : []), ...heard.loud.map((l) => l[0])])].sort((a, b) => a - b);
      program.notes = heard.notes || null;
    },
    start(when, at = 0) {
      if (el.src !== url) el.src = url;
      el.playbackRate = 1;
      el.preservesPitch = true;
      if (at > 0) program.seek(at);
      program.wake();
    },
    wake() {
      if (!el.ended) el.play()?.catch?.(() => {}); // refused until somebody clicks: then it is asked again
    },
    seek(at) {
      try {
        el.currentTime = Math.max(0, at);
      } catch {} // not loaded far enough yet
    },
    place: () => el.currentTime,
    left: () => (el.ended ? 0 : Number.isFinite(el.duration) ? el.duration - el.currentTime : Infinity),
    ready: () => false,
    off: () => 0,
    cut() {
      el.playbackRate = 1;
    },
    forget() {
      el.playbackRate = 1;
    },
    /** Be at `at` in `seconds` seconds, as far as that goes. */
    bend(seconds, at) {
      const off = at - (el.currentTime + seconds);
      el.playbackRate = 1 + Math.max(-BEND, Math.min(BEND, off / Math.max(0.2, seconds)));
    },
    levels() {},
    low() {},
    fade: (on, when, glide) => {
      line.gain.cancelScheduledValues(when);
      line.gain.setTargetAtTime(on ? gain(trimOf(program.song)) : 0, when, glide);
    },
    sag() {},
    arrive() {},
    stock() {},
    stop() {
      el.pause();
    },
    empty() {
      el.pause();
      el.removeAttribute('src');
      el.load?.(); // lets go of the file
    },
  };
  program.learn(song);
  return program;
}

/** Two <audio> elements, made once, that take turns. Null if the browser won't have them in the sound machine. */
export function makeLines(ctx, to, makeElement) {
  try {
    return [0, 1].map(() => {
      const el = makeElement();
      el.preload = 'auto';
      const node = ctx.createGain();
      node.gain.value = 0;
      ctx.createMediaElementSource(el).connect(node).connect(to);
      return { el, gain: node.gain };
    });
  } catch {
    return null;
  }
}
