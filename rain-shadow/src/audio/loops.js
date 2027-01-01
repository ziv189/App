// The endless sounds, drawn once from noise when the sound starts: no samples, no downloads.
// The words the bible uses for each ground (p.47 and p.50) are what these are meant to be:
// a zip, rain on a tent, a washboard. Which one you hear, and how loud, is decided in ride.js.
//
// Every loop is drawn on a circle. Whatever runs off the end comes in again at the start, so
// there is no seam to hear.

export const RATE = 48000; // samples a second in everything drawn here

const TAU = Math.PI * 2;

/** Scale to an average level (rms), so that ride.js can think in loudness. */
export function level(x, rms) {
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
  const k = rms / Math.sqrt(sum / x.length || 1);
  for (let i = 0; i < x.length; i++) x[i] *= k;
  return x;
}

/** A two-pole filter run round the circle. The last stretch goes through first, to warm it up. */
export function filter(x, kind, hz, q = 0.7) {
  const n = x.length;
  const g = Math.tan((Math.PI * hz) / RATE);
  const k = 1 / q;
  const a1 = 1 / (1 + g * (g + k));
  const a2 = g * a1;
  const a3 = g * a2;
  let s1 = 0;
  let s2 = 0;
  for (let i = -Math.min(n, 6000); i < n; i++) {
    const v0 = x[i < 0 ? i + n : i];
    const v3 = v0 - s2;
    const v1 = a1 * s1 + a2 * v3;
    const v2 = s2 + a2 * s1 + a3 * v3;
    s1 = 2 * v1 - s1;
    s2 = 2 * v2 - s2;
    if (i >= 0) x[i] = kind === 'low' ? v2 : kind === 'band' ? k * v1 : v0 - k * v1 - v2;
  }
  return x;
}

export function white(seconds, random) {
  const x = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < x.length; i++) x[i] = random() * 2 - 1;
  return x;
}

/** Every hiss, scrape and burst starts here. */
export function hiss(random) {
  return [level(white(3.1, random), 0.25)];
}

/** Wind: noise that is stronger the lower it goes, different in each ear. */
export function wind(random) {
  const ear = () => {
    const x = white(4.7, random);
    let a = 0;
    let b = 0;
    let c = 0;
    for (let i = -20000; i < x.length; i++) {
      const w = x[i < 0 ? i + x.length : i];
      a = 0.99765 * a + w * 0.099;
      b = 0.963 * b + w * 0.2965;
      c = 0.57 * c + w * 1.0527;
      if (i >= 0) x[i] = a + b + c + w * 0.1848;
    }
    return level(filter(x, 'high', 40), 0.25);
  };
  return [ear(), ear()];
}

/**
 * Snow is a zip (p.47). A zip is a row of teeth, each one a tiny click, and the pitch you hear is
 * how many go by in a second. Played faster it climbs, exactly like the real thing. Evenly spaced
 * teeth whistle like an electric motor, so these come a little early or late and in patches.
 * At normal speed this one has TEETH a second.
 */
export const TEETH = 380;
export function zip(random) {
  const x = new Float32Array(3 * RATE);
  const n = x.length;
  const gaps = new Float32Array(3 * TEETH);
  let patch = 0;
  let all = 0;
  for (let i = 0; i < gaps.length; i++) {
    patch += (random() * 2 - 1 - patch) * 0.12;
    gaps[i] = Math.max(0.35, 1 + 0.23 * (random() + random() + random() - 1.5) + 0.18 * patch);
    all += gaps[i];
  }
  let at = 0;
  let size = 1;
  for (let i = 0; i < gaps.length; i++) {
    size += (0.45 + random() * 1.1 - size) * 0.3;
    const loud = size * (0.6 + random() * 0.8);
    const first = Math.round((at / all) * n);
    at += gaps[i];
    const w = (TAU * (1400 + random() * 1200)) / RATE;
    const turn = random() * TAU;
    let fade = 1;
    for (let j = 0; j < 120; j++) {
      const bump = j < 64 ? 0.5 - 0.5 * Math.cos((TAU * j) / 64) : 0;
      const click = (random() * 2 - 1) * 0.6 + Math.sin(w * j + turn) * 0.75;
      x[(first + j) % n] += loud * (bump * 0.3 + click * fade);
      fade *= 0.96;
    }
  }
  filter(x, 'high', 170);
  filter(x, 'low', 6500);
  return [level(x, 0.25)];
}

// What the taps and bursts further down are made of.
const TENT = { seconds: 4, rate: 140, pitch: 680, spread: 1.1, length: 0.0065, fat: 0.46, tap: 0.6 };
const GRAINS = { seconds: 2.6, rate: 1500, pitch: 1900, spread: 1.2, length: 0.0012, fat: 0.3, tap: 0 };
const JACKET = { seconds: 3.7, rate: 9, uneven: 0.7, rise: 0.007, fall: 0.03, low: 160, high: 1400, thud: 0.4 };
const SKIPS = { seconds: 2.3, rate: 24, uneven: 0.8, rise: 0.001, fall: 0.009, low: 300, high: 5000, thud: 0 };

