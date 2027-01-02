// Short sounds that belong to the music and to the points, each drawn once as a curve, like the ones in ../hits.js.
// How they are played is in ../shorts.js.

import { RATE } from '../loops.js';

const TAU = Math.PI * 2;
const blank = (seconds) => new Float32Array(Math.round(seconds * RATE));

/** Starts from nothing, ends in nothing and is never louder than 1. */
function finish(x, tail = 0.3) {
  const n = x.length;
  const t = Math.round(n * tail);
  let top = 1e-9;
  for (let i = 0; i < n; i++) {
    if (i < 16) x[i] *= i / 16;
    if (i >= n - t) x[i] *= 0.5 + 0.5 * Math.cos((Math.PI * (i - n + t + 1)) / t);
    top = Math.max(top, Math.abs(x[i]));
  }
  for (let i = 0; i < n; i++) x[i] /= top;
  return x;
}

/** A tone that falls from one pitch to another, pushed a little so that a small speaker has something to play. */
function fall(seconds, from, to, quick, hold, ring, push) {
  const x = blank(seconds);
  let turn = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    turn += (TAU * (to + (from - to) * Math.exp(-t / quick))) / RATE;
    x[i] = Math.tanh(push * Math.sin(turn) * (t < hold ? 1 : Math.exp(-(t - hold) / ring)));
  }
  return x;
}

/** One beat of a heart, the first half: 78 to 41 Hz, and over at once. The second half is the same one, smaller. */
export const heart = () => {
  const x = fall(0.42, 78, 41, 0.02, 0.012, 0.055, 1.5);
  for (let i = 0; i < x.length; i++) x[i] *= Math.min(1, i / (0.012 * RATE)); // a heart has no click
  return finish(x, 0.4);
};

/** The floor of the music coming back: 120 to 36 Hz, held, and a second until it is gone. */
export const sub = () => finish(fall(1.5, 120, 36, 0.07, 0.3, 0.32, 1.7));

/** A kick that lands with you. */
export const boot = () => finish(fall(0.6, 175, 48, 0.03, 0.03, 0.12, 2));

/** Something huge far away: the skull closing behind you. */
export function boom(random) {
  const x = fall(1.6, 62, 41, 0.25, 0.08, 0.4, 1.3);
  let a = 0;
  let b = 0;
  for (let i = 0; i < x.length; i++) {
    a += (random() * 2 - 1 - a) * 0.02;
    b += (a - b) * 0.02;
    x[i] += b * 5 * Math.exp(-i / RATE / 0.3);
  }
  return finish(x);
}

/** A spark that jumps: a handful of very short ticks that get rarer. */
export function crackle(random) {
  const x = blank(0.22);
  let t = 0;
  for (let k = 0; k < 16; k++) {
    const at = Math.round(t * RATE);
    const long = 20 + Math.round(random() * 60);
    const loud = (0.4 + 0.6 * random()) * Math.exp(-t / 0.09);
    let last = 0;
    for (let i = 0; i < long * 5 && at + i < x.length; i++) {
      const w = random() * 2 - 1;
      x[at + i] += (w - last * 0.9) * Math.exp(-i / long) * loud;
      last = w;
    }
    t += 0.004 + 0.022 * random() * (1 + k * 0.1);
  }
  return finish(x);
}

/** A tone that climbs from 1,200 to 2,200 Hz and grows: whatever comes next, it comes now. */
export function climb(random) {
  const x = blank(1.1);
  const turn = [0, 0, 0];
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    const p = i / x.length;
    const hz = 1200 * (2200 / 1200) ** p;
    let y = 0;
    for (let k = 0; k < 3; k++) {
      turn[k] += (TAU * hz * [0.5, 1, 1.006][k]) / RATE;
      y += Math.sin(turn[k] + 0.4 * Math.sin(TAU * 6 * p * p)) * [0.5, 0.6, 0.6][k];
    }
    s += (random() * 2 - 1 - s) * 0.3;
    x[i] = (y * 0.5 + s * 0.35) * p * p;
  }
  return finish(x, 0.02);
}

/** A cymbal, for a landing that deserves one: six square waves that don't fit, and hiss. */
export function crash(random) {
  const x = blank(1.9);
  const list = [2, 3, 4.16, 5.43, 6.79, 8.21].map((v) => ({ p: random(), d: (v * 590) / RATE }));
  let a = 0;
  let b = 0;
  const k = 1 - Math.exp((-TAU * 3800) / RATE);
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    let y = (random() * 2 - 1) * 2.2;
    for (const o of list) {
      o.p = (o.p + o.d) % 1;
      y += o.p < 0.5 ? 0.35 : -0.35;
    }
    a += (y - a) * k;
    b += (y - a - b) * k;
    x[i] = (y - a - b) * (0.7 * Math.exp(-t / 0.5) + 0.3 * Math.exp(-t / 0.06));
  }
  return finish(x);
}

export const PING = 72; // the note of it, played at normal speed: the C above the middle one

/** A tiny glass bell. Played faster or slower it gives any note, so it can always fit the music. */
export function ping() {
  const x = blank(0.9);
  const w = (TAU * 440 * 2 ** ((PING - 69) / 12)) / RATE;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    x[i] = Math.sin(w * i + 0.9 * Math.exp(-t / 0.05) * Math.sin(w * 2 * i)) * Math.exp(-t / 0.22) + 0.25 * Math.sin(w * 3.01 * i) * Math.exp(-t / 0.05);
  }
  return finish(x);
}

