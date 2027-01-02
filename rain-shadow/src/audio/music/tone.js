// The smallest parts of the music: pitch, chance, filters and a clean saw. Plain numbers in, plain arrays out, so it runs in
// a worker and in Node and comes out the same every time.
//
// Everything is drawn on a circle: what rings past the end comes in again at the start, so a piece has no seam.

export const RATE = 32000; // samples a second while drawing
export const TAU = Math.PI * 2;

export const hz = (note) => 440 * 2 ** ((note - 69) / 12); // 60 is the C in the middle of a piano
export const gain = (db) => 10 ** (db / 20);
export const stereo = (n) => [new Float32Array(n), new Float32Array(n)];

/** Add one sample on the circle. */
export function put(out, i, l, r) {
  const n = out[0].length;
  if (i >= n || i < 0) i = ((i % n) + n) % n;
  out[0][i] += l;
  out[1][i] += r;
}

/** Up in `up` seconds, held for `long` samples, and gone after `off` seconds more or less. */
export const swell = (i, long, up, off) => Math.min(1, i / (up * RATE)) * (i < long ? 1 : Math.exp(-(i - long) / RATE / off));

/** One filter with memory. Set it once in a while, then run() for every sample and take low, band or high. */
export class Filter {
  constructor(f = 1000, q = 0.7) {
    this.s1 = this.s2 = this.low = this.band = this.high = 0;
    this.set(f, q);
  }

  set(f, q = 0.7) {
    const g = Math.tan((Math.PI * Math.min(f, RATE * 0.46)) / RATE);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }

  run(x) {
    const v3 = x - this.s2;
    const v1 = this.a1 * this.s1 + this.a2 * v3;
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1;
    this.s2 = 2 * v2 - this.s2;
    this.low = v2;
    this.band = this.k * v1;
    this.high = x - this.band - v2;
    return v2;
  }
}

/** A saw without the harsh edge of a naive one. `p` is where it is, 0 to 1, `d` how far it goes in a sample. */
export function saw(p, d) {
  let y = 2 * p - 1;
  if (p < d) {
    const t = p / d;
    y -= t + t - t * t - 1;
  } else if (p > 1 - d) {
    const t = (p - 1) / d;
    y -= t * t + t + t + 1;
  }
  return y;
}
