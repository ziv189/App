// Tow Rope: a street party at the foot of the lift. Three against four, a low drum, hands on skins, and a whistle that leans
// into its notes. Straight, C minor, 97 beats a minute.

import { bass, keys, lead } from '../voices.js';
import { choir, saws } from '../choir.js';
import { clap, hat, shaker, skin, snare } from '../drums.js';
import { weave } from '../weave.js';

// A 0, B 8, A again 16, the bridge 24, B again 32.
const BARS = 40;

// The whistle leaves room after everything it says.
const TUNE = [[0, 3, 75, 0.8], [3, 3, 74, 0.7], [6, 4, 72, 0.8, 1], [14, 2, 67, 0.6], [16, 3, 74, 0.8], [19, 3, 72, 0.7], [22, 6, 70, 0.8, 1], [32, 3, 72, 0.8], [35, 3, 75, 0.75], [38, 4, 79, 0.9, 1], [44, 3, 77, 0.7], [48, 6, 74, 0.8, 1], [56, 2, 70, 0.6], [59, 4, 67, 0.7]];
const TUNE2 = [[0, 3, 75, 0.8], [3, 3, 77, 0.7], [6, 5, 79, 0.85, 1], [13, 3, 75, 0.6], [16, 3, 77, 0.8], [19, 3, 74, 0.7], [22, 6, 70, 0.8, 1], [32, 3, 75, 0.8], [35, 3, 74, 0.7], [38, 6, 72, 0.85, 1], [46, 2, 74, 0.6], [48, 3, 70, 0.75], [51, 3, 67, 0.7], [54, 6, 65, 0.75, 1]];
const TUNE3 = [[2, 2, 75, 0.7], [4, 2, 77, 0.7], [6, 4, 75, 0.85, 1], [11, 2, 72, 0.6], [13, 3, 75, 0.7], [16, 6, 77, 0.8, 1], [24, 2, 74, 0.6], [27, 4, 70, 0.7, 1], [32, 3, 72, 0.8], [35, 3, 75, 0.75], [38, 4, 79, 0.9, 1], [44, 3, 84, 0.8, 1], [48, 6, 82, 0.8, 1], [56, 2, 77, 0.6], [59, 4, 74, 0.7]];
const TUNE4 = [[0, 3, 79, 0.85], [3, 3, 77, 0.7], [6, 4, 75, 0.8, 1], [14, 2, 72, 0.6], [16, 3, 77, 0.8], [19, 3, 74, 0.7], [22, 6, 70, 0.8, 1], [34, 2, 70, 0.7], [36, 2, 72, 0.7], [38, 6, 77, 0.85, 1], [46, 2, 72, 0.6], [48, 8, 74, 0.8, 1], [59, 4, 70, 0.6]];
const ANSWER = [[2, 2, 72, 0.7], [4, 2, 75, 0.7], [6, 6, 77, 0.85, 1], [14, 2, 75, 0.6], [16, 6, 79, 0.85], [24, 2, 77, 0.6], [27, 4, 75, 0.7, 1], [34, 2, 74, 0.7], [36, 2, 77, 0.7], [38, 6, 82, 0.9, 1], [46, 2, 79, 0.6], [48, 8, 74, 0.8, 1], [59, 4, 70, 0.6]];
const ANSWER2 = [[0, 2, 77, 0.8], [2, 2, 80, 0.75], [4, 6, 84, 0.9, 1], [12, 3, 80, 0.7], [16, 6, 79, 0.85, 1], [24, 2, 75, 0.6], [27, 4, 72, 0.7, 1], [34, 2, 74, 0.7], [36, 2, 77, 0.7], [38, 3, 82, 0.85, 1], [42, 5, 77, 0.75, 1], [48, 4, 79, 0.8], [54, 3, 74, 0.65], [59, 4, 70, 0.7]];
const SLOW = [[0, 10, 72, 0.7], [12, 4, 75, 0.6], [16, 10, 77, 0.75, 1], [28, 4, 75, 0.6], [32, 12, 79, 0.8, 1], [48, 6, 75, 0.7], [54, 8, 72, 0.75, 1], [64, 8, 75, 0.75], [74, 5, 79, 0.75, 1], [80, 12, 84, 0.85, 1], [96, 6, 82, 0.8], [102, 8, 77, 0.75, 1], [112, 6, 79, 0.8], [118, 8, 83, 0.85, 1]];
const ANSWER3 = [[0, 3, 80, 0.8], [3, 3, 77, 0.7], [6, 6, 75, 0.85, 1], [14, 2, 77, 0.6], [16, 6, 79, 0.85, 1], [24, 3, 84, 0.75], [28, 3, 79, 0.7, 1], [32, 3, 77, 0.75], [35, 3, 79, 0.7], [38, 6, 82, 0.9, 1], [46, 2, 79, 0.6], [48, 4, 77, 0.8], [53, 3, 74, 0.7], [57, 6, 71, 0.8, 1]];

