// Is what you see what you ski on? Compares the drawn ground with the real one from straight above, without a browser.
//
//   node tools/gaps.mjs <map x> <map z> <meters wide> [meters per pixel] [out.png]
//
// It builds everything there the way the game does (view/rings.js, view/nets.js) with the skier in the middle, and prints
// the worst places. In the picture green is less than 1 cm, yellow up to 2, orange up to 5, red up to 20, black beyond.
// Steep walls are left gray: there a hair to the side is a lot of height.

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import * as W from '../src/sim/world.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import { makeCover } from '../src/view/cover.js';
import { makeNets } from '../src/view/nets.js';
import { NEAR } from '../src/view/soft.js';
import { CELLS, FADE, HOLE, makeRings, RINGS, slot, stepOf } from '../src/view/rings.js';

/** What is drawn in this square, as heights on a fine grid: the highest thing at every point, like an eye in the sky. */
export function drawn({ x0, z0, wide, size, x = x0 + wide / 2, z = z0 + wide / 2, rings: withRings = true }) {
  const n = Math.round(wide / size);
  const seen = new Float32Array(n * n).fill(-Infinity);
  const steep = new Uint8Array(n * n);
  const who = new Int16Array(n * n).fill(-1);
  const put = (ax, ay, az, bx, by, bz, cx, cy, cz, name) => {
    const turn = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (turn >= 0) return; // it looks down: nobody sees it
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / size - 0.5));
    const i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx, cx) - x0) / size - 0.5));
    const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / size - 0.5));
    const j1 = Math.min(n - 1, Math.floor((Math.max(az, bz, cz) - z0) / size - 0.5));
    for (let j = j0; j <= j1; j++) {
      const pz = z0 + (j + 0.5) * size;
      for (let i = i0; i <= i1; i++) {
        const px = x0 + (i + 0.5) * size;
        const u = ((px - ax) * (cz - az) - (pz - az) * (cx - ax)) / turn;
        const v = ((bx - ax) * (pz - az) - (bz - az) * (px - ax)) / turn;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const y = ay + (by - ay) * u + (cy - ay) * v;
        if (y <= seen[j * n + i]) continue;
        seen[j * n + i] = y;
        who[j * n + i] = name;
      }
    }
  };
  const covers = [makeCover(), makeCover()];
  const nets = makeNets(covers, (p) => p.x1 > x0 && p.x0 < x0 + wide && p.z1 > z0 && p.z0 < z0 + wide);
  nets.work(Infinity);
  for (const heap of nets.heaps.values()) {
    const { place: p, tone, index } = heap.lists();
    for (let k = 0; withRings && k < p.length; k += 3) {
      if (tone[(k / 3) * 4 + 3] < 128) continue; // what is soft sinks out of sight around you (look.js)
      const off = Math.max(Math.abs(p[k] + heap.x0 - x), Math.abs(p[k + 2] + heap.z0 - z));
      const u = Math.min(1, Math.max(0, (NEAR + 4 - off) / 4));
      p[k + 1] -= 0.5 * u * u * (3 - 2 * u);
    }
    for (let k = 0; k < index.length; k += 3) {
      const [a, b, c] = [index[k] * 3, index[k + 1] * 3, index[k + 2] * 3];
      put(p[a] + heap.x0, p[a + 1], p[a + 2] + heap.z0, p[b] + heap.x0, p[b + 1], p[b + 2] + heap.z0, p[c] + heap.x0, p[c + 1], p[c + 2] + heap.z0, 1);
    }
  }
  const rings = makeRings(covers);
  if (withRings) {
    rings.go(x, z);
    const spot = (ring, i, j) => {
      const step = stepOf(ring);
      const own = rings.real[slot(ring, i, j) * 4];
      const off = Math.max(Math.abs(i * step - x), Math.abs(j * step - z)) / step;
      const k = Math.min(1, Math.max(0, (off - FADE[0]) / (FADE[1] - FADE[0])));
      if (ring === RINGS - 1 || k === 0) return own;
      const next = (rings.real[slot(ring + 1, i >> 1, j >> 1) * 4] + rings.real[slot(ring + 1, (i + 1) >> 1, (j + 1) >> 1) * 4]) / 2;
      return own + (next - own) * k;
    };
    for (let ring = 0; ring < RINGS; ring++) {
      const step = stepOf(ring);
      const [oi, oj] = [rings.at[ring * 2], rings.at[ring * 2 + 1]];
      if ((oi + CELLS) * step < x0 || oi * step > x0 + wide || (oj + CELLS) * step < z0 || oj * step > z0 + wide) continue;
      for (let b = 0; b < CELLS; b++) {
        for (let a = 0; a < CELLS; a++) {
          if (ring > 0 && a >= HOLE[0] && a < HOLE[1] && b >= HOLE[0] && b < HOLE[1]) continue;
          const [i, j] = [oi + a, oj + b];
          const [p, q, r, s] = [spot(ring, i, j), spot(ring, i + 1, j), spot(ring, i, j + 1), spot(ring, i + 1, j + 1)];
          put(i * step, p, j * step, i * step, r, (j + 1) * step, (i + 1) * step, s, (j + 1) * step, 0);
          put(i * step, p, j * step, (i + 1) * step, s, (j + 1) * step, (i + 1) * step, q, j * step, 0);
        }
      }
    }
  }
  // What is there really, and how steep.
  const real = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) real[j * n + i] = W.height(x0 + (i + 0.5) * size, z0 + (j + 0.5) * size);
  for (let j = 1; j < n - 1; j++) {
    for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      const most = Math.max(Math.abs(real[k + 1] - real[k]), Math.abs(real[k] - real[k - 1]), Math.abs(real[k + n] - real[k]), Math.abs(real[k] - real[k - n]));
      steep[k] = most > size * 1.9 ? 1 : 0;
    }
  }
  return { n, seen, real, steep, who, nets, rings };
}