/** Loose sand is rain on a tent (p.50): soft taps on cloth, mostly small, now and then a fat one. */
export const rain = (random) => drops(random, TENT);

/** The same rain so fine that it is a hiss: sand in the air, and nylon rubbing on nylon. */
export const grains = (random) => drops(random, GRAINS);

/** A jacket a size too big, in the wind (p.25). */
export const flap = (random) => bursts(random, JACKET);

/** A ski that has lost its edge and skips over the snow. One ski, so one ear. */
export const rattle = (random) => [bursts(random, SKIPS)[0]];

/**
 * Taps. `rate` is drops a second, `pitch` how high they tap and `spread` how many octaves they
 * differ, `length` how long each rings, `fat` how much bigger the big ones are, `tap` how much of
 * the first touch you hear.
 */
function drops(random, { seconds, rate, pitch, spread, length, fat, tap }) {
  const n = Math.round(seconds * RATE);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const count = Math.round(seconds * rate);
  for (let i = 0; i < count; i++) {
    const at = Math.floor(random() * n);
    const loud = Math.min(5, Math.pow(random() + 1e-4, -fat));
    const hz = pitch * Math.pow(2, (random() + random() - 1) * spread) * Math.pow(loud, -0.35);
    const fall = length * RATE * (0.6 + 0.8 * random()) * Math.pow(loud, 0.25);
    const side = random();
    const l = loud * Math.cos((side * Math.PI) / 2);
    const r = loud * Math.sin((side * Math.PI) / 2);
    const w = (TAU * hz) / RATE;
    const end = Math.min(n, Math.round(fall * 5));
    // A damped tap, stepped along without calling sin() for every sample.
    const k = Math.exp(-1 / fall);
    const c = 2 * k * Math.cos(w);
    let y1 = 0;
    let y2 = -Math.sin(w) / k;
    let touch = tap;
    for (let j = 0; j < end; j++) {
      const ring = c * y1 - k * k * y2;
      y2 = y1;
      y1 = ring;
      const y = touch > 0.01 ? ring + (random() * 2 - 1) * touch : ring;
      touch *= 0.975;
      const m = at + j < n ? at + j : at + j - n;
      left[m] += y * l;
      right[m] += y * r;
    }
  }
  const both = Math.SQRT1_2;
  level(left, 0.25 * both * 1.414);
  level(right, 0.25 * both * 1.414);
  return [left, right];
}

/** Uneven bursts of noise, `rate` a second. `thud` adds something low to each. */
function bursts(random, { seconds, rate, uneven, rise, fall, low, high, thud }) {
  const n = Math.round(seconds * RATE);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const count = Math.round(seconds * rate);
  for (let i = 0; i < count; i++) {
    const at = Math.round(((i + 0.5 + (random() - 0.5) * uneven) / count) * n);
    const loud = 0.45 + random() * 0.75;
    const up = rise * RATE * (0.7 + 0.6 * random());
    const down = fall * RATE * (0.6 + 0.8 * random());
    const side = 0.5 + (random() - 0.5) * 0.6;
    const l = loud * Math.cos((side * Math.PI) / 2);
    const r = loud * Math.sin((side * Math.PI) / 2);
    const w = (TAU * (95 + random() * 70)) / RATE;
    const end = Math.round(up + down * 5);
    const upBy = Math.exp(-1 / up);
    const downBy = Math.exp(-1 / down);
    let grow = 1;
    let fade = 1;
    for (let j = 0; j < end; j++) {
      const y = (1 - grow) * fade * (random() * 2 - 1 + (thud ? thud * Math.sin(w * j) : 0));
      const m = (at + j) % n;
      left[m] += y * l;
      right[m] += y * r;
      grow *= upBy;
      fade *= downBy;
    }
  }
  for (const x of [left, right]) {
    filter(x, 'low', high);
    filter(x, 'high', low);
    level(x, 0.25);
  }
  return [left, right];
}

/**
 * The hum of a dune that is sliding: 82 Hz, the low E string on a guitar (p.51). Three strings a
 * hair apart make it swell and fade. The octaves above are there for laptop speakers, which
 * cannot play 82 Hz at all. Two and a half seconds hold a whole number of every wave.
 */
export function hum() {
  const n = 2.5 * RATE;
  const x = new Float32Array(n);
  const loud = [1, 0.62, 0.42, 0.2, 0.1];
  for (let h = 1; h <= loud.length; h++) {
    for (let s = -1; s <= 1; s++) {
      const w = (TAU * (82.4 * h + s * 0.4 * h)) / RATE;
      const c = 2 * Math.cos(w);
      let y1 = Math.sin(h * 1.7 + s);
      let y2 = Math.sin(h * 1.7 + s - w);
      const size = loud[h - 1] * (s === 0 ? 1 : 0.55);
      for (let i = 0; i < n; i++) {
        x[i] += y1 * size;
        const y = c * y1 - y2;
        y2 = y1;
        y1 = y;
      }
    }
  }
  return [level(x, 0.25)];
}
