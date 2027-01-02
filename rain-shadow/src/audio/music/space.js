// What a whole part goes through once its notes are in it: filters, echo, a room, an old tape, and stepping back for the
// kick. All of it goes round the circle, so the end of a piece runs into its start.

import { Filter, gain, RATE, stereo, TAU } from './tone.js';

/** Filter both ears of a part. */
export function filtered(part, kind, f, q = 0.7) {
  for (const x of part) {
    const F = new Filter(f, q);
    const n = x.length;
    for (let i = -Math.min(n, 4000); i < n; i++) {
      F.run(x[i < 0 ? i + n : i]);
      if (i >= 0) x[i] = kind === 'low' ? F.low : kind === 'high' ? F.high : F.band;
    }
  }
  return part;
}

export function add(to, from, k = 1) {
  for (let c = 0; c < 2; c++) {
    const a = to[c];
    const b = from[c];
    for (let i = 0; i < a.length; i++) a[i] += b[i] * k;
  }
  return to;
}

/** Warm and a little dirty: `push` 1 is nothing, 3 is a lot. Loudness stays about the same. */
export function drive(part, push) {
  const k = 1 / Math.tanh(push);
  for (const x of part) for (let i = 0; i < x.length; i++) x[i] = Math.tanh(push * x[i]) * k;
  return part;
}

/** How loud a part is while it sounds: the louder quarter of its pieces of 50 ms, in dB. */
export function loudness(part) {
  const size = Math.round(0.05 * RATE);
  const list = [];
  for (let i = 0; i + size <= part[0].length; i += size) {
    let sum = 0;
    for (let j = i; j < i + size; j++) sum += part[0][j] * part[0][j] + part[1][j] * part[1][j];
    list.push(sum / size / 2);
  }
  list.sort((a, b) => b - a);
  const top = Math.max(1, Math.round(list.length * 0.25));
  let sum = 0;
  for (let i = 0; i < top; i++) sum += list[i];
  return 10 * Math.log10(sum / top + 1e-12);
}

/** Echo that goes from ear to ear and gets darker each time. */
export function echo(from, seconds, back = 0.4, low = 350, high = 4200) {
  const n = from[0].length;
  const size = Math.round(seconds * RATE);
  const line = [new Float32Array(size), new Float32Array(size)];
  const hp = [new Filter(low), new Filter(low)];
  const lp = [new Filter(high), new Filter(high)];
  const out = stereo(n);
  let w = 0;
  for (let i = -Math.min(n, size * 6); i < n; i++) {
    const j = i < 0 ? i + n : i;
    const a = line[0][w];
    const b = line[1][w];
    if (i >= 0) {
      out[0][i] = a;
      out[1][i] = b;
    }
    hp[0].run(b);
    hp[1].run(a);
    line[0][w] = (from[0][j] + from[1][j]) * 0.5 + lp[0].run(hp[0].high) * back;
    line[1][w] = lp[1].run(hp[1].high) * back;
    if (++w === size) w = 0;
  }
  return out;
}

const LINES = [1031, 1327, 1523, 1801, 2053, 2311, 2543, 2903]; // no two share a beat
const SMEAR = [[142, 0.7], [379, 0.62], [107, 0.55]];

/**
 * A room: eight echoes that feed each other. `seconds` until it is 60 dB down, `dark` where the top goes first. Short taps
 * in front smear every hit, and the lines drift a little, or a snare would ring in it like in a tin.
 */
export function room(from, seconds, dark = 5000, before = 0.018, low = 200) {
  const n = from[0].length;
  const size = (RATE / 48000) * (0.7 + 0.25 * Math.min(3, seconds));
  const long = LINES.map((v) => Math.round(v * size));
  const mask = 8191; // longer than the longest line
  const lines = LINES.map(() => new Float32Array(mask + 1));
  const back = long.map((v) => 10 ** ((-3 * v) / RATE / seconds));
  const damp = new Float64Array(8);
  const d = Math.exp((-TAU * dark) / RATE);
  const taps = [0, 1].map((c) => SMEAR.map(([v, g]) => ({ x: new Float32Array(Math.round(v * (c ? 1.07 : 1) * (RATE / 48000)) + 1), g, w: 0 })));
  const wait = Math.round(before * RATE);
  const hp = [new Filter(low), new Filter(low)];
  const out = stereo(n);
  const y = new Float64Array(8);
  const sway = (TAU * Math.max(1, Math.round((n / RATE) * 0.6))) / n; // whole waves in a circle
  let far = 0;
  let w = 0;
  const smear = (list, x) => {
    for (const t of list) {
      const old = t.x[t.w];
      const v = x - old * t.g;
      t.x[t.w] = v;
      x = old + v * t.g;
      if (++t.w === t.x.length) t.w = 0;
    }
    return x;
  };
  for (let i = -Math.min(n, Math.round(seconds * 1.2 * RATE)); i < n; i++) {
    let j = i - wait;
    if (j < 0) j += n;
    if (j < 0) j += n;
    hp[0].run(from[0][j]);
    hp[1].run(from[1][j]);
    const inL = smear(taps[0], hp[0].high);
    const inR = smear(taps[1], hp[1].high);
    if ((i & 15) === 0) far = 5 + 4.5 * Math.sin(sway * i);
    let sum = 0;
    for (let k = 0; k < 8; k++) {
      let v;
      if (k < 6) v = lines[k][(w - long[k]) & mask];
      else {
        const p = long[k] - (k === 6 ? far : 10 - far);
        const a = Math.floor(p);
        const t = p - a;
        v = lines[k][(w - a) & mask] * (1 - t) + lines[k][(w - a - 1) & mask] * t;
      }
      damp[k] = v * (1 - d) + damp[k] * d;
      y[k] = damp[k] * back[k];
      sum += y[k];
    }
    sum *= 0.25;
    for (let k = 0; k < 8; k++) lines[k][w] = (k & 1 ? inR : inL) + y[k] - sum;
    w = (w + 1) & mask;
    if (i >= 0) {
      out[0][i] = (y[0] - y[2] + y[4] - y[6]) * 0.5;
      out[1][i] = (y[1] - y[3] + y[5] - y[7]) * 0.5;
    }
  }
  return out;
}