export function picture(w, h, px, out) {
  const table = Int32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (b) => { let c = -1; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let j = 0; j < h; j++) Buffer.from(px.buffer, j * w * 3, w * 3).copy(raw, j * (w * 3 + 1) + 1);
  writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

if (process.argv[1]?.endsWith('gaps.mjs')) {
  const [X, Z, wide = 40, size = wide / 800, out = null] = process.argv.slice(2).map((a, i) => (i < 4 ? Number(a) : a));
  const x0 = gx(X) - wide / 2;
  const z0 = gz(Z) - wide / 2;
  const { n, seen, real, steep } = drawn({ x0, z0, wide, size });
  const px = new Uint8Array(n * n * 3);
  const steps = [0.01, 0.02, 0.05, 0.2, Infinity];
  const colors = [[90, 170, 110], [235, 215, 90], [240, 150, 50], [215, 50, 40], [10, 10, 10]];
  const count = [0, 0, 0, 0, 0];
  let all = 0;
  const worst = [];
  for (let k = 0; k < n * n; k++) {
    if (steep[k]) {
      px.set([150, 150, 150], k * 3);
      continue;
    }
    const gap = Math.abs(seen[k] - real[k]);
    const c = steps.findIndex((s) => gap < s);
    count[c < 0 ? 4 : c]++;
    all++;
    const light = 0.75 + 0.25 * Math.max(-1, Math.min(1, ((real[k + 1] ?? real[k]) - real[k]) / size));
    px.set(colors[c < 0 ? 4 : c].map((v) => v * light), k * 3);
    if (gap > 0.02) worst.push([gap, k, seen[k] - real[k]]);
  }
  const share = (c) => `${((100 * count[c]) / all).toFixed(2)}%`;
  console.log(`under 1 cm ${share(0)}, up to 2 cm ${share(1)}, up to 5 cm ${share(2)}, up to 20 cm ${share(3)}, more ${share(4)}`);
  worst.sort((a, b) => b[0] - a[0]);
  const told = [];
  for (const [, k, gap] of worst) {
    const at = [mapX(x0 + ((k % n) + 0.5) * size), mapZ(z0 + (Math.floor(k / n) + 0.5) * size)];
    if (told.some((t) => Math.hypot(t[0] - at[0], t[1] - at[1]) < wide / 20)) continue;
    told.push(at);
    console.log(`  ${(gap * 100).toFixed(1)} cm ${gap > 0 ? 'over' : 'under'} the real ground at ${at.map((v) => v.toFixed(1)).join(', ')}`);
    if (told.length === 8) break;
  }
  if (out) {
    picture(n, n, px, out);
    console.log('wrote', out);
  }
}
