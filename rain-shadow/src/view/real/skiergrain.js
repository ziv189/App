// Four small patterns from very near, which repeat on the things the skier wears: the ribs of the balaclava, the strap of the
// goggles, the leather of the gloves, and the satin of a ski. They lie in one stack. Worked out once, behind the opening photo.

import * as THREE from 'three/webgpu';

const N = 256;
const TURN = Math.PI * 2;
export const DEEP = 1 / 32; // how high the highest spots are, as a share of the width of a pattern

/** Lumps from 0 to 1 that repeat after `n` cells. */
function lumps(n, seed) {
  const a = new Float32Array(n * n);
  let s = seed;
  for (let i = 0; i < a.length; i++) {
    s = (s * 16807) % 2147483647;
    a[i] = s / 2147483647;
  }
  const soft = (t) => t * t * (3 - 2 * t);
  const at = (p, q) => a[(((q % n) + n) % n) * n + (((p % n) + n) % n)];
  return (u, v) => {
    const x = u * n, y = v * n;
    const i = Math.floor(x), j = Math.floor(y);
    const fx = soft(x - i), fy = soft(y - j);
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  };
}

/** Four ribs beside each other. Each is a row of stitches, a small slanting V of yarn that loops round the one below. */
function knit() {
  const few = lumps(8, 7), many = lumps(72, 8);
  return (u, v) => {
    const x = u * 4 + (few(u, v * 0.5) - 0.5) * 0.16 + (many(u, v) - 0.5) * 0.05;
    const at = x - Math.floor(x); // across one rib
    const k = Math.abs(at - 0.5) * 2;
    const rib = Math.max(0, 1 - k ** 2.6);
    const yarn = 0.5 + 0.5 * Math.cos((v * 10 + Math.abs(at - 0.5) * 1.1 + Math.floor(x) * 0.37) * TURN);
    return [2.2 * rib * (0.80 + 0.13 * yarn) + 0.10 * many(u, v) * rib, 0.50 + 0.50 * Math.min(1, rib * 1.3) * (0.93 + 0.07 * yarn)];
  };
}
/** Woven in steps that climb to the right. */
function woven() {
  const few = lumps(16, 17);
  return (u, v) => {
    const row = Math.floor(v * 16);
    const x = u * 8 + row * 0.25;
    const at = x - Math.floor(x), y = v * 16 - row;
    const thread = Math.sqrt(Math.max(0, 1 - ((at - 0.5) / 0.52) ** 2)) * Math.sqrt(Math.max(0, 1 - ((y - 0.5) / 0.62) ** 2));
    return [1.1 * thread + 0.4 * few(u, v), 0.55 + 0.45 * thread + 0.3 * few(u, v)];
  };
}
/** Cells with soft edges, each a little different. */
function leather() {
  const cells = [];
  let s = 31;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const n = 18;
  for (let i = 0; i < n * n; i++) cells.push([next(), next()]);
  const few = lumps(6, 37);
  return (u, v) => {
    const x = u * n, y = v * n;
    let a = 9, b = 9;
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
      const c = cells[(((j + n) % n) * n) + ((i + n) % n)];
      const d = Math.hypot(i + c[0] - x, j + c[1] - y);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    const edge = Math.min(1, (b - a) * 3);
    return [0.34 * edge + 0.3 * few(u, v), 0.84 + 0.16 * edge];
  };
}
/** Fine grain, longer along the ski. */
function satin() {
  const a = lumps(40, 41), b = lumps(18, 42);
  return (u, v) => {
    const k = 0.55 * a(u, v) + 0.45 * b(u, v);
    return [0.5 * k, 0.74 + 0.52 * k];
  };
}

let made = null;
/** Red and green: how it is tilted. Blue: how light it is. The last one: lumps, the same in all four, where snow catches. */
export function grains() {
  if (made) return made;
  const all = [knit(), woven(), leather(), satin()];
  const big = lumps(48, 23), little = lumps(128, 22);
  const data = new Uint8Array(N * N * 4 * all.length);
  const h = new Float32Array(N * N);
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
  all.forEach((f, layer) => {
    const from = layer * N * N * 4;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [high, light] = f(x / N, y / N);
      h[y * N + x] = high;
      data[from + (y * N + x) * 4 + 2] = byte(255 * light);
      data[from + (y * N + x) * 4 + 3] = byte(255 * (0.6 * big(x / N, y / N) + 0.4 * little(x / N, y / N)));
    }
    const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
    for (let y = 0, i = from; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
      const k = (N / 2) * DEEP;
      const tx = -k * (at(x + 1, y) - at(x - 1, y)), ty = k * (at(x, y + 1) - at(x, y - 1));
      const l = Math.hypot(tx, ty, 1);
      data[i] = byte(127.5 + (127.5 * tx) / l);
      data[i + 1] = byte(127.5 + (127.5 * ty) / l);
    }
  });
  const t = new THREE.DataArrayTexture(data, N, N, all.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  made = t;
  return t;
}
