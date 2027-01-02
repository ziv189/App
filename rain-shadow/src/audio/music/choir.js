// What fills the room: many saws at once, voices, rising air and the dust of an old record.

import { Filter, hz, put, RATE, saw, swell, TAU } from './tone.js';

/** Saws, a few hairs apart and spread over both ears, through a filter that opens and closes. Pads, stabs, big chords. */
export function saws(out, at, long, notes, v, random, { voices = 5, apart = 0.14, up = 0.5, off = 0.8, cut = 900, open = 0, grow = 1, fall = 0, q = 0.7, wide = 0.9, drift = 0 } = {}) {
  const n = Math.round(long + off * 5 * RATE);
  const list = [];
  for (const note of notes) {
    for (let k = 0; k < voices; k++) {
      const x = voices === 1 ? 0 : (k / (voices - 1)) * 2 - 1;
      const side = 0.5 + x * 0.5 * wide * (k & 1 ? 1 : -1);
      list.push({ p: random(), d: hz(note + x * apart + (random() - 0.5) * 0.03) / RATE, l: Math.cos((side * Math.PI) / 2), r: Math.sin((side * Math.PI) / 2) });
    }
  }
  const F = [new Filter(cut, q), new Filter(cut, q)];
  const G = [new Filter(cut, 0.6), new Filter(cut, 0.6)];
  const k = v / Math.sqrt(list.length) * 1.5;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    if ((i & 31) === 0) {
      const e = fall ? Math.exp(-t / fall) : grow ? Math.min(1, t / grow) : 1;
      const c = cut + open * e + drift * Math.sin(TAU * 0.13 * (t + at / RATE));
      for (let c2 = 0; c2 < 2; c2++) {
        F[c2].set(c, q);
        G[c2].set(c * 1.25, 0.6);
      }
    }
    let l = 0;
    let r = 0;
    for (const o of list) {
      o.p += o.d;
      if (o.p >= 1) o.p -= 1;
      const y = saw(o.p, o.d);
      l += y * o.l;
      r += y * o.r;
    }
    const a = swell(i, long, up, off) * k;
    put(out, at + i, G[0].run(F[0].run(l)) * a, G[1].run(F[1].run(r)) * a);
  }
}

// Where a throat rings, for five ways to open your mouth.
const MOUTH = { ah: [730, 1090, 2440, 3400], oh: [500, 860, 2400, 3300], oo: [320, 800, 2250, 3200], eh: [560, 1750, 2500, 3500], mm: [260, 1050, 2200, 3000] };
const LOUD = [1, 0.62, 0.3, 0.16];

/** Voices that were never anybody's: a buzz through four rings of a throat, some breath, and a shake that comes late. */
export function choir(out, at, long, note, v, random, { from = 'ah', to = from, people = 3, up = 0.25, off = 0.35, breath = 0.05, shake = 0.16, side = 0, slide = 0, drop = 0 } = {}) {
  const n = Math.round(long + off * 5 * RATE);
  const F = [0, 1].map((c) => MOUTH[from].map((f) => new Filter(f * (c ? 1.02 : 0.985), 7)));
  const list = Array.from({ length: people }, (_, i) => ({ p: random(), d: 0, off: (random() - 0.5) * 0.22, rate: 4.9 + random() * 0.9, t0: random() * 6, side: people === 1 ? 0.5 : i / (people - 1) }));
  const k = (v * 1.9) / Math.sqrt(people);
  let darkL = 0;
  let darkR = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    if ((i & 63) === 0) {
      const m = Math.min(1, t / Math.max(0.08, (long / RATE) * 0.5));
      for (let c = 0; c < 2; c++) for (let j = 0; j < 4; j++) F[c][j].set((MOUTH[from][j] * (1 - m) + MOUTH[to][j] * m) * (c ? 1.02 : 0.985), 6 + j * 2);
    }
    let l = 0;
    let r = 0;
    if ((i & 15) === 0) {
      const late = Math.min(1, Math.max(0, t - 0.25) / 0.5) * shake;
      const bend = slide * Math.exp(-t / 0.05) - drop * Math.min(1, Math.max(0, (i - long * 0.7) / (long * 0.3)));
      for (const o of list) o.d = hz(note + o.off * 0.5 + bend + late * Math.sin(TAU * o.rate * t + o.t0)) / RATE;
    }
    for (const o of list) {
      o.p += o.d;
      if (o.p >= 1) o.p -= 1;
      const y = saw(o.p, o.d);
      l += y * (1 - o.side * 0.8);
      r += y * (0.2 + o.side * 0.8);
    }
    const w = (random() * 2 - 1) * breath * 3;
    darkL += (l - darkL) * 0.45;
    darkR += (r - darkR) * 0.45;
    let yl = 0;
    let yr = 0;
    for (let j = 0; j < 4; j++) {
      F[0][j].run(darkL + w);
      F[1][j].run(darkR + w);
      yl += F[0][j].band * LOUD[j];
      yr += F[1][j].band * LOUD[j];
    }
    const a = swell(i, long, up, off) * k;
    put(out, at + i, yl * a * (1 - Math.max(0, side)), yr * a * (1 + Math.min(0, side)));
  }
}

/** Air that rises (or falls) toward a moment: `long` samples that end at `at + long`. */
export function rush(out, at, long, v, random, { from = 400, to = 7000, q = 1.2, tone = 0, side = 0.5, curve = 2 } = {}) {
  const F = [new Filter(from, q), new Filter(from, q)];
  let p = 0;
  for (let i = 0; i < long; i++) {
    const x = i / long;
    if ((i & 63) === 0) for (const f of F) f.set(from * (to / from) ** x, q);
    const a = x ** curve * Math.min(1, (long - i) / 200) * v;
    p += (tone * 2 ** x) / RATE;
    const t = tone ? Math.sin(TAU * p) * 0.35 : 0;
    const sway = side * Math.sin(x * 9);
    F[0].run(random() * 2 - 1);
    F[1].run(random() * 2 - 1);
    put(out, at + i, (F[0].band + t) * a * (1 - sway), (F[1].band + t) * a * (1 + sway));
  }
}

/** The dust of a record: ticks, a few pops, and a hum of hiss. Fills the whole loop. */
export function dust(out, random, { ticks = 9, hiss = 0.012, pops = 0.5 } = {}) {
  const n = out[0].length;
  const H = [new Filter(1800, 0.6), new Filter(1800, 0.6)];
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 2; c++) {
      H[c].run(random() * 2 - 1);
      out[c][i] += H[c].high * hiss;
    }
  }
  const all = (n / RATE) * (ticks + pops);
  for (let k = 0; k < all; k++) {
    const at = Math.floor(random() * n);
    const big = k > (n / RATE) * ticks;
    const v = (big ? 0.12 : 0.05) * (0.3 + random() * random());
    const f = (big ? 700 : 2600 + random() * 4000) * TAU / RATE;
    const r = big ? 40 : 9;
    const side = random();
    for (let i = 0; i < r * 6; i++) put(out, at + i, Math.sin(f * i) * Math.exp(-i / r) * v * (1 - side), Math.sin(f * i) * Math.exp(-i / r) * v * side);
  }
}
