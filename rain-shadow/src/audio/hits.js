// The short sounds, each drawn once as a wave when the sound starts: a pop, a landing, two skis
// knocking together. How they are played, and why two are never the same, is in rig.js and
// moments.js.
//
// Most of them are "modes": hit a ski, a pole or a tree and it rings at a few pitches of its own,
// and each of those dies away at its own speed. Snow and gloves kill the ringing early.

import { RATE } from './loops.js';

const TAU = Math.PI * 2;

/** Start from nothing, end in nothing, and never be louder than 1. */
function finish(x) {
  const n = x.length;
  const tail = Math.round(n * 0.25);
  let peak = 1e-9;
  for (let i = 0; i < n; i++) {
    if (i < 12) x[i] *= i / 12;
    if (i >= n - tail) x[i] *= 0.5 + 0.5 * Math.cos((Math.PI * (i - n + tail + 1)) / tail);
    peak = Math.max(peak, Math.abs(x[i]));
  }
  for (let i = 0; i < n; i++) x[i] /= peak;
  return x;
}

/** Add things that ring: [pitch in Hz, how loud, seconds to fade to a third]. */
function modes(x, list) {
  for (const [hz, loud, fall] of list) {
    const w = (TAU * hz) / RATE;
    for (let i = 0; i < x.length; i++) x[i] += loud * Math.sin(w * i) * Math.exp(-i / (fall * RATE));
  }
  return x;
}

/** Add a burst of noise, darker the lower `hz`. */
function puff(x, random, loud, rise, fall, hz) {
  const k = 1 - Math.exp((-TAU * hz) / RATE);
  let a = 0;
  let b = 0;
  for (let i = 0; i < x.length; i++) {
    a += (random() * 2 - 1 - a) * k;
    b += (a - b) * k;
    x[i] += (loud / Math.sqrt(k)) * b * (1 - Math.exp(-i / (rise * RATE))) * Math.exp(-i / (fall * RATE));
  }
  return x;
}

/** Add the front edge of a sharp sound: noise with the lows taken out. */
function snap(x, random, loud, fall) {
  let last = 0;
  for (let i = 0; i < x.length; i++) {
    const w = random() * 2 - 1;
    x[i] += loud * (w - last) * Math.exp(-i / (fall * RATE));
    last = w;
  }
  return x;
}

const blank = (seconds) => new Float32Array(Math.round(seconds * RATE));

/**
 * The weight of you arriving. It drops from a knock to a deep note in a few hundredths of a
 * second. A laptop can't play the deep note, so the notes above it carry it there.
 */
export function thump(random) {
  const x = blank(0.45);
  let turn = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    turn += (TAU * (58 + 105 * Math.exp(-t / 0.026))) / RATE;
    x[i] =
      Math.sin(turn) * Math.exp(-t / 0.085) +
      0.6 * Math.sin(turn * 2 + 0.3) * Math.exp(-t / 0.055) +
      0.3 * Math.sin(turn * 3) * Math.exp(-t / 0.035);
  }
  puff(x, random, 0.5, 0.002, 0.05, 300);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 1.5);
  return finish(x);
}

/** One end of a ski slapping down flat: short, dry, and over before the snow answers. */
export function slap(random) {
  const x = blank(0.12);
  modes(x, [
    [165, 0.35, 0.018], [420, 0.8, 0.014], [830, 0.9, 0.01],
    [1480, 0.85, 0.008], [2450, 0.6, 0.006], [3900, 0.35, 0.004],
  ]);
  snap(x, random, 0.35, 0.0015);
  return finish(x);
}

/**
 * A perfect pop: the tails leave the lip as one, a dry knock, and the sound shoots up after them.
 * The climb is what you learn to listen for, so it is in no other sound.
 */
export function crisp(random) {
  const x = blank(0.26);
  let turn = 0;
  let s1 = 0;
  let s2 = 0;
  let soft = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    const hz = 500 * Math.pow(3.4, t / 0.13);
    turn += (TAU * hz) / RATE;
    const w = random() * 2 - 1;
    soft += (w - soft) * 0.03;
    const shape = (1 - Math.exp(-t / 0.009)) * (t < 0.07 ? 1 : Math.exp(-(t - 0.07) / 0.026));
    // Air through a narrow gap that climbs with it. Mostly that, and only a little of the bare tone.
    const g = Math.tan((Math.PI * hz) / RATE);
    const a1 = 1 / (1 + g * (g + 0.22));
    const v1 = a1 * (s1 + g * (w - s2));
    const v2 = s2 + g * v1;
    s1 = 2 * v1 - s1;
    s2 = 2 * v2 - s2;
    x[i] = shape * (0.75 * v1 + (0.3 + soft * 1.6) * Math.sin(turn));
  }
  modes(x, [[185, 0.4, 0.013], [640, 0.4, 0.01], [1180, 0.4, 0.009], [1830, 0.75, 0.01], [2900, 0.3, 0.005]]);
  snap(x, random, 0.4, 0.0016);
  return finish(x);
}