// Where the piano comes down: [step, how long, how hard].
const COMP = [
  [[0, 1.5, 0.7], [3, 1.5, 0.6], [6, 1.5, 0.75], [11, 1.5, 0.6], [14, 1.5, 0.7]],
  [[0, 1.5, 0.7], [3, 1.5, 0.6], [6, 1.5, 0.75], [10, 1, 0.5], [12, 1.5, 0.65], [14, 1.5, 0.6]],
  [[2, 1.5, 0.6], [4, 1.5, 0.7], [7, 1.5, 0.75], [11, 1.5, 0.65], [14, 1.5, 0.7]],
  [[0, 1.5, 0.75], [3, 1.5, 0.6], [6, 1.5, 0.7], [8, 1, 0.55], [11, 1, 0.65], [13, 1, 0.6], [14, 1.5, 0.8]],
];

export default {
  name: 'Tow Rope', bpm: 97, seed: 33,
  key: [0, 2, 3, 5, 7, 8, 10],
  drops: [0, 8, 16, 32],
  layers: { bed: [0, 0, -1, -2, -3, -2], bass: [-7, 0, 0, 0, 0, 0], beat: [-12, -4, 0, 0, 0, 1], hats: [-14, -4, -1, 0, 0, 0], tune: [-5, -3, -2, -1, 0, 0], flow: [-99, -99, -99, -99, -99, 4] },
  chords: {
    Ab: [32, 55, 60, 63, 67], Bb: [34, 58, 62, 65, 67], Cm: [36, 55, 58, 60, 63], Gm: [31, 53, 58, 62, 65],
    Fm: [29, 56, 60, 63, 65], Eb: [39, 55, 58, 60, 65], G7: [31, 53, 59, 62, 67],
  },
  way: `Ab Bb Cm Gm  Ab Bb Cm Gm
        Fm Ab Bb Gm  Fm Ab Bb Gm
        Ab Bb Cm Gm  Ab Bb Eb Gm
        Fm Fm Cm Cm  Ab Ab Bb G7
        Fm Ab Bb Gm  Fm Ab Bb G7`,

  kick: (dice) => [
    ...weave(dice, ['9...9...9...9...', '9...9...9...9.3.', '9...9...9...9..4', '9...9...9...6.6.'], 24, { sway: 0 }),
    ...weave(dice, ['9.......9.......', '9.......9.....4.', '9.......9...6...', '9...6...9.6.6.66'], 8, { sway: 0 }),
    ...weave(dice, ['9...9...9...9..3', '9...9...9...9.4.', '9...9...9..59...', '9...9...9..6..6.'], 8, { sway: 0 }),
  ],

  bed(k) {
    const pad = k.part();
    k.play(pad, choir, k.way.map((c) => [c.at, 16, k.high(c.at, c.bar & 8 ? 70 : 67, 1)[0], 0.45 + 0.3 * k.dice()]), { how: { from: 'oo', to: 'mm', people: 3, up: 0.8, off: 0.8, breath: 0.15 } });
    k.stack(pad, saws, k.way.map((c) => [c.at, 16, c.bar & 8 ? [c.notes[0], c.notes[1], c.notes[3]] : [c.notes[0], c.notes[2], c.notes[1] + 12], 0.6 + 0.4 * k.dice()]), { how: { voices: 3, up: 0.7, off: 0.7, cut: 480, open: 500, grow: 1.5 } });
    k.mix(pad, -27.5, { wet: -7, size: 2.6, dark: 3200, clean: 170 });
  },

  bass(k) {
    const line = [];
    for (let b = 0; b < BARS; b++) {
      const r = k.way[b].low;
      const o = b * 16;
      if (b >= 24 && b < 30) { // the bridge stands on one leg
        line.push([o, 7, r, 0.95], [o + 8, 5, r, 0.8], [o + 14, 2, r + (b & 1 ? 7 : 12), 0.55, 1]);
        continue;
      }
      line.push([o, 3, r, 0.95], [o + 3, 3, r, 0.75], [o + 6, 2, r + 12, 0.55]);
      if (b % 4 === 2) line.push([o + 8, 2, r, 0.9], [o + 10, 1, r + 12, 0.45], [o + 11, 3, r + 7, 0.7]);
      else line.push([o + 8, 3, r, 0.9], [o + 11, 3, r + 7, 0.7]);
      if (b % 4 === 3) line.push([o + 14, 2, r + 12, 0.7, 1]);
      else line.push([o + 14, 2, b % 8 === 5 ? r + 7 : r, 0.6]);
    }
    const low = k.part();
    k.line(low, bass, [[0, line]], { how: { kind: 'deep', push: 2.3, fall: 0.8, off: 0.03, glide: 0.035 } });
    k.mix(low, -15.5, { dull: 1400, duck: 0.4, up: 0.07, clean: 34 });
  },

  beat(k) {
    const d = k.part();
    k.kick(d, { top: 170, bottom: 48, fall: 0.032, ring: 0.14, push: 2 });
    k.mix(d, -14.5);
    const s = k.part();
    k.hits(s, snare, [
      ...k.weave(['...9..8....9..8.', '...9..8....9..8.', '...9..8....9.38t', '...9..8..7.9.8tr'], 24, { ghosts: 0.35 }),
      ...k.weave(['...9......8.....', '...9......8...3.', '...9..5...8..3..', '...9..8.8.9.9999'], 8, { ghosts: 0.25 }),
      ...k.weave(['...9..8....9..8.', '...9..8..3.9..8.', '...9..8....9.58t', '...9..8.t..9.tr9'], 8, { ghosts: 0.35 }),
    ], { tone: 240, ring: 0.045, wires: 0.07, bright: 5600, body: 0.8 });
    k.hits(s, clap, k.weave(['...5.......6....', '...5.......6....', '...5..4....6....', '...5..4....6..6.'], BARS, { ghosts: 0 }), { tail: 0.08 });
    k.mix(s, -19, { wet: -13, size: 0.8 });
  },

  hats(k) {
    const h = k.part();
    k.hits(h, hat, k.weave(['6.4.6.4.6.4.6.4.', '6.4.6.4.6.4.6.43', '6.4.6.4.6.r.6.4t', '6.4t6.4.t.4.6.r.'], BARS, { ghosts: 0.25 }), { ring: 0.022, side: 0.2 });
    k.hits(h, shaker, k.weave(['4263426342634263', '4263426342634363', '4263426342634264', '4263t2634263t263'], BARS, { ghosts: 0.15 }), { side: -0.4, loose: 0.003 });
    k.mix(h, -29, { wet: -15, size: 0.6 });
    const p = k.part();
    k.hits(p, skin, k.weave(['..5..3....6.4...', '..5..3.5....4.6.', '..5.43....6.4.5.', '.45..3.56.t.4.65'], BARS), { tone: 330, ring: 0.08, side: 0.45, loose: 0.005 });
    k.hits(p, skin, k.weave(['.......6........', '.........4.....6', '.......6.....5..', '...5...6..5...7.'], BARS), { tone: 215, ring: 0.13, side: 0.45, loose: 0.005 });
    k.hits(p, skin, k.weave(['....5.....5.....', '....5.......5..3', '....5.....5...5.', '..5...5...5.5...'], BARS), { tone: 1120, over: 2.1, ring: 0.03, bend: 0, side: -0.5, loose: 0.004 });
    k.mix(p, -25.5, { wet: -12, size: 0.9 });
  },

  tune(k) {
    const st = k.part();
    const list = [];
    for (let b = 0; b < BARS; b++) {
      const where = COMP[b % 8 === 7 ? 3 : b >= 24 && b < 32 ? 2 : b % 4 === 1 ? 1 : 0];
      for (const [s, l, v] of where) list.push([b * 16 + s, l, k.way[b].notes, v * (0.9 + 0.2 * k.dice())]);
    }
    k.play(st, keys, list, { up: 12, spread: 0.004, how: (x) => ({ bright: 1.3, ring: 0.7, side: x * 0.6, off: 0.04 }) });
    k.mix(st, -25, { dull: 5200, wet: -12, size: 1.2, clean: 300, duck: 0.25 });
    const w = k.part();
    k.line(w, lead, [[0, TUNE], [4, TUNE2], [8, ANSWER], [12, ANSWER2], [16, TUNE3], [20, TUNE4], [24, SLOW], [32, ANSWER], [36, ANSWER3]], { how: { glide: 0.028, cut: 1100, open: 1500, q: 0.9, mix: 0.25, apart: 0.16, up: 0.02, off: 0.14, shake: 0.22, wide: 0.7 } });
    k.mix(w, -23.5, { wet: -9, size: 1.8, repeat: -11, time: 3, back: 0.38, clean: 260 });
  },

  flow(k) {
    const f = k.part();
    const usual = [[0, 2, 0.9], [3, 2, 0.75], [6, 1.5, 0.85], [14, 1.5, 0.7]];
    const other = [[0, 2, 0.9], [3, 2, 0.75], [6, 1.5, 0.85], [11, 1, 0.6], [14, 1.5, 0.75]];
    const busy = [[0, 2, 0.9], [3, 2, 0.8], [6, 1.5, 0.9], [8, 1, 0.6], [10, 1, 0.7], [12, 1, 0.8], [14, 1.5, 0.95]];
    const list = [];
    for (let b = 0; b < BARS; b++) {
      const c = k.way[b].notes;
      const top = k.high(b * 16, 67, 1);
      for (const [s, l, v] of b % 4 === 3 ? busy : b % 4 === 1 ? other : usual) list.push([b * 16 + s, l, [c[0], c[1], c[2], ...top], v * (0.92 + 0.16 * k.dice())]);
    }
    k.stack(f, saws, list, { how: { voices: 5, apart: 0.12, up: 0.012, off: 0.07, cut: 700, open: 3200, fall: 0.16, wide: 0.9 } });
    k.mix(f, -22, { wet: -10, size: 1.5, clean: 190, duck: 0.3 });
    // People calling from the other side of the slope: always two notes of the chord, the second one lower or higher.
    const c2 = k.part();
    const calls = [];
    for (let b = 0; b < BARS; b += 1) {
      const t = k.high(b * 16, 74, 4);
      if (b % 4 === 3) calls.push([b * 16, 13, t[0], 0.7]);
      else if (b % 8 < 4) calls.push([b * 16, 5.5, t[2], 0.7], [b * 16 + 6, 7, t[1], 0.65]);
      else calls.push([b * 16 + 2, 4, t[1], 0.65], [b * 16 + 6, 8, t[2], 0.7]);
    }
    k.play(c2, choir, calls, { loose: 0.008, legato: 0.9, how: { from: 'eh', to: 'oh', people: 4, up: 0.05, off: 0.2, slide: -1.2 } });
    k.mix(c2, -25, { wet: -8, size: 2.1, clean: 300 });
    const r = k.part();
    k.hits(r, hat, k.weave(['..7...7...7...7.', '..7...7...7...7.', '..7...7...7..57.', '..7...7..57.7...'], BARS, { ghosts: 0 }), { ring: 0.12, side: -0.3 });
    k.hits(r, hat, ['9...............', ...Array(7).fill('')], { ring: 1, pitch: 590, low: 4000 });
    k.mix(r, -32, { wet: -14 });
  },
};
