// Drums. Each one is added into a part at a sample and wraps round the end. `v` is how hard, 0 to 1. No two hits are the
// same: the noise in them goes on where the last one stopped.

import { Filter, put, RATE, TAU } from './tone.js';

/** A sine that falls from `top` to `bottom`. `fall` and `ring` are seconds to a third, `push` is dirt. */
export function kick(out, at, v, random, { top = 190, bottom = 50, fall = 0.03, hold = 0.03, ring = 0.16, click = 0.35, push = 1.6 } = {}) {
  let p = 0;
  const n = Math.round((hold + ring * 5) * RATE);
  const hp = new Filter(2500, 0.7);
  const k = 1 / Math.tanh(push);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const f = bottom + (top - bottom) * Math.exp(-t / fall) + top * 2.2 * Math.exp(-t / 0.0035);
    p += f / RATE;
    const a = Math.min(1, i / 24) * (t < hold ? 1 : Math.exp(-(t - hold) / ring));
    hp.run((random() * 2 - 1) * Math.exp(-t / 0.004));
    const y = (Math.tanh(push * Math.sin(TAU * p)) * k * a + hp.high * click) * v;
    put(out, at + i, y, y);
  }
}

/** Two tuned skins and the wires under them. */
export function snare(out, at, v, random, { tone = 185, ring = 0.07, wires = 0.11, tail = 0.04, bright = 5200, body = 0.55 } = {}) {
  const n = Math.round(wires * 7 * RATE);
  const band = [new Filter(bright * 0.5, 0.5), new Filter(bright * 0.5, 0.5)];
  const lift = [new Filter(900, 0.7), new Filter(900, 0.7)];
  let p = 0;
  let q = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const bend = 1 + 0.5 * Math.exp(-t / 0.012);
    p += (tone * bend) / RATE;
    q += (tone * 1.58 * bend) / RATE;
    const skin = (Math.sin(TAU * p) + 0.6 * Math.sin(TAU * q)) * Math.exp(-t / ring) * body;
    const a = Math.min(1, i / 12) * (0.8 * Math.exp(-t / (wires * 0.45)) + 0.2 * Math.exp(-t / (wires * 1.6)) + tail * Math.exp(-t / 0.3));
    const s = [0, 0];
    for (let c = 0; c < 2; c++) {
      lift[c].run(random() * 2 - 1);
      const w = lift[c].high;
      band[c].run(w);
      s[c] = (band[c].band * 0.9 + w * 0.38) * a;
    }
    const mid = (s[0] + s[1]) * 0.5; // mostly in the middle
    put(out, at + i, (skin + mid * 0.8 + s[0] * 0.4) * v, (skin + mid * 0.8 + s[1] * 0.4) * v);
  }
}

/** Four hands, not quite together. */
export function clap(out, at, v, random, { pitch = 1350, tail = 0.1, wide = 0.7 } = {}) {
  const hands = [0, 0.0095 + random() * 0.002, 0.02 + random() * 0.003, 0.0285 + random() * 0.003];
  const n = Math.round(tail * 6 * RATE);
  const F = [new Filter(pitch, 1.1), new Filter(pitch * 1.12, 1.1)];
  const H = [new Filter(3200, 0.6), new Filter(3200, 0.6)];
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    let a = 0;
    for (let h = 0; h < 4; h++) if (t >= hands[h]) a = Math.max(a, h < 3 ? Math.exp(-(t - hands[h]) / 0.0045) : 0.9 * Math.exp(-(t - hands[h]) / (tail * 0.55)));
    const s = [0, 0];
    for (let c = 0; c < 2; c++) {
      const w = random() * 2 - 1;
      F[c].run(w);
      H[c].run(w);
      s[c] = (F[c].band * 1.5 + H[c].high * 0.16) * a;
    }
    const mid = (s[0] + s[1]) * 0.5;
    put(out, at + i, (mid + (s[0] - mid) * wide) * v, (mid + (s[1] - mid) * wide) * v);
  }
}

const METAL = [2, 3, 4.16, 5.43, 6.79, 8.21];

/** Six square waves that don't fit each other, and hiss. `ring` 0.02 closed, 0.25 open, 1 a cymbal. */
export function hat(out, at, v, random, { ring = 0.03, pitch = 530, low = 7200, side = 0.15, hiss = 0.5, soft = 0 } = {}) {
  const n = Math.round(Math.min(ring * 7, 4) * RATE);
  const F = [new Filter(low, 0.8), new Filter(low, 0.8)];
  const top = [new Filter(11500, 0.6), new Filter(11500, 0.6)];
  const ph = METAL.map(() => random());
  const l = 0.5 - side * 0.5;
  const r = 0.5 + side * 0.5;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    let m = 0;
    for (let k = 0; k < 6; k++) {
      ph[k] += (pitch * METAL[k]) / RATE;
      if (ph[k] >= 1) ph[k] -= 1;
      m += ph[k] < 0.5 ? 1 : -1;
    }
    const a = (soft ? Math.min(1, t / soft) : Math.min(1, i / 6)) * (0.65 * Math.exp(-t / ring) + 0.35 * Math.exp(-t / (ring * 0.3)));
    const w = random() * 2 - 1;
    F[0].run(m * 0.15 + w * hiss);
    F[1].run(m * 0.15 + (w * 0.5 + (random() * 2 - 1) * 0.5) * hiss);
    put(out, at + i, top[0].run(F[0].high) * a * v * l * 2, top[1].run(F[1].high) * a * v * r * 2);
  }
}

/** Beads in a tube: noise that swells for a moment before it stops. */
export function shaker(out, at, v, random, { pitch = 7200, rise = 0.018, fall = 0.03, side = -0.35 } = {}) {
  hat(out, at - Math.round(rise * RATE * 0.5), v * 0.8, random, { ring: fall, low: pitch * 0.72, side, hiss: 1, soft: rise, pitch: 20 });
}

/** A skin hit by a hand, or wood, or a rim: one or two sines and a tick. */
export function skin(out, at, v, random, { tone = 260, over = 1.6, ring = 0.09, bend = 0.25, tick = 0.15, side = 0.3 } = {}) {
  const n = Math.round(ring * 6 * RATE);
  let p = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    p += (tone * (1 + bend * Math.exp(-t / 0.018))) / RATE;
    const y = (Math.sin(TAU * p) * 0.8 + Math.sin(TAU * p * over) * 0.35 * Math.exp(-t / (ring * 0.35))) * Math.exp(-t / ring) * Math.min(1, i / 10) + (random() * 2 - 1) * tick * Math.exp(-t / 0.003);
    put(out, at + i, y * v * (1 - Math.max(0, side)), y * v * (1 + Math.min(0, side)));
  }
}
