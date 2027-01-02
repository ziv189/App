// Which notes fit a song, so that the small sounds of the points can be in tune with it. It adds up how much there is of each
// of the twelve notes, holds that against all major and minor keys, and answers the three notes of the best one, or null if
// nothing stands out.

const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const SIZE = 4096;
const LOOKS = 90; // so many places in the song, evenly apart

/** How much of one pitch there is in a piece of sound (Goertzel). */
function much(x, at, hz, rate) {
  const w = 2 * Math.cos((2 * Math.PI * hz) / rate);
  let a = 0;
  let b = 0;
  for (let i = 0; i < SIZE; i++) {
    const c = x[at + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE)) + w * a - b;
    b = a;
    a = c;
  }
  return Math.sqrt(Math.max(0, a * a + b * b - w * a * b));
}

export function keyOf(x, rate) {
  const sum = new Float64Array(12);
  const room = x.length - SIZE;
  if (room <= 0) return null;
  for (let k = 0; k < LOOKS; k++) {
    const at = Math.floor((room * (k + 0.5)) / LOOKS);
    const now = new Float64Array(12);
    let all = 1e-9;
    for (let note = 48; note < 84; note++) {
      const v = much(x, at, 440 * 2 ** ((note - 69) / 12), rate);
      now[note % 12] += v;
      all += v;
    }
    for (let i = 0; i < 12; i++) sum[i] += now[i] / all;
  }
  const like = (shape, by) => {
    const a = sum.reduce((p, v) => p + v, 0) / 12;
    const b = shape.reduce((p, v) => p + v, 0) / 12;
    let ab = 0;
    let aa = 0;
    let bb = 0;
    for (let i = 0; i < 12; i++) {
      const p = sum[(i + by) % 12] - a;
      const q = shape[i] - b;
      ab += p * q;
      aa += p * p;
      bb += q * q;
    }
    return ab / Math.sqrt(aa * bb + 1e-12);
  };
  let best = { v: -1 };
  for (let by = 0; by < 12; by++) for (const third of [4, 3]) {
    const v = like(third === 4 ? MAJOR : MINOR, by);
    if (v > best.v) best = { v, by, third };
  }
  if (!(best.v >= 0.55)) return null;
  return [best.by, (best.by + best.third) % 12, (best.by + 7) % 12];
}
