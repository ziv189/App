// The endless sounds of skis on things that don't give: steel, plastic, wood, tin and stone. Drawn once from noise like
// the ones in loops.js, and on a circle as well, so there is no seam to hear.
//
// Snow is a row of small clicks. A rail is one long scrape, and what you hear in it is the rail: a tube rings at a few
// pitches of its own for as long as something rubs along it, a hollow plastic box booms, a log hardly rings at all.

import { filter, level, RATE, white } from './loops.js';

const TAU = Math.PI * 2;

// `rings` are the pitches it has: [Hz, how narrow, how loud]. `air` is the scrape itself, noise between two pitches, and
// `loud` how much of that there is. `rough` is how unevenly it goes, and `beat` how many times a second that changes.
const STEEL = {
  seconds: 2.7, rough: 0.34, beat: 19, air: [1500, 7200], loud: 0.6,
  rings: [[415, 14, 0.5], [890, 24, 0.55], [1460, 30, 0.9], [2190, 34, 1], [3080, 36, 0.8], [4250, 34, 0.5], [5600, 30, 0.3]],
};
const PLASTIC = {
  seconds: 2.3, rough: 0.2, beat: 11, air: [420, 2600], loud: 1,
  rings: [[128, 5, 0.75], [236, 5, 0.9], [395, 6, 0.6], [710, 5, 0.35]],
};
const TIN = {
  seconds: 2.5, rough: 0.5, beat: 14, air: [900, 5200], loud: 0.55,
  rings: [[172, 7, 0.9], [310, 9, 1], [545, 10, 0.85], [930, 12, 0.7], [1610, 12, 0.5], [2700, 10, 0.3]],
};

/** A tube of steel, rubbed. */
export const steel = (random) => [scrape(random, STEEL), scrape(random, STEEL)];

/** The smooth top of a box: hollow, soft, no edge to it. */
export const plastic = (random) => [scrape(random, PLASTIC)];

/** A roof: one big thin sheet that rattles along. */
export const tin = (random) => [scrape(random, TIN)];

function scrape(random, { seconds, rough, beat, air, loud, rings }) {
  const x = level(filter(filter(white(seconds, random), 'high', air[0]), 'low', air[1]), loud);
  for (const [hz, narrow, much] of rings) {
    const r = level(filter(white(seconds, random), 'band', hz, narrow), much);
    for (let i = 0; i < x.length; i++) x[i] += r[i];
  }
  return level(uneven(x, random, rough, beat), 0.25);
}

/** It grips and lets go, over and over, never twice the same. */
function uneven(x, random, rough, beat) {
  const n = Math.max(4, Math.round((x.length / RATE) * beat));
  const at = Float32Array.from({ length: n }, () => random() * 2 - 1);
  for (let i = 0; i < x.length; i++) {
    const p = (i / x.length) * n;
    const k = Math.floor(p);
    const f = 0.5 - 0.5 * Math.cos((p - k) * Math.PI);
    x[i] *= 1 + rough * (at[k % n] * (1 - f) + at[(k + 1) % n] * f);
  }
  return x;
}

/** Wood has a grain: many small dry knocks close together, each log a little different, and hiss of sawdust between them. */
export function timber(random) {
  return [grit(random, { seconds: 2.4, rate: 105, from: 190, to: 1250, rings: 3.2, fat: 0.42, air: [380, 2300], loud: 0.55 })];
}

/** Concrete and bare rock grind: thousands of hard little corners, and nothing that rings. */
export function stone(random) {
  return [grit(random, { seconds: 2.6, rate: 420, from: 900, to: 5200, rings: 1.1, fat: 0.5, air: [300, 4200], loud: 0.9 })];
}

/** `rate` knocks a second, each at its own pitch between `from` and `to`, ringing for so many waves. */
function grit(random, { seconds, rate, from, to, rings, fat, air, loud }) {
  const x = new Float32Array(Math.round(seconds * RATE));
  const n = x.length;
  const count = Math.round(seconds * rate);
  for (let i = 0; i < count; i++) {
    const at = Math.floor(((i + random()) / count) * n);
    const hz = from * Math.pow(to / from, random());
    const big = Math.min(5, Math.pow(random() + 1e-3, -fat));
    const fall = (rings * RATE) / hz;
    const w = (TAU * hz) / RATE;
    const end = Math.round(fall * 5);
    for (let j = 0; j < end; j++) x[(at + j) % n] += big * Math.sin(w * j) * Math.exp(-j / fall);
  }
  level(x, 1);
  const hiss = level(filter(filter(white(seconds, random), 'high', air[0]), 'low', air[1]), loud);
  for (let i = 0; i < n; i++) x[i] += hiss[i];
  return level(filter(x, 'high', 110), 0.25);
}
