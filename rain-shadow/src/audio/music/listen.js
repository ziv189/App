// Listens to a song of the player's own, once, in a worker: how fast it goes, where its beats are, where it is loud and
// where the bass comes in. No neural anything: four bands, how suddenly each gets louder, and a wave that fits.
//
//   listen(samples, rate) -> { bpm, first, sure, bars: loudness and bass per bar, drop, loud: [[from, to]], level }
//
// `samples` is one channel, any rate from 11025 up. `sure` is 0 to 1: below 0.25 there is no beat worth following, and
// the game then moves the sound by what the skier does and not by the music.

const HOP = 0.01; // seconds

/** Energy in four bands every 10 ms. */
function bands(x, rate) {
  const hop = Math.round(HOP * rate);
  const n = Math.floor(x.length / hop);
  const edges = [[0, 110], [110, 400], [400, 2500], [5000, rate / 2]];
  const out = edges.map(() => new Float32Array(n));
  // Two one-pole filters after another for each edge: rough, and quick enough for six minutes in a second or two.
  const k = edges.map(([a, b]) => [a ? 1 - Math.exp((-2 * Math.PI * a) / rate) : 0, b >= rate / 2 ? 1 : 1 - Math.exp((-2 * Math.PI * b) / rate)]);
  const s = edges.map(() => new Float64Array(4));
  const all = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const sum = [0, 0, 0, 0];
    let whole = 0;
    for (let j = i * hop; j < (i + 1) * hop; j++) {
      const v = x[j];
      whole += v * v;
      for (let b = 0; b < 4; b++) {
        const m = s[b];
        m[0] += (v - m[0]) * k[b][1];
        m[1] += (m[0] - m[1]) * k[b][1];
        m[2] += (m[1] - m[2]) * k[b][0];
        m[3] += (m[1] - m[2] - m[3]) * k[b][0];
        const y = m[1] - m[2] - m[3];
        sum[b] += y * y;
      }
    }
    for (let b = 0; b < 4; b++) out[b][i] = sum[b] / hop;
    all[i] = whole / hop;
  }
  return { out, all, n };
}

/** How suddenly a band gets louder, with the slow part taken away. */
function jumps(e) {
  const n = e.length;
  const sorted = Float32Array.from(e).sort();
  const floor = sorted[Math.floor(n * 0.95)] * 1e-3 + 1e-10;
  const o = new Float32Array(n);
  for (let i = 2; i < n; i++) o[i] = Math.max(0, Math.log((e[i] + floor) / (e[i - 2] + floor)));
  const w = 40;
  let sum = 0;
  const out = new Float32Array(n);
  for (let i = -w; i < n; i++) {
    if (i + w < n) sum += o[i + w];
    if (i - w - 1 >= 0) sum -= o[i - w - 1];
    if (i >= 0) out[i] = Math.max(0, o[i] - (sum / (2 * w + 1)) * 1.1);
  }
  let p = 0;
  for (const v of out) p += v * v;
  const k = 1 / Math.sqrt(p / n + 1e-9);
  for (let i = 0; i < n; i++) out[i] = Math.min(4, out[i] * k);
  return out;
}

/** How well a steady pulse of this speed fits, and where its beat falls. */
function fit(o, hertz, from, to) {
  const w = 2 * Math.PI * hertz * HOP;
  const c = Math.cos(w);
  const s = Math.sin(w);
  let x = Math.cos(w * from);
  let y = Math.sin(w * from);
  let re = 0;
  let im = 0;
  for (let i = from; i < to; i++) {
    re += o[i] * x;
    im += o[i] * y;
    const t = x * c - y * s;
    y = x * s + y * c;
    x = t;
  }
  return [Math.hypot(re, im), Math.atan2(im, re)];
}

