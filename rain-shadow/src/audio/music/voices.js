// Everything with one pitch at a time. `at` and `long` are samples, `note` a number (60 is the C in the middle of a piano),
// `v` how hard, 0 to 1.

import { Filter, hz, put, RATE, saw, swell, TAU } from './tone.js';

/**
 * The bass: one voice for the whole line, so that it can slide. `line` is a list of { at, long, note, v, slide }.
 * kind 'deep' is a sine pushed until small speakers can hear it, 'round' is a plucked string without strings, 'saw' growls.
 */
export function bass(out, line, { kind = 'deep', push = 1.8, up = 0.004, off = 0.05, fall = 1.2, glide = 0.045, cut = 500, open = 900, pluck = 0.12, knock = 0.6 } = {}) {
  const F = new Filter(cut, 0.9);
  const G = new Filter(cut, 0.6);
  let p = 0;
  let q = 0;
  let f = line.length ? hz(line[0].note) : 50;
  const k = 1 / Math.tanh(push);
  line.forEach((m, index) => {
    const next = line[index + 1];
    const goal = hz(m.note);
    if (!m.slide) f = goal;
    const room = next ? next.at - m.at : m.long + 4 * off * RATE;
    const n = Math.round(Math.min(m.long + 5 * off * RATE, room));
    const ease = 1 - Math.exp(-1 / (glide * RATE));
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      f += (goal - f) * ease;
      const bend = kind === 'deep' && !m.slide ? 1 + knock * Math.exp(-t / 0.011) : 1;
      p += (f * bend) / RATE;
      q += (f * 1.006) / RATE;
      if (p >= 1) p -= 1;
      if (q >= 1) q -= 1;
      // The last three milliseconds before the next note are faded, or it would click.
      const a = swell(i, m.long, m.slide ? 0.001 : up, off) * Math.exp(-t / fall) * (next ? Math.min(1, (n - i) / 96) : 1) * m.v;
      let y;
      if (kind === 'deep') {
        y = Math.tanh(push * (Math.sin(TAU * p) * 0.9 + 0.12 * Math.sin(TAU * 2 * p)) * (0.35 + 0.65 * a)) * k * Math.min(1, a * 1.4);
      } else if (kind === 'round') {
        if ((i & 31) === 0) F.set(cut + open * m.v * Math.exp(-t / pluck), 0.8);
        y = Math.tanh(push * (F.run(0.55 * (4 * Math.abs(p - 0.5) - 1) + 0.25 * saw(p, f / RATE)) + 0.55 * Math.sin(TAU * p)) * a) * k;
      } else {
        if ((i & 31) === 0) {
          F.set(cut + open * m.v * Math.exp(-t / pluck), 1.1);
          G.set(cut * 1.6 + open * m.v * Math.exp(-t / pluck), 0.6);
        }
        y = Math.tanh(push * (G.run(F.run(0.5 * saw(p, f / RATE) + 0.5 * saw(q, (f * 1.006) / RATE))) + 0.35 * Math.sin(TAU * p)) * a) * k;
      }
      put(out, m.at + i, y, y);
    }
  });
}

/** Electric piano: one wave bends another, harder when you hit harder, and a little bell on top. */
export function keys(out, at, long, note, v, random, { bright = 1, ring = 1.3, side = 0, wobble = 0.22, off = 0.09 } = {}) {
  const f = hz(note);
  const r = ring * 2 ** ((60 - note) / 24);
  const n = Math.round(Math.min(long + off * 6 * RATE, r * 5 * RATE));
  const w = (TAU * f) / RATE;
  const drift = 1 + (random() - 0.5) * 0.0016;
  const l = 1 - Math.max(0, side);
  const rr = 1 + Math.min(0, side);
  const t0 = random() * TAU;
  // Everything that dies away is multiplied down bit by bit: working out the curve anew for every sample takes too long.
  const less = [r, r * 0.18, 0.28, 0.05].map((s) => Math.exp(-1 / (s * RATE)));
  let [slow, fast, bite, ting] = [0.75, 0.25, 0.25 + 1.7 * v * v * bright, 0.16 * v * bright];
  let pan = 0;
  for (let i = 0; i < n; i++) {
    const a = swell(i, long, 0.0015, off) * (slow + fast) * v;
    let y = Math.sin(w * i + (bite + 0.18) * Math.sin(w * i * drift + 0.3));
    if (ting > 1e-4) y += ting * Math.sin(w * i * 2 + 1.1 * Math.sin(w * 14 * i));
    if ((i & 31) === 0) pan = wobble * Math.sin((TAU * 4.7 * i) / RATE + t0);
    slow *= less[0];
    fast *= less[1];
    bite *= less[2];
    ting *= less[3];
    put(out, at + i, y * a * l * (1 + pan), y * a * rr * (1 - pan));
  }
}

