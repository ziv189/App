// What the points sound like. All of it is tiny, and all of it is in tune with whatever plays: the notes come from the chord
// of the music at that very moment.
//
//   points.up(times)    the multiplier goes up
//   points.count(sum)   a combination is yours
//   points.lost()       or it is gone
//
// stepOf() is how far the combination has come, for the music. sound.js says when.

import { PING } from './music/strikes.js';
import { makeNeedles } from './shorts.js';

const TABLE = { ping: { of: 7, side: 0.28 }, sag: { of: 2, side: 0 } };
const pitch = (note) => 2 ** ((note - PING) / 12);

/** How far the music should open: nothing, the first trick, x2, x3 and x4, x5 and up, and the four levels of flow. */
export function stepOf(score) {
  const { combo, flow } = score;
  // While a dive waits for its moment the music stays on the level that you see, and that is never less than the first.
  if (flow.on) return 4 + (flow.waits ? Math.max(1, flow.shown ?? 1) : Math.max(1, flow.level || 1));
  if (!combo.on) return 0;
  return combo.times >= 5 ? 4 : combo.times >= 3 ? 3 : combo.times >= 2 ? 2 : 1;
}

/** How long it takes to count so many points into the total, in seconds: the sound and the number on the screen. */
export const countTime = (points) => 0.07 * rungs(points) + 0.1;
const rungs = (points) => (points > 0 ? Math.max(2, Math.min(12, Math.round(Math.log10(points) * 2 - 2))) : 0);

export function makePoints(ctx, drawings, music, to) {
  const needles = makeNeedles(ctx, drawings, TABLE, to);
  const ping = (note, when, level, bright = 7000, side = -1) => needles.play(needles.ping, when, level, pitch(note), bright, side);

  const points = {
    /** Counted into the total: up the chord, one rung for every step, and two notes at the top that stay. */
    count(sum, now = ctx.currentTime) {
      const n = rungs(sum);
      if (!n) return 0;
      const notes = music.notes(64, n + 2);
      for (let i = 0; i < n; i++) ping(notes[i], now + 0.07 * i, 0.03 + (0.03 * i) / n, 4500 + 250 * i);
      const end = now + 0.07 * n;
      ping(notes[n], end, 0.075, 8000, 0);
      ping(notes[n + 1], end + 0.012, 0.055, 8000, 1);
      return countTime(sum);
    },

    /** The multiplier goes up: one note, a step higher every time. */
    up(times, now = ctx.currentTime) {
      const i = Math.max(0, Math.min(8, Math.round(times) - 2));
      const note = music.notes(69, 9)[i];
      ping(note, now, 0.075, 9000);
      ping(note + 12, now + 0.055, 0.022, 9000);
    },

    /** The combination is gone: two notes going down, and the last one sags. */
    lost(now = ctx.currentTime) {
      const [low, high] = music.notes(55, 2);
      needles.play(needles.sag, now, 0.1, pitch(high), 1800);
      needles.play(needles.sag, now + 0.16, 0.13, pitch(low), 1300);
    },
  };
  return points;
}
