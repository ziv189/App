// Last Chair: sun on the piste. Piano on the off-beats, one vowel at a time cut into pieces, four big chords. A hint of
// swing, A major, 117 beats a minute.

import { bass, keys } from '../voices.js';
import { choir, saws } from '../choir.js';
import { clap, hat, shaker, skin, snare } from '../drums.js';
import { weave } from '../weave.js';

// A 0, B 8, A again 16, the bridge 24, B again 32, and home 40.
const BARS = 48;
const FOUR = '9...9...9...9...';

// Somebody sings, one vowel at a time.
const HOOK = [[0, 1.5, 73], [3, 1.5, 76], [6, 3, 78], [11, 1, 76], [13, 2, 73], [16, 1.5, 71], [19, 1.5, 73], [22, 5, 76], [32, 1.5, 73], [35, 1.5, 76], [38, 3, 80], [43, 1, 78], [45, 2, 76], [48, 4, 73], [54, 1.5, 71], [57, 1.5, 69], [60, 2, 73]];
const HOOK2 = [[0, 1.5, 73], [3, 1.5, 76], [6, 3, 78], [11, 1, 80], [13, 2, 78], [16, 1.5, 76], [19, 1.5, 73], [22, 5, 71], [32, 1.5, 73], [35, 1.5, 76], [38, 3, 80], [43, 1, 83], [45, 2, 80], [48, 4, 78], [54, 1.5, 76], [57, 1.5, 73], [60, 2, 71]];
const SAY = [[0, 1.5, 78], [3, 1.5, 76], [6, 3, 73], [11, 1, 71], [13, 2, 73], [16, 1.5, 76], [19, 1.5, 73], [22, 5, 71], [32, 1.5, 69], [35, 1.5, 73], [38, 3, 76], [43, 1, 78], [45, 2, 80], [48, 4, 76], [54, 1.5, 73], [57, 1.5, 71], [60, 2, 68]];
const SAY2 = [[2, 1.5, 73], [5, 1.5, 76], [8, 3, 78], [13, 2, 76], [18, 1.5, 73], [21, 1.5, 76], [24, 4, 80], [32, 1.5, 78], [35, 1.5, 76], [38, 3, 73], [43, 1, 71], [45, 2, 73], [48, 4, 76], [54, 1.5, 78], [57, 1.5, 80], [60, 2, 83]];
const HOOK3 = [[0, 1.5, 78], [3, 1.5, 76], [6, 3, 73], [11, 1, 76], [13, 2, 78], [16, 1.5, 76], [19, 1.5, 71], [22, 5, 76], [32, 1.5, 76], [35, 1.5, 73], [38, 3, 76], [43, 1, 78], [45, 2, 73], [48, 4, 73], [54, 1.5, 76], [57, 1.5, 78], [60, 2, 76]];
const LONG = [[0, 6, 78], [8, 6, 76], [16, 12, 73], [32, 6, 76], [40, 6, 78], [48, 12, 80], [64, 6, 85], [72, 6, 83], [80, 12, 80], [96, 6, 83], [104, 6, 80], [112, 14, 76]];
const HOME = [[0, 1.5, 73], [3, 1.5, 76], [6, 3, 78], [11, 1, 80], [13, 2, 83], [16, 1.5, 80], [19, 1.5, 78], [22, 5, 76], [32, 1.5, 73], [35, 1.5, 76], [38, 3, 83], [43, 1, 80], [45, 2, 78], [48, 4, 76], [54, 1.5, 73], [57, 1.5, 71], [60, 2, 73]];
const HOME2 = [[0, 1.5, 78], [3, 1.5, 76], [6, 3, 73], [11, 1, 71], [13, 2, 73], [16, 1.5, 76], [19, 1.5, 78], [22, 5, 73], [32, 1.5, 71], [35, 1.5, 73], [38, 3, 76], [43, 1, 78], [45, 2, 80], [48, 8, 76], [58, 1.5, 73], [60, 3, 71]];
const MOUTHS = ['ah', 'eh', 'oh', 'ah', 'oo'];

// The left hand and the right hand of the piano, in turn.
const COMP = [
  [[0, 2, 0.8], [3, 1.5, 0.6], [6, 2, 0.8], [10, 1, 0.5], [13, 2, 0.7]],
  [[2, 2, 0.8], [5, 1, 0.5], [8, 2, 0.7], [11, 1.5, 0.6], [14, 2, 0.75]],
  [[0, 1.5, 0.8], [3, 1.5, 0.65], [6, 1, 0.7], [8, 1, 0.5], [11, 2, 0.75], [14, 1.5, 0.6]],
  [[2, 2, 0.8], [5, 1, 0.5], [7, 1, 0.6], [10, 1.5, 0.7], [12, 1, 0.5], [13, 1, 0.6], [15, 1, 0.7]],
];
const SPIN = [[0, 2, 1, 3, 2, 4, 3, 1, 4, 2, 3, 0, 2, 4, 1, 3], [4, 3, 2, 1, 3, 2, 1, 0, 2, 1, 3, 2, 4, 3, 1, 2], [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 4, 2, 3, 1, 2, 4]];