/** A plucked string: a burst of noise goes round in a loop of the right length and loses its top on the way. */
export function string(out, at, long, note, v, random, { soft = 0.5, ring = 2.2, side = 0, off = 0.05, pick = 0.18, bend = 0 } = {}) {
  const f = hz(note);
  const size = RATE / f;
  const line = new Float32Array(Math.ceil(size) + 4);
  const F = new Filter(900 + 5200 * v * (1 - soft * 0.7), 0.6);
  const m = line.length;
  const noise = Array.from({ length: m }, () => random() * 2 - 1);
  const gap = Math.round(pick * size);
  for (let i = 0; i < m * 2; i++) {
    const y = F.run(noise[i % m] - noise[(i + m - gap) % m] * 0.8);
    if (i >= m) line[i - m] = y;
  }
  const back = 10 ** (-3 / (f * ring));
  const keep = 0.5 + 0.42 * (1 - soft);
  let w = 0;
  let last = 0;
  const n = Math.round(Math.min(long + off * 6 * RATE, ring * RATE));
  const body = new Filter(220, 1.1);
  const l = 1 - Math.max(0, side);
  const r = 1 + Math.min(0, side);
  for (let i = 0; i < n; i++) {
    const s = size * (bend ? 1 - bend * Math.min(1, i / (0.12 * RATE)) * 0.0595 : 1) - (1 - keep) * 0.5;
    const back1 = (w - s + 4 * m) % m;
    const j = Math.floor(back1);
    const t = back1 - j;
    const y = line[j] * (1 - t) + line[(j + 1) % m] * t;
    const z = y * keep + last * (1 - keep);
    last = y;
    line[w] = z * back;
    if (++w === m) w = 0;
    body.run(y);
    const a = swell(i, long, 0.0006, off) * v;
    put(out, at + i, (y + body.band * 0.5) * a * l, (y + body.band * 0.5) * a * r);
  }
}

/** A bell, or glass: two waves whose pitches don't fit. */
export function bell(out, at, long, note, v, random, { ratio = 3.5, bite = 1.6, ring = 1.1, side = 0, shake = 0 } = {}) {
  const w = (TAU * hz(note)) / RATE;
  const n = Math.round(ring * 5 * RATE);
  const l = 1 - Math.max(0, side);
  const r = 1 + Math.min(0, side);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const a = Math.min(1, i / 40) * Math.exp(-t / ring) * (i < long ? 1 : Math.exp(-(i - long) / RATE / 0.35)) * v;
    const s = shake ? shake * Math.sin(TAU * 5.6 * t) * Math.min(1, t / 0.3) : 0;
    const y = Math.sin(w * i + s + bite * Math.exp(-t / (ring * 0.3)) * Math.sin(w * ratio * i)) + 0.3 * Math.sin(w * 2.003 * i) * Math.exp(-t / (ring * 0.5));
    put(out, at + i, y * a * l, y * a * r);
  }
}

/** One singing line on a synth: a saw and a square a hair apart that slide from note to note. */
export function lead(out, line, random, { glide = 0.04, cut = 1400, open = 2200, q = 1.1, up = 0.008, off = 0.12, shake = 0.14, mix = 0.5, apart = 0.09, wide = 0.5, fall = 0.25 } = {}) {
  const p = [0.1, 0.4, 0.7, 0.2];
  const d = [0, 0, 0, 0];
  const F = [new Filter(cut, q), new Filter(cut, q)];
  let m0 = line.length ? line[0].note : 60;
  line.forEach((m, index) => {
    const next = line[index + 1];
    const n = Math.round(Math.min(m.long + 6 * off * RATE, next ? next.at - m.at : 1e9));
    if (!m.slide) m0 = m.note;
    const ease = 1 - Math.exp(-16 / (glide * RATE));
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      if ((i & 15) === 0) {
        const late = Math.min(1, Math.max(0, t - 0.18) / 0.35) * shake * Math.sin(TAU * 5.3 * t);
        for (let k = 0; k < 4; k++) d[k] = hz(m0 + late + (k - 1.5) * apart) / RATE;
        m0 += (m.note - m0) * ease;
      }
      if ((i & 31) === 0) for (const f of F) f.set(cut + open * m.v * Math.exp(-t / fall), q);
      let l = 0;
      let r = 0;
      for (let k = 0; k < 4; k++) {
        p[k] += d[k];
        if (p[k] >= 1) p[k] -= 1;
        let y = saw(p[k], d[k]);
        if (k & 1) {
          let s = p[k] + 0.5;
          if (s >= 1) s -= 1;
          y = (y - saw(s, d[k])) * 0.7; // a saw minus a shifted saw is a square
        }
        y *= k & 1 ? mix : 1 - mix * 0.5;
        const side = 0.5 + ((k - 1.5) / 3) * wide;
        l += y * (1 - side);
        r += y * side;
      }
      const a = swell(i, m.long, m.slide ? 0.002 : up, off) * m.v * 0.5 * (next ? Math.min(1, (n - i) / 96) : 1);
      put(out, m.at + i, F[0].run(l) * a, F[1].run(r) * a);
    }
  });
}