/** A tape that doesn't run quite evenly. Both waves fit the circle, so there is no seam. */
export function tape(part, wow = 0.0009, flutter = 0.00014) {
  const n = part[0].length;
  const slow = (TAU * Math.max(1, Math.round((n / RATE) * 0.55))) / n;
  const fast = (TAU * Math.round((n / RATE) * 6.3)) / n;
  const out = stereo(n);
  for (let c = 0; c < 2; c++) {
    const x = part[c];
    for (let i = 0; i < n; i++) {
      const p = i - (wow * (1 + Math.sin(slow * i)) + flutter * (1 + Math.sin(fast * i))) * RATE;
      const j = Math.floor(p);
      const t = p - j;
      out[c][i] = x[j < 0 ? j + n : j] * (1 - t) + x[j + 1 < 0 ? j + 1 + n : j + 1] * t;
    }
  }
  return out;
}

/** Everything steps back for the kick and comes up again. `hits` are samples, `depth` 0 to 1, `up` seconds. */
export function pump(part, hits, depth, up) {
  const n = part[0].length;
  const g = new Float32Array(n).fill(1);
  const down = Math.round(0.006 * RATE);
  const long = Math.round(up * 3 * RATE);
  const curve = new Float32Array(down + long);
  for (let i = -down; i < long; i++) curve[i + down] = i < 0 ? 1 - (depth * (i + down)) / down : 1 - depth * Math.exp(-((i / RATE / up) ** 1.6));
  for (const h of hits) {
    for (let i = 0; i < curve.length; i++) {
      const j = (h - down + i + n) % n;
      if (curve[i] < g[j]) g[j] = curve[i];
    }
  }
  for (const x of part) for (let i = 0; i < n; i++) x[i] *= g[i];
  return part;
}

/** Below `f` both ears hear the same. A wide low end eats the power of a small speaker and wobbles on headphones. */
export function grounded(part, f = 200) {
  const [l, r] = part;
  const n = l.length;
  const a = new Filter(f, 0.54);
  const b = new Filter(f, 1.3);
  for (let i = -Math.min(n, 4000); i < n; i++) {
    const j = i < 0 ? i + n : i;
    const side = (l[j] - r[j]) * 0.5;
    a.run(side);
    b.run(a.high);
    if (i < 0) continue;
    const mid = (l[j] + r[j]) * 0.5;
    l[j] = mid + b.high;
    r[j] = mid - b.high;
  }
  return part;
}

/** Lift everything above `f`. A browser that plays 32,000 samples at 48,000 draws straight lines between them and loses it. */
export function lifted(part, f = 5000, db = 4) {
  const k = gain(db) - 1;
  for (const x of part) {
    const F = new Filter(f, 0.6);
    const n = x.length;
    for (let i = -Math.min(n, 2000); i < n; i++) {
      F.run(x[i < 0 ? i + n : i]);
      if (i >= 0) x[i] += F.high * k;
    }
  }
  return part;
}

/** Catch the few peaks that stick out: nothing gets past `top`, and it lets go again in `up` seconds. */
export function held(part, top, up = 0.06) {
  const [l, r] = part;
  const n = l.length;
  const ahead = Math.round(0.002 * RATE);
  const ease = 1 - Math.exp(-1 / (ahead * 0.4));
  const back = 1 - Math.exp(-1 / (up * RATE));
  let want = 1;
  let g = 1;
  const dl = new Float32Array(ahead);
  const dr = new Float32Array(ahead);
  let w = 0;
  const first = -Math.min(n, 8000);
  for (let i = first; i < n + ahead; i++) {
    const j = ((i % n) + n) % n;
    // The first samples have been changed already when the circle closes, but they were kept below the top, so that is fine.
    const a = Math.max(Math.abs(l[j]), Math.abs(r[j]));
    const need = a > top ? top / a : 1;
    want = need < want ? need : want + (1 - want) * back;
    g += (want - g) * (want < g ? ease : 1);
    const ol = dl[w];
    const or = dr[w];
    dl[w] = l[j];
    dr[w] = r[j];
    w = (w + 1) % ahead;
    const k = i - ahead;
    if (k >= 0 && k < n) {
      l[k] = ol * g;
      r[k] = or * g;
    }
  }
  return part;
}
