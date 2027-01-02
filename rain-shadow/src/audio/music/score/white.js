// Whiteout: nothing but white, and a pulse far down. Two voices a long way off, a guitar lost in its own echo. In flow a
// drummer at twice the speed comes in underneath, and the same song turns out to be fast. F sharp minor, 80 beats a minute.

import { bass, string } from '../voices.js';
import { choir, rush, saws } from '../choir.js';
import { clap, hat, kick, skin, snare } from '../drums.js';
import { weave } from '../weave.js';

// A 0, B 8, the middle 16, B again 24.
const BARS = 32;

const LOW = [[0, 14, 30, 0.95], [16, 12, 38, 0.9], [29, 3, 37, 0.6, 1], [32, 14, 35, 0.95], [48, 9, 37, 0.95], [58, 6, 25, 0.8, 1]];
const LOW2 = [[0, 10, 30, 0.95], [11, 4, 42, 0.6, 1], [16, 12, 38, 0.9], [29, 3, 33, 0.6, 1], [32, 10, 35, 0.95], [43, 4, 42, 0.65, 1], [48, 9, 37, 0.95], [58, 6, 32, 0.8, 1]];
const DEEP = [[0, 14, 35, 0.95], [16, 14, 33, 0.95], [32, 12, 38, 0.9], [45, 3, 40, 0.6, 1], [48, 9, 37, 0.95], [58, 6, 25, 0.8, 1]];
const DEEP2 = [[0, 10, 35, 0.95], [11, 4, 30, 0.7, 1], [16, 14, 33, 0.95], [32, 9, 38, 0.9], [42, 5, 45, 0.6, 1], [48, 14, 37, 0.95]];
const DRIFT = [[0, 15, 30, 0.95], [16, 14, 30, 0.8], [32, 15, 38, 0.95], [48, 12, 38, 0.8], [61, 3, 35, 0.6, 1], [64, 15, 33, 0.95], [80, 12, 33, 0.8], [93, 3, 35, 0.6, 1], [96, 15, 40, 0.95], [112, 9, 40, 0.9], [122, 6, 28, 0.8, 1]];
const RISE = [[0, 14, 35, 0.95], [16, 14, 38, 0.95], [32, 12, 40, 0.9], [45, 3, 38, 0.6, 1], [48, 9, 37, 0.95], [58, 6, 25, 0.8, 1]];

// Two voices, far away.
const FAR = [[0, 10, 69], [10, 4, 71], [16, 12, 66], [32, 6, 62], [38, 4, 64], [42, 6, 66], [48, 14, 64]];
const FAR2 = [[0, 10, 73], [10, 4, 71], [16, 12, 69], [32, 6, 66], [38, 4, 69], [42, 6, 71], [48, 14, 68]];
const NEAR = [[0, 10, 74], [10, 4, 71], [16, 12, 73], [32, 6, 69], [38, 4, 71], [42, 6, 73], [48, 14, 68]];
const NEAR2 = [[2, 8, 78], [10, 4, 76], [16, 12, 76], [32, 6, 73], [38, 4, 71], [42, 6, 69], [48, 14, 71]];
const CALL = [[0, 12, 73], [18, 12, 69], [32, 12, 66], [50, 12, 69], [64, 12, 76], [82, 12, 73], [96, 12, 71], [114, 12, 68]];
const LAST = [[0, 10, 74], [10, 4, 76], [16, 12, 78], [32, 6, 76], [38, 4, 74], [42, 6, 71], [48, 14, 68]];

const DROPS = [[[2, 3, 0.5], [5, 2, 0.4], [11, 3, 0.45], [13, 1, 0.35]], [[3, 2, 0.5], [6, 3, 0.4], [10, 1, 0.45]], [[2, 1, 0.45], [5, 3, 0.5], [8, 2, 0.35], [13, 3, 0.45]], [[1, 2, 0.4], [6, 1, 0.5], [11, 3, 0.4], [14, 2, 0.4]]];