/** A pop at the wrong time: legs pushing on nothing. No edge to it, and it sags. */
export function dull(random) {
  const x = blank(0.26);
  let turn = 0;
  let a = 0;
  let b = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    turn += (TAU * (72 + 75 * Math.exp(-t / 0.05))) / RATE;
    const k = 1 - Math.exp((-TAU * (190 + 620 * Math.exp(-t / 0.045))) / RATE);
    a += (random() * 2 - 1 - a) * k;
    b += (a - b) * k;
    const shape = (1 - Math.exp(-t / 0.014)) * Math.exp(-t / 0.05);
    x[i] = shape * (0.65 * Math.sin(turn) + (0.85 / Math.sqrt(k)) * b);
  }
  return finish(x);
}

/** One ski against the other. */
export function clack(random) {
  const x = blank(0.16);
  modes(x, [[305, 0.55, 0.026], [712, 1, 0.019], [1265, 0.7, 0.014], [2010, 0.45, 0.009], [3240, 0.25, 0.006]]);
  snap(x, random, 0.25, 0.0012);
  return finish(x);
}

/** A pole on its own: a thin tube rings high and long. */
export function ring(random) {
  const x = blank(0.38);
  modes(x, [[610, 0.3, 0.05], [1682, 1, 0.07], [3294, 0.55, 0.045], [5450, 0.2, 0.02]]);
  snap(x, random, 0.15, 0.001);
  return finish(x);
}

/** A tree trunk with snow on it. */
export function knock(random) {
  const x = blank(0.36);
  modes(x, [[97, 0.9, 0.07], [188, 1, 0.05], [331, 0.75, 0.036], [574, 0.45, 0.022], [1046, 0.25, 0.012]]);
  puff(x, random, 0.35, 0.0008, 0.012, 1400);
  return finish(x);
}

/** The tip of a pole going in. */
export function tick(random) {
  const x = blank(0.09);
  modes(x, [[230, 0.5, 0.012], [1640, 0.5, 0.006], [2890, 0.8, 0.005], [4700, 0.35, 0.003]]);
  puff(x, random, 0.4, 0.001, 0.012, 3800);
  return finish(x);
}

/** A bamboo stick pushed into the ground: the marker. */
export function plant(random) {
  const x = blank(0.2);
  modes(x, [[212, 0.6, 0.02], [396, 0.8, 0.026], [871, 1, 0.024], [1742, 0.4, 0.012]]);
  puff(x, random, 0.4, 0.002, 0.03, 2600);
  return finish(x);
}

/** A glove closing on the edge of a ski. */
export function pat(random) {
  const x = blank(0.2);
  puff(x, random, 1, 0.0012, 0.014, 900);
  modes(x, [[225, 0.6, 0.014], [985, 0.1, 0.05], [2650, 0.05, 0.035]]);
  return finish(x);
}

/** Skis meet a steel tube. The knock is the skis, the ring is the rail, and the longer pitches are the lower ones. */
export function clang(random) {
  const x = blank(0.95);
  modes(x, [
    [212, 0.5, 0.05], [468, 0.75, 0.2], [873, 0.7, 0.24], [1391, 0.8, 0.19], [2062, 0.55, 0.15], [2904, 0.35, 0.1], [4140, 0.18, 0.06],
    [475, 0.3, 0.17], [1404, 0.3, 0.16], // a hair beside two of them, so that it swims
  ]);
  modes(x, [[330, 0.9, 0.014], [760, 1.1, 0.011], [1520, 0.9, 0.008], [2600, 0.6, 0.005]]);
  snap(x, random, 0.4, 0.0013);
  return finish(x);
}

/** The same on a hollow box: no ring, only a short round boom under the knock. */
export function thunk(random) {
  const x = blank(0.32);
  modes(x, [[92, 0.9, 0.055], [171, 1, 0.045], [262, 0.7, 0.034], [436, 0.45, 0.02], [905, 0.35, 0.01], [1720, 0.25, 0.006]]);
  puff(x, random, 0.3, 0.0008, 0.016, 1900);
  return finish(x);
}
