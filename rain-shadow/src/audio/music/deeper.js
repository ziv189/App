// What the higher levels of flow have that the pieces don't: played note by note while you ski, on the beat of whatever is on the
// air and in its chord, so it also works with a song somebody brought along.
//
//   level 1   our pieces hold back a little of what only flow has (player.js)
//   level 2   and now it is all there
//   level 3   a low string that drives: two fast ones and a gap, like a heart that has run
//   level 4   glass, sixteen to a bar, up and down the chord from ear to ear
//
// A song without a beat that can be trusted gets neither: nothing is worse than a clock beside the music.

import { THROB } from './strikes.js';

const AHEAD = 0.1; // seconds that a note is handed over before it is due
const DRIVES = [1, 0, 0.62, 0.8, 0, 0.62, 0.8, 0, 0.9, 0, 0.62, 0.8, 0, 0.7, 0.62, 0.8]; // how hard, for every sixteenth of a bar...
const RISES = [0, 0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 0, 0, 7]; // ...and how far up from the lowest note of the chord
const GLASS = [0, 2, 4, 1, 3, 5, 2, 4, 6, 3, 5, 7, 4, 6, 3, 1]; // which note of the chord
const SHINES = [1, 0.5, 0.62, 0.86, 0.5, 0.62, 0.86, 0.5, 0.94, 0.5, 0.62, 0.86, 0.5, 0.7, 0.86, 0.6];
const THROB_DB = -8;
const GLASS_DB = -12.5;
const db = (x) => 20 * Math.log10(x);

/** `low(sixteenth)` is the lowest note of the chord there, and `high(sixteenth, from, count)` notes that fit from there up. */
export function makeDeeper(low, high) {
  let last = -1; // the sixteenth that was played last, counted from the beginning of the tape
  return {
    forget() {
      last = -1;
    },
    /** Once a frame. `now` is the clock of the sound machine. */
    play(mixer, program, level, now) {
      if (level < 3 || !program?.beat) return;
      const one = program.beat / 4;
      const at = now + AHEAD;
      const p = program.place(at) - program.first;
      const n = Math.floor(p / one);
      if (n === last || n < 0) return;
      last = n;
      const s = n & 15;
      const late = n & 1 ? ((program.swing ?? 0.5) - 0.5) * 2 * one : 0;
      const when = Math.max(now + 0.004, at - (p - n * one) + late);
      if (DRIVES[s] > 0) {
        let note = low(n) % 12 + 36;
        if (note < 40) note += 12; // no small speaker plays less than that
        mixer.hit('throb', when, THROB_DB + db(DRIVES[s]) + (level > 3 ? 1 : 0), 2 ** ((note + RISES[s] - THROB) / 12), 1400 + 900 * DRIVES[s]);
      }
      if (level > 3) mixer.glass(when, GLASS_DB + db(SHINES[s]), high(n, 76, 8)[GLASS[s]], n & 1);
    },
  };
}
