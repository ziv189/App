// Smooth unevenness that is the same every time: hills without a pattern, -1 to 1, one hill about two units wide.

const SIZE = 256;
const turn = new Uint8Array(SIZE * 2);
const gx = new Float32Array(SIZE);
const gz = new Float32Array(SIZE);
{
  let s = 1951;
  const random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const list = Array.from({ length: SIZE }, (_, i) => i);
  for (let i = SIZE - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  for (let i = 0; i < SIZE; i++) {
    turn[i] = turn[i + SIZE] = list[i];
    const a = random() * Math.PI * 2;
    gx[i] = Math.cos(a) * 1.5;
    gz[i] = Math.sin(a) * 1.5;
  }
}

export function noise(x, z, kind = 0) {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const a = x - i;
  const b = z - j;
  const u = a * a * a * (a * (a * 6 - 15) + 10);
  const v = b * b * b * (b * (b * 6 - 15) + 10);
  const I = (i + kind * 57) & 255;
  const J = (j + kind * 113) & 255;
  const p = turn[I] + J;
  const q = turn[(I + 1) & 255] + J;
  const n00 = turn[p & 255];
  const n10 = turn[q & 255];
  const n01 = turn[(p + 1) & 255];
  const n11 = turn[(q + 1) & 255];
  const x0 = (gx[n00] * a + gz[n00] * b) * (1 - u) + (gx[n10] * (a - 1) + gz[n10] * b) * u;
  const x1 = (gx[n01] * a + gz[n01] * (b - 1)) * (1 - u) + (gx[n11] * (a - 1) + gz[n11] * (b - 1)) * u;
  return x0 * (1 - v) + x1 * v;
}
