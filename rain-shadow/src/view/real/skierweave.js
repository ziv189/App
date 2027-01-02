// Two small pictures of cloth from very near, which repeat all over the clothes: the knitted mesh of the jersey with its
// holes, and the thread of denim. Worked out once, behind the opening photo.

import * as THREE from 'three/webgpu';

const N = 256;
const TURN = Math.PI * 2;

/** Lumps from 0 to 1 that repeat after `n` cells. */
function lumps(n, seed) {
  const a = new Float32Array(n * n);
  let s = seed;
  for (let i = 0; i < a.length; i++) {
    s = (s * 16807) % 2147483647;
    a[i] = s / 2147483647;
  }
  const soft = (t) => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = u * n;
    const y = v * n;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const at = (p, q) => a[(((q % n) + n) % n) * n + (((p % n) + n) % n)];
    const fx = soft(x - i);
    const fy = soft(y - j);
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  };
}

/** `high(u, v)`: how high each spot is, in pixels. `third` and `fourth`: two more numbers from 0 to 1. */
function weave(high, third, fourth) {
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = high(x / N, y / N);
  const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  const data = new Uint8Array(N * N * 4);
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
    data[i] = byte(128 - 64 * (at(x + 1, y) - at(x - 1, y)));
    data[i + 1] = byte(128 + 64 * (at(x, y + 1) - at(x, y - 1)));
    data[i + 2] = byte(255 * third(x / N, y / N));
    data[i + 3] = byte(255 * fourth(x / N, y / N));
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Made the first time somebody asks for it. */
const once = (make) => {
  let made = null;
  return () => (made ??= make());
};

const ramp = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Third: holes. Fourth: how light the yarn is. */
export const mesh = once(() => {
  const few = lumps(8, 11);
  const many = lumps(64, 12);
  const wide = 4;
  const deep = 7;
  /** 1 in the middle of a hole. Each row of holes sits half a step beside the one above. */
  const hole = (u, v) => {
    const row = Math.floor(v * deep * 2);
    const x = u * wide + (row % 2) * 0.5;
    const i = Math.floor(x);
    const off = Math.sin(i * 12.9 + row * 78.2) * 0.05;
    const dx = (x - i - 0.5 + off) * 1.9;
    const dy = (v * deep * 2 - row - 0.5 - off) * 0.92;
    return 1 - ramp(Math.hypot(dx * 1.6, dy), 0.20, 0.42);
  };
  const yarn = (u, v) => {
    const column = u * 28;
    const arm = Math.abs(column - Math.floor(column) - 0.5); // each stitch is a small V
    return 0.5 + 0.5 * Math.sin((v * 42 + arm * 1.1) * TURN) * (0.4 + 1.2 * arm);
  };
  return weave(
    (u, v) => -2.6 * hole(u, v) + 0.55 * yarn(u, v) + 0.8 * few(u, v),
    hole,
    (u, v) => 0.25 + 0.35 * yarn(u, v) + 0.4 * many(u, v),
  );
});

/** Third: light and dark threads. Fourth: wool. */
export const denim = once(() => {
  const slub = lumps(32, 21);
  const fine = lumps(128, 22);
  const wool = lumps(48, 23);
  const line = (u, v) => Math.sin((u * 22 + v * 22) * TURN);
  return weave(
    (u, v) => 0.5 * line(u, v) + 0.5 * fine(u, v) + 0.4 * slub(u, v),
    (u, v) => 0.5 + 0.22 * line(u, v) + 0.35 * (slub(u, v) - 0.5) + 0.4 * (fine(u, v) - 0.5),
    (u, v) => 0.6 * wool(u, v) + 0.4 * fine(u, v),
  );
});