export default {
  name: 'Last Chair', bpm: 117, swing: 0.54, seed: 55,
  key: [9, 11, 1, 2, 4, 6, 8],
  drops: [0, 8, 16, 32, 40],
  layers: { bed: [1, 0, -1, -2, -3, -2], bass: [-8, 0, 0, 0, 0, 0], beat: [-12, -4, 0, 0, 0, 0], hats: [-99, -7, -2, 0, 0, 0], tune: [-4, -2, -1, 0, 0, 0], flow: [-99, -99, -99, -99, -99, 4] },
  chords: {
    D: [38, 54, 57, 61, 64], E: [40, 56, 59, 61, 64], Cs: [37, 56, 59, 64, 68], Fs: [42, 57, 61, 64, 68],
    Bm: [35, 57, 61, 62, 66], A: [33, 57, 61, 64, 68],
  },
  way: `D E Cs Fs  D E Cs Fs
        Bm Cs D Fs  Bm Cs D Fs
        D E Cs Fs  D E Fs A
        Bm Bm D D  Fs Fs E E
        Bm Cs D Fs  Bm Cs D E
        D E Cs Fs  Bm D E A`,

  kick: (dice) => [
    ...weave(dice, [FOUR, FOUR, '9...9...9...9..4', '9...9...9...9.66'], 24, { sway: 0 }),
    ...weave(dice, ['9.......9.......', '9.......9.....5.', '9.......9.......', '9...9...9.9.9999'], 8, { sway: 0, ghosts: 0 }),
    ...weave(dice, [FOUR, '9...9...9...9..3', FOUR, '9...9...9..69.6.'], 16, { sway: 0 }),
  ],

  bed(k) {
    const pad = k.part();
    k.stack(pad, saws, k.way.map((c) => [c.at, 16, c.bar & 8 ? c.notes : [c.notes[0], c.notes[2], c.notes[3], k.high(c.at, 69, 1)[0]], 0.55 + 0.4 * k.dice()]), { how: { voices: 4, up: 0.5, off: 0.7, cut: 700, open: 700, grow: 1.2, drift: 180 } });
    k.mix(pad, -26.5, { wet: -7, size: 2.4, dark: 3800, clean: 170, duck: 0.45, up: 0.14 });
  },

  bass(k) {
    const line = [];
    for (let b = 0; b < BARS; b++) {
      const r = k.way[b].low;
      const next = k.way[(b + 1) % BARS].low;
      const o = b * 16;
      if (b >= 24 && b < 31) {
        line.push([o, 6, r, 0.9], [o + 8, 5, r, 0.75], [o + 14, 2, b & 1 ? r + 7 : r, 0.6]);
        continue;
      }
      line.push([o, 2, r, 0.9], [o + 3, 2, r, 0.7], [o + 6, 1, r + 12, 0.6], [o + 7, 2, r, 0.7]);
      if (b % 4 === 1) line.push([o + 10, 1, r + 12, 0.6], [o + 11, 2, r + 7, 0.7], [o + 14, 2, r, 0.75]);
      else line.push([o + 10, 2, r + 7, 0.75], [o + 12, 1, r + 12, 0.45]);
      if (b % 4 === 3) line.push([o + 13, 1, r, 0.6], [o + 14, 2, next > r ? next - 2 : next + 2, 0.75]);
      else if (b % 4 !== 1) line.push([o + 14, 2, r, 0.75]);
    }
    const low = k.part();
    k.line(low, bass, [[0, line]], { how: { kind: 'round', push: 2, cut: 300, open: 1100, pluck: 0.07, fall: 0.5, off: 0.02, glide: 0.01 } });
    k.mix(low, -17, { duck: 0.45, up: 0.07, clean: 36 });
  },

  beat(k) {
    const d = k.part();
    k.kick(d, { top: 165, bottom: 50, fall: 0.026, ring: 0.12, push: 1.8, click: 0.45, loose: 0 });
    k.mix(d, -14.5);
    const c = k.part();
    const rows = ['....9.......9...', '....9..3....9...', '....9.......9..2', '....9..3....9.35'];
    k.hits(c, clap, [
      ...k.weave(rows, 24, { ghosts: 0.15 }),
      ...k.weave(['............9...', '............9..3', '....6.......9...', '....5.5.6.6.7777'], 8, { ghosts: 0.1 }),
      ...k.weave(['....9.......9..2', '....9..3.2..9...', '....9..2....9.3.', '....9..4..4.9.r6'], 16, { ghosts: 0.2 }),
    ], { tail: 0.1 });
    k.hits(c, snare, k.weave(['....5.......5...', '....5.......5...', '....5......35...', '....5..2..3.5.45'], BARS, { ghosts: 0.35 }), { tone: 220, wires: 0.08 });
    k.mix(c, -20.5, { wet: -13, size: 0.9 });
  },

  hats(k) {
    const h = k.part();
    k.hits(h, hat, k.weave(['..8...8...8...8.', '..8...8...8...8.', '..8...8...8.6.8.', '..8...8.5.8..t..'], BARS, { ghosts: 0 }), { ring: 0.08, side: 0.15, loose: 0.001 });
    k.hits(h, hat, k.weave(['43.443.443.443.4', '43.443.443.4.3t4', '43.44t.443.443.4', '43.443.4t3.4r3t4'], BARS, { ghosts: 0.2 }), { ring: 0.018, side: -0.25, pitch: 650 });
    k.hits(h, shaker, k.weave(['3152315231523152', '3152315231523152', '3152315231523162', '3152315231t23t62'], BARS, { ghosts: 0.1 }), { side: 0.45 });
    k.mix(h, -27.5, { wet: -16, size: 0.6 });
    const p = k.part();
    k.hits(p, skin, k.weave(['......4..3....5.', '...4......5..3..', '......4..3.4..5.', '...4..5..4.5..5.'], BARS), { tone: 760, ring: 0.035, side: 0.5, bend: 0.1 });
    k.mix(p, -30.5, { wet: -10, size: 1.1 });
  },

  tune(k) {
    const pf = k.part();
    const list = [];
    for (let b = 0; b < BARS; b++) {
      const c = k.way[b].notes;
      const top = k.high(b * 16, 66, 1);
      for (const [s, l, v] of COMP[b % 8 === 7 ? 3 : b % 4 === 2 ? 2 : b & 1]) list.push([b * 16 + s, l, [...c, ...top], v * (0.9 + 0.2 * k.dice())]);
    }
    k.play(pf, keys, list, { spread: 0.003, how: (x) => ({ bright: 1.5, ring: 0.8, side: x * 0.6, off: 0.05, wobble: 0.05 }) });
    k.mix(pf, -22.5, { wet: -13, size: 1.3, clean: 190, duck: 0.3, up: 0.1 });
    const v = k.part();
    [[HOOK, 0], [HOOK2, 4], [SAY, 8], [SAY2, 12], [HOOK, 16], [HOOK3, 20], [LONG, 24], [SAY, 32], [SAY2, 36], [HOME, 40], [HOME2, 44]].forEach(([part, from], n) => part.forEach(([s, l, note], i) => {
      k.play(v, choir, [[s, l, note, 0.75]], { from, loose: 0.002, legato: 0.85, how: { from: MOUTHS[(i + n) % 5], to: MOUTHS[(i + n + 2) % 5], people: 2, up: 0.008, off: 0.05, slide: i % 3 ? 0 : -2, shake: 0.1 } });
    }));
    k.mix(v, -24, { wet: -10, size: 1.7, repeat: -9, time: 3, back: 0.4, clean: 320, duck: 0.2 });
  },

  flow(k) {
    const big = k.part();
    k.stack(big, saws, k.way.map((c) => [c.at, 15.5, [...c.notes, ...k.high(c.at, 69, 2)], 0.9]), { legato: 1, how: { voices: 7, apart: 0.19, up: 0.02, off: 0.25, cut: 2600, open: 2600, grow: 1.4, wide: 1 } });
    k.mix(big, -20.5, { wet: -10, size: 1.9, dark: 7000, clean: 200, duck: 0.6, up: 0.13 });
    const ar = k.part();
    const list = [];
    for (let b = 0; b < BARS; b++) {
      const five = k.high(b * 16, 80, 5);
      SPIN[(b >> 1) % 3].forEach((i, s) => list.push([b * 16 + s, 0.7, [five[i]], (s % 4 ? 0.5 : 0.8) * (0.88 + 0.24 * k.dice())]));
    }
    k.stack(ar, saws, list, { legato: 1, how: { voices: 2, apart: 0.07, up: 0.002, off: 0.05, cut: 900, open: 4200, fall: 0.05, q: 1.3 } });
    k.mix(ar, -29, { wet: -10, size: 1.6, repeat: -8, time: 3, back: 0.45, clean: 500 });
    const r = k.part();
    k.hits(r, hat, k.weave(['7.4.7.4.7.4.7.4.', '7.4.7.4.7.4.7.5.', '7.4.7.4.7.4.7t4.', '7.4.7.5.7.5.8...'], BARS, { ghosts: 0 }), { ring: 0.2, pitch: 740, low: 5400, side: -0.35 });
    k.hits(r, hat, ['9...............', ...Array(7).fill('')], { ring: 1, pitch: 600, low: 3900 });
    k.mix(r, -31, { wet: -14 });
  },
};
