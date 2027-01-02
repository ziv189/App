// Four hundred people, drawn from noise and single pulses: no recording of anybody. A voice is a row of small knocks, as many
// a second as it is high, and what makes an "a" or an "o" out of it is the mouth behind: two or three narrow filters. Many
// voices with the same mouth share its filters, so a whole crowd costs as much as three people.
//
// murmur and roar are loops, drawn on a circle like all of them (loops.js). ooh, claps and bell are single sounds.

import { filter, level, RATE, white } from './loops.js';

/** Mouths: how high the filters sit (Hz), how narrow they are, and how loud each of them is. */
const AH = [[780, 5, 1], [1230, 7, 0.55], [2650, 8, 0.16]];
const OH = [[470, 5, 1], [820, 6, 0.5], [2500, 8, 0.07]];
const EH = [[560, 5, 1], [1720, 8, 0.38], [2500, 8, 0.16]];

/** Puts the knocks of one voice on a circle. `high(u)` is how high it is and `loud(u)` how loud, for u from 0 to 1 once around. */
function speak(x, random, high, loud) {
  const n = x.length;
  let at = random() * 300;
  while (at < n) {
    const u = at / n;
    const k = loud(u);
    if (k > 0.01) {
      const i = Math.floor(at);
      x[i] += k;
      x[(i + 1) % n] -= k * 0.72; // the throat closes
    }
    at += (RATE / high(u)) * (1 + (random() - 0.5) * 0.035);
  }
}

/** What a mouth makes of it. */
function mouth(x, formants) {
  const sum = new Float32Array(x.length);
  for (const [hz, q, much] of formants) {
    const y = filter(Float32Array.from(x), 'band', hz, q);
    for (let i = 0; i < sum.length; i++) sum[i] += y[i] * much;
  }
  return sum;
}

const add = (to, from, much = 1) => { for (let i = 0; i < to.length; i++) to[i] += from[i] * much; };
const wave = (u, times, start) => Math.sin(Math.PI * 2 * (u * times + start)); // whole times around, so it closes

/** People who talk to each other while nothing happens: short words, pauses, and somebody laughs. */
export function murmur(random) {
  const ear = () => {
    const all = new Float32Array(Math.round(5.3 * RATE));
    for (const shape of [AH, OH, EH]) {
      const x = new Float32Array(all.length);
      for (let v = 0; v < 9; v++) {
        const low = 95 + random() * 130;
        const words = 13 + Math.floor(random() * 12); // in one round
        const talks = 1 + Math.floor(random() * 2);
        const [a, b, c, d] = [random(), random(), random(), random()];
        const near = 0.25 + random() ** 2;
        speak(x, random, (u) => low * (1 + 0.1 * wave(u, 5, a) + 0.07 * wave(u, words, b)), (u) => near * Math.max(0, wave(u, words, c)) * Math.max(0, wave(u, talks, d) + 0.25));
      }
      add(all, level(mouth(x, shape), 0.1));
    }
    add(all, level(filter(white(5.3, random), 'band', 900, 0.8), 0.018));
    return level(all, 0.25);
  };
  return [ear(), ear()];
}

/** Everybody at once: long open voices that swell one after the other, breath, and two who can whistle on their fingers. */
export function roar(random) {
  const ear = () => {
    const all = new Float32Array(Math.round(4.3 * RATE));
    const n = all.length;
    for (const [shape, much] of [[AH, 1], [EH, 0.7], [OH, 0.5]]) {
      const x = new Float32Array(n);
      for (let v = 0; v < 13; v++) {
        const high = 190 + random() * 260;
        const swells = 1 + Math.floor(random() * 4);
        const [a, b, c] = [random(), random(), random()];
        speak(x, random, (u) => high * (1 + 0.13 * wave(u, swells, a) + 0.02 * wave(u, 23, b)), (u) => 0.35 + 0.65 * Math.max(0, wave(u, swells, c)));
      }
      add(all, level(mouth(x, shape), 0.1), much);
    }
    add(all, level(filter(white(4.3, random), 'band', 1700, 0.5), 0.05));
    for (let k = 0; k < 2; k++) {
      const from = Math.floor(random() * n * 0.8);
      const long = RATE * (0.35 + random() * 0.35);
      const hz = 1900 + random() * 900;
      let turn = 0;
      for (let i = 0; i < long; i++) {
        const u = i / long;
        turn += (Math.PI * 2 * hz * (1 + 0.28 * Math.sin(Math.PI * u) ** 2)) / RATE;
        all[(from + i) % n] += Math.sin(turn) * 0.045 * Math.sin(Math.PI * u) ** 0.5;
      }
    }
    return level(all, 0.25);
  };
  return [ear(), ear()];
}

/** Gloves that clap: each a short dull thud, two hundred a second, never twice the same. */
export function claps(random) {
  const ear = () => {
    const n = Math.round(3.7 * RATE);
    const x = new Float32Array(n);
    const long = Math.round(0.016 * RATE);
    for (let k = 0; k < 3.7 * 190; k++) {
      const at = Math.floor(random() * n);
      const loud = 0.15 + random() ** 3;
      for (let i = 0; i < long; i++) x[(at + i) % n] += (random() * 2 - 1) * loud * Math.exp(-i / (0.0026 * RATE));
    }
    const dull = filter(Float32Array.from(x), 'band', 720, 0.9);
    add(dull, filter(x, 'band', 1900, 0.8), 0.45);
    return level(dull, 0.25);
  };
  return [ear(), ear()];
}

/** "Oooh": a fall. Forty voices that go down together. */
export function ooh(random) {
  const n = Math.round(1.7 * RATE);
  const x = new Float32Array(n);
  for (let v = 0; v < 38; v++) {
    const high = 150 + random() * 190;
    const late = random() * 0.1;
    speak(x, random, (u) => high * (1.1 - 0.34 * Math.max(0, u - late) ** 0.8), (u) => (u < late || u > 0.97 ? 0 : Math.min(1, (u - late) * 14) * Math.max(0, 1 - u) ** 1.3));
  }
  const y = mouth(x, OH);
  for (let i = 0; i < 400; i++) { y[i] *= i / 400; y[n - 1 - i] *= i / 400; }
  return peak(y, 0.9);
}

/** A cowbell: sheet iron, bent and riveted. Its two lowest notes don't fit each other, and that is how you know it. */
export function bell(random) {
  const n = Math.round(0.55 * RATE);
  const y = new Float32Array(n);
  const notes = [[562, 1, 0.16], [846, 0.85, 0.11], [1390, 0.4, 0.06], [1985, 0.3, 0.045], [2740, 0.22, 0.03], [3790, 0.12, 0.02]];
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    for (const [hz, much, lasts] of notes) y[i] += Math.sin(Math.PI * 2 * hz * t) * much * Math.exp(-t / lasts);
    if (i < 90) y[i] += (random() * 2 - 1) * 0.5 * (1 - i / 90); // the clapper
    if (i > n - 800) y[i] *= (n - i) / 800;
  }
  return peak(y, 0.9);
}

function peak(x, top) {
  let most = 0;
  for (let i = 0; i < x.length; i++) most = Math.max(most, Math.abs(x[i]));
  for (let i = 0; i < x.length; i++) x[i] *= top / (most || 1);
  return x;
}