export default {
  name: 'Whiteout', bpm: 80, seed: 66,
  key: [6, 8, 9, 11, 1, 2, 4],
  drops: [0, 8, 16, 24],
  layers: { bed: [0, 0, 0, 0, -1, -2], bass: [-5, 0, 0, 0, 0, 0], beat: [-11, -4, 0, 0, 0, -1], hats: [-99, -8, -2, 0, 0, 0], tune: [-3, -2, 0, 0, 0, -1], flow: [-99, -99, -99, -99, -99, 4] },
  chords: {
    Fs: [30, 57, 61, 64, 66], D: [38, 57, 61, 64, 66], Bm: [35, 57, 59, 62, 66], Cs: [37, 56, 59, 64, 66],
    A: [33, 57, 61, 64, 68], E: [40, 56, 59, 64, 66],
  },
  way: `Fs D Bm Cs  Fs D Bm Cs
        Bm A D Cs  Bm A D Cs
        Fs Fs D D  A A E E
        Bm A D Cs  Bm D E Cs`,

  kick: (dice) => [
    ...weave(dice, ['9......6........', '9......6..7.....', '9......6.......4', '9..5...6..7...5.'], 16, { sway: 0, ghosts: 0.1 }),
    ...weave(dice, ['9...............', '9......6........', '9.........6.....', '9..5...6..6.6.66'], 8, { sway: 0, ghosts: 0 }),
    ...weave(dice, ['9......6..5.....', '9......6..7.....', '9..5...6........', '9..5..6...7..6..'], 8, { sway: 0, ghosts: 0.1 }),
  ],

  bed(k) {
    const pad = k.part();
    k.stack(pad, saws, k.way.map((c) => [c.at, 16, c.bar & 8 ? [c.notes[0], c.notes[1], c.notes[3]] : c.notes, 0.55 + 0.4 * k.dice()]), { how: { voices: 4, apart: 0.1, up: 1.3, off: 1.3, cut: 380, open: 520, grow: 2.6, drift: 130 } });
    k.mix(pad, -26, { wet: -4, size: 4.5, dark: 2600, clean: 110, duck: 0.3, up: 0.2 });
    const wind = k.part();
    k.also((random) => [2, 7, 10, 15, 18, 23, 26].forEach((b, i) => rush(wind, k.at(b * 16), Math.round((i & 1 ? 15 : 31) * k.step), 1, random, { from: 300, to: 1500, q: 1.6, curve: 1.4, side: 0.7 })));
    k.mix(wind, -35, { wet: -6, size: 3 });
  },

  bass(k) {
    const low = k.part();
    k.line(low, bass, [[0, LOW], [4, LOW2], [8, DEEP], [12, DEEP2], [16, DRIFT], [24, DEEP], [28, RISE]], { how: { kind: 'deep', push: 2.6, fall: 2.4, off: 0.12, glide: 0.07, up: 0.008, knock: 0.3 } });
    k.mix(low, -14.5, { dull: 1100, duck: 0.5, up: 0.09, clean: 30 });
  },

  beat(k) {
    const d = k.part();
    k.kick(d, { top: 140, bottom: 42, fall: 0.035, ring: 0.16, push: 1.9, loose: 0.0015 });
    k.mix(d, -14.5);
    const s = k.part();
    k.hits(s, snare, k.weave(['........9.......', '........9.....2.', '........9..2....', '........9..3.5t6'], BARS, { ghosts: 0.35 }), { tone: 168, wires: 0.17, bright: 3800, tail: 0.14, late: 0.008 });
    k.hits(s, clap, k.weave(['........7.......', '........7......2', '........7.......', '........7....3.3'], BARS, { ghosts: 0.1 }), { tail: 0.2, wide: 1, pitch: 1150 });
    k.mix(s, -18, { wet: -6, size: 2.8, dark: 4200, before: 0.03 });
  },

  hats(k) {
    const h = k.part();
    k.hits(h, hat, k.weave(['5..35..t5..35.3.', '5..35.r.5..3t.35', '5..35..t5..35t3.', '5..3q.r.5..3t.q.'], BARS, { ghosts: 0.3 }), { ring: 0.017, side: 0.3, pitch: 600 });
    k.mix(h, -29, { wet: -11, size: 1.6 });
    const p = k.part();
    k.hits(p, skin, k.weave(['.....4........5.', '...4.......5....', '.....4.....4..5.', '...4..4....5..4.'], BARS), { tone: 1900, over: 1.47, ring: 0.014, bend: 0, side: -0.6 });
    k.hits(p, skin, k.weave(['............4...', '................', '..........4.4...', '......4.....5...'], BARS), { tone: 150, ring: 0.2, side: 0.6 });
    k.mix(p, -30, { wet: -4, size: 3, repeat: -8, time: 3, back: 0.5 });
  },

  tune(k) {
    const c1 = k.part();
    [[FAR, 0], [FAR2, 4], [NEAR, 8], [NEAR2, 12], [CALL, 16], [NEAR, 24], [LAST, 28]].forEach(([part, from]) => k.play(c1, choir, part.map(([s, l, n]) => [s, l, n, 0.7]), { from, loose: 0.01, how: { from: 'oo', to: 'oh', people: 2, up: 0.12, off: 0.4, slide: -0.8, breath: 0.12 } }));
    k.mix(c1, -24, { wet: -5, size: 3.6, dark: 3600, repeat: -10, time: 6, clean: 240 });
    const g = k.part();
    for (let b = 0; b < BARS; b++) {
      const four = k.high(b * 16, 69, 4);
      DROPS[(b + (b >> 2)) % 4].forEach(([s, i, v], n) => k.play(g, string, [[b * 16 + s, Math.min(5, 17 - s), four[i], v * (0.85 + 0.3 * k.dice())]], { loose: 0.006, legato: 1, how: { soft: 0.3, ring: 2, side: n % 2 ? 0.5 : -0.5, off: 0.3 } }));
    }
    k.mix(g, -30, { wet: -5, size: 3.4, repeat: -6, time: 3, back: 0.5, clean: 300 });
  },

  flow(k) {
    const q = k.part();
    k.hits(q, kick, k.weave(['7....6..7....6..', '7....6...6.7....', '7....6..7....6..', '7....6...6.7..6.'], BARS, { ghosts: 0.15 }), { top: 170, bottom: 58, ring: 0.07, push: 1.8 });
    k.mix(q, -19);
    const s2 = k.part();
    k.hits(s2, snare, k.weave(['..9..2.19..2.19.', '..9..2.19.2..19t', '..9..2.1.19..29.', '..9..2.19.t.r.9t'], BARS, { ghosts: 0.4 }), { tone: 215, wires: 0.07, bright: 5200, loose: 0.003 });
    k.mix(s2, -21, { wet: -13, size: 0.8 });
    const r = k.part();
    k.hits(r, hat, k.weave(['tt5tt5tttt5tt5t5', 'tt5tt5tttt5tt5tt', 'tt5tt5tttt5t55t5', 'tt5tt5ttrt5tr5q5'], BARS, { ghosts: 0 }), { ring: 0.03, side: 0.25, pitch: 700 });
    k.hits(r, hat, ['9...............', ...Array(7).fill('')], { ring: 1.3, pitch: 560, low: 3400 });
    k.mix(r, -30, { wet: -13 });
    const big = k.part();
    k.stack(big, saws, k.way.map((c) => [c.at, 15.5, [...c.notes, ...k.high(c.at, 69, 1)], 0.9]), { legato: 1, how: { voices: 6, apart: 0.17, up: 0.06, off: 0.5, cut: 1500, open: 2600, grow: 2.2, wide: 1 } });
    k.mix(big, -22.5, { wet: -7, size: 3, dark: 6000, clean: 200, duck: 0.45, up: 0.12 });
  },
};