/** The same bell gone dull: a string that is let go. It sags by a tone and a half on its way out. */
export function sag() {
  const x = blank(0.7);
  let turn = 0;
  let low = 0;
  const base = 440 * 2 ** ((PING - 69) / 12);
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    turn += (TAU * base * 2 ** ((-1.5 * Math.min(1, t / 0.45)) / 12)) / RATE;
    const y = Math.sin(turn) + 0.5 * Math.sin(turn * 2) + 0.25 * Math.sin(turn * 3);
    low += (y - low) * (0.03 + 0.12 * Math.exp(-t / 0.06));
    x[i] = low * Math.exp(-t / 0.2);
  }
  return finish(x);
}

// ------------------------------------------------------------------------- what only the higher levels of flow have

/** A filter with memory, set as it goes: what it lets through, for noise that has to move. */
function band() {
  let s1 = 0;
  let s2 = 0;
  return (x, hz, q) => {
    const g = Math.tan((Math.PI * hz) / RATE);
    const a = 1 / (1 + g * (g + 1 / q));
    const v1 = a * (s1 + g * (x - s2));
    const v2 = s2 + g * v1;
    s1 = 2 * v1 - s1;
    s2 = 2 * v2 - s2;
    return v1 / q;
  };
}

/** Blood, as a doctor hears it through the skin: one push of it past your ear, up at once and slowly down, and a smaller one behind it. */
export function blood(random) {
  const x = blank(0.72);
  const near = band();
  const far = band();
  let turn = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    const push = Math.min(1, t / 0.07) * Math.exp(-Math.max(0, t - 0.07) / 0.13);
    const after = t < 0.3 ? 0 : 0.42 * Math.min(1, (t - 0.3) / 0.05) * Math.exp(-Math.max(0, t - 0.35) / 0.12);
    const goes = push + after; // how fast it runs, and so how high it sounds and how loud
    const noise = random() * 2 - 1;
    turn += (TAU * (52 + 26 * goes)) / RATE;
    x[i] = goes * (near(noise, 170 + 520 * goes, 2.2) + 0.5 * far(noise, 420 + 1250 * goes, 1.6) + 0.55 * Math.sin(turn));
  }
  return finish(x, 0.2);
}

/** One breath in, through an open mouth: two rings of a throat that get higher as the lungs fill up. */
export function breath(random) {
  const x = blank(1.1);
  const throat = band();
  const teeth = band();
  const air = band();
  for (let i = 0; i < x.length; i++) {
    const p = i / x.length;
    const loud = Math.sin(Math.PI * p ** 1.5) ** 1.3 * (1 + 0.12 * Math.sin(TAU * 23 * p) * (1 - p)); // it shakes a little as it begins
    const noise = random() * 2 - 1;
    x[i] = loud * (throat(noise, 520 + 520 * p, 3) + 0.8 * teeth(noise, 1500 + 900 * p, 2.6) + 0.35 * air(noise, 4200 + 1800 * p, 0.9));
  }
  return finish(x, 0.06);
}

/** One thread of light: a string that is hardly there and then grows and grows. The higher rings come in last. */
function thread(note, random) {
  const x = blank(2.5);
  const w = (TAU * 440 * 2 ** ((note - 69) / 12)) / RATE;
  for (const k of [1, 2, 3, 4, 5, 6, 8]) {
    // Two of every ring, a hair apart, so that they drift into each other and out again.
    for (const apart of [-0.0009, 0.0011]) {
      const turn = w * k * (1 + apart * (0.5 + random()));
      const c = 2 * Math.cos(turn);
      const from = random() * TAU;
      let y0 = Math.sin(from - turn);
      let y1 = Math.sin(from);
      let v = 0;
      let step = 0;
      const curve = (i) => ((i / x.length) ** (0.35 * (k - 1)) * (0.25 + 0.75 * (i / x.length) ** 1.2) * Math.min(1, i / (0.06 * RATE))) / k ** 1.15;
      for (let i = 0; i < x.length; i++) {
        if ((i & 255) === 0) step = (curve(i + 256) - (v = curve(i))) / 256; // how loud it is, worked out now and then
        x[i] += y1 * v;
        v += step;
        const y = c * y1 - y0;
        y0 = y1;
        y1 = y;
      }
    }
  }
  return finish(x, 0.02);
}
export const THREADS = { threadLow: 48, threadMid: 62, threadHigh: 76 }; // the notes they are drawn at
export const threadLow = (random) => thread(THREADS.threadLow, random);
export const threadMid = (random) => thread(THREADS.threadMid, random);
export const threadHigh = (random) => thread(THREADS.threadHigh, random);

export const THROB = 45; // the note of it, the A two octaves under the one everybody tunes to

/** A short low string that is plucked and dulled at once: what drives you on the third level. */
export function throb() {
  const x = blank(0.34);
  const w = (TAU * 440 * 2 ** ((THROB - 69) / 12)) / RATE;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    let y = 0;
    for (let k = 1; k <= 9; k++) y += (Math.sin(w * k * i) * Math.exp(-t * (7 + 5 * k))) / k ** 0.8;
    x[i] = Math.tanh(1.6 * y);
  }
  return finish(x);
}