export function listen(samples, rate) {
  const { out, all, n } = bands(samples, rate);
  const parts = out.map(jumps);
  const o = new Float32Array(n);
  const weight = [1.3, 0.7, 1, 0.9];
  for (let b = 0; b < 4; b++) for (let i = 0; i < n; i++) o[i] += parts[b][i] * weight[b];
  let mean = 0;
  for (const v of o) mean += v / n;
  for (let i = 0; i < n; i++) o[i] -= mean;
  let size = 0;
  for (const v of o) size += v * v;

  // Speed: in pieces of 12 s, so that a break or an intro can't spoil it. A beat also has its half and its quarter.
  const piece = Math.min(n, 1200);
  const votes = [];
  for (let bpm = 62; bpm < 190; bpm += 0.25) votes.push({ bpm, v: 0 });
  let pieces = 0;
  for (let a = 0; a + piece <= n; a += Math.max(1, Math.min(piece, n - a - piece) || piece)) {
    pieces++;
    let p = 0;
    for (let i = a; i < a + piece; i++) p += o[i] * o[i];
    const k = 1 / Math.sqrt(p * piece + 1e-9);
    for (const t of votes) {
      const h = t.bpm / 60;
      t.v += (fit(o, h, a, a + piece)[0] + fit(o, h * 2, a, a + piece)[0] * 0.8 + fit(o, h * 4, a, a + piece)[0] * 0.5) * k;
    }
    if (a + piece >= n) break;
  }
  const near = (bpm) => Math.exp(-0.5 * (Math.log2(bpm / 112) / 0.75) ** 2); // people tap between 80 and 150
  for (const t of votes) t.v = (t.v / pieces) * near(t.bpm);
  votes.sort((a, b) => b.v - a.v);
  // Three against four fools this: a wave half as fast again fits as well. But music repeats after four beats, so the
  // best few have to show that they do.
  const again = (seconds) => {
    let v = 0;
    for (let lag = Math.round(seconds / HOP) - 2; lag <= seconds / HOP + 2; lag++) {
      let sum = 0;
      for (let i = 0; i + lag < n; i++) sum += o[i] * o[i + lag];
      v = Math.max(v, sum / (size * (1 - lag / n)));
    }
    return v;
  };
  const few = [];
  for (const t of votes) {
    if (few.length === 8) break;
    if (few.every((f) => Math.abs(f.bpm / t.bpm - 1) > 0.03)) few.push(t);
  }
  for (const t of few) if (n * HOP > 480 / t.bpm) t.v *= 0.25 + again(240 / t.bpm);
  few.sort((x, y) => y.v - x.v);
  const best = few[0];

  // Fine: over the whole song, a hundredth of a beat a minute at a time.
  let top = [-1, 0, 0];
  for (let bpm = best.bpm - 0.6; bpm <= best.bpm + 0.6; bpm += Math.max(0.01, 6 / (n * HOP))) {
    const [a, pa] = fit(o, bpm / 60, 0, n);
    const [b] = fit(o, bpm / 30, 0, n);
    const [c] = fit(o, bpm / 15, 0, n);
    const v = a + 0.8 * b + 0.5 * c;
    if (v > top[0]) top = [v, bpm, pa];
  }
  const bpm = top[1];
  const beat = 60 / bpm;
  const sure = Math.max(0, Math.min(1, (top[0] / Math.sqrt(size * n + 1e-9) - 0.13) / 0.3)) || 0; // silence has no beat

  // Where the beat falls: try every place in one beat, and count what is hit, most of all low down.
  const steps = Math.round(beat / HOP);
  const at = (list, t) => {
    const i = Math.round(t / HOP);
    return i < 1 || i + 1 >= n ? 0 : Math.max(list[i - 1], list[i], list[i + 1]);
  };
  let first = 0;
  let most = -1;
  for (let i = 0; i < steps; i++) {
    let v = 0;
    for (let t = i * HOP; t < n * HOP; t += beat) v += at(parts[0], t) * 1.4 + at(parts[2], t) + at(parts[3], t) * 0.5;
    if (v > most) [most, first] = [v, i * HOP];
  }
  // And which of four is the one: the lowest and the biggest change.
  let one = 0;
  most = -1;
  for (let q = 0; q < 4; q++) {
    let v = 0;
    for (let t = first + q * beat; t < n * HOP; t += beat * 4) v += at(parts[0], t) * 1.5 + at(parts[1], t);
    if (v > most) [most, one] = [v, q];
  }
  first += one * beat;
  while (first >= beat * 4) first -= beat * 4;

  // Loudness and bass for every bar (every two seconds if there is no beat).
  const bar = sure > 0.25 ? beat * 4 : 2;
  const start = sure > 0.25 ? first : 0;
  const bars = [];
  const db = (e) => 10 * Math.log10(e + 1e-9);
  const mean2 = (list, a, b) => {
    let sum = 0;
    const i0 = Math.max(0, Math.round(a / HOP));
    const i1 = Math.min(n, Math.round(b / HOP));
    for (let i = i0; i < i1; i++) sum += list[i];
    return sum / Math.max(1, i1 - i0);
  };
  for (let t = start > 0.4 ? start - bar : start; t + bar * 0.5 < n * HOP; t += bar) bars.push({ at: Math.max(0, t), all: db(mean2(all, t, t + bar)), low: db(mean2(out[0], t, t + bar)) });
  const sorted = bars.map((b) => b.all).sort((a, b) => a - b);
  const loudest = sorted[Math.floor(sorted.length * 0.9)] ?? -30;

  // The drop: the place where the bass has just come in. It is looked for in steps of a beat, half a second against two.
  let drop = null;
  let rise = 9; // dB, or it isn't one
  const pace = sure > 0.25 ? beat : 0.25;
  for (let t = sure > 0.25 ? first % beat : 0; t + 1.5 < n * HOP; t += pace) {
    if (t < 0.4) continue;
    const low = db(mean2(out[0], t, t + 1.5));
    const r = Math.min(low, db(mean2(out[0], t, t + 0.3))) - db(mean2(out[0], Math.max(0, t - 0.6), t - 0.04));
    if (low > loudest - 9 && r > rise) [rise, drop] = [r, Math.round(t * 1000) / 1000];
  }
  // The loud parts: bars within 4 dB of the loudest, at least four together.
  const loud = [];
  bars.forEach((b, i) => {
    const full = b.all > loudest - 4 && b.low > loudest - 14;
    const last = loud[loud.length - 1];
    if (!full) return;
    if (last && last.i === i - 1) {
      last.i = i;
      last.to = b.at + bar;
    } else loud.push({ from: b.at, to: b.at + bar, i });
  });
  return { bpm: Math.round(bpm * 100) / 100, first: Math.round(first * 1000) / 1000, sure: Math.round(sure * 100) / 100, drop, rise: drop === null ? 0 : Math.round(rise), loud: loud.map((l) => [l.from, l.to]), level: loudest, bars };
}
