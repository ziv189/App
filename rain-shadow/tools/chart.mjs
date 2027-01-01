// A gray picture of a piece of the map from straight above, lit from the north-west, without a browser. Good for
// checking what a region looks like in a second.
//
//   node tools/chart.mjs <map x> <map z> <meters wide> [meters high] [meters per pixel] [out.png] [--contours 5]
//
// The point is the middle of the picture. Rails are blue, posts and trees green, starts red with a line the way you face,
// signs and boxes yellow. tools/try.mjs draws runs into it.

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import * as W from '../src/sim/world.js';
import { gx, gz } from '../src/sim/land/map.js';
import * as T from '../src/sim/land/things.js';

/** `runs` are lists of [x, z, 0 on the ground | 1 in the air | 2 fallen | 3 on a rail] in the game's own coordinates. */
export function chart({ X, Z, wide, high = wide, size = Math.max(wide, high) / 1000, out = 'chart.png', every = 0, runs = [] }) {
  const w = Math.round(wide / size);
  const h = Math.round(high / size);
  const x0 = gx(X - wide / 2);
  const z0 = gz(Z - high / 2);
  const px = new Uint8Array(w * h * 3);
  const y = new Float32Array((w + 2) * (h + 2));
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) y[(j + 1) * (w + 2) + i + 1] = W.height(x0 + (i + 0.5) * size, z0 + (j + 0.5) * size);
  const s = W.makeSample();
  const TONES = { snow: [226, 232, 238], sand: [214, 188, 142], hard: [140, 146, 156], salt: [236, 230, 226], water: [214, 150, 176], bag: [200, 120, 110] };
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = (j + 1) * (w + 2) + i + 1;
      const dx = (y[k + 1] - y[k - 1]) / (2 * size);
      const dz = (y[k + w + 2] - y[k - w - 2]) / (2 * size);
      const l = 1 / Math.hypot(dx, 1, dz);
      const light = Math.max(0, (dx * 0.5 + 0.72 + dz * 0.5) * l);
      W.sample(x0 + (i + 0.5) * size, z0 + (j + 0.5) * size, s);
      const tone = TONES[s.surface.kind];
      const dark = s.surface.id === 2 ? 0.93 : s.surface.id === 10 ? 0.75 : 1;
      let k2 = (0.32 + 0.8 * light) * dark;
      if (every && Math.floor(y[k] / every) !== Math.floor(y[k + 1] / every)) k2 *= 0.7;
      for (let c = 0; c < 3; c++) px[(j * w + i) * 3 + c] = Math.min(255, tone[c] * k2);
    }
  }
  const dot = (x, z, r, color) => {
    const a = (x - x0) / size;
    const b = (z - z0) / size;
    const n = Math.max(0.6, r / size);
    for (let j = Math.floor(b - n); j <= b + n; j++) for (let i = Math.floor(a - n); i <= a + n; i++) if (i >= 0 && j >= 0 && i < w && j < h && (i + 0.5 - a) ** 2 + (j + 0.5 - b) ** 2 <= n * n + 0.5) px.set(color, (j * w + i) * 3);
  };
  const stroke = (xa, za, xb, zb, r, color) => {
    const n = Math.max(1, Math.ceil(Math.hypot(xb - xa, zb - za) / size));
    for (let i = 0; i <= n; i++) dot(xa + ((xb - xa) * i) / n, za + ((zb - za) * i) / n, r, color);
  };
  for (let i = Math.floor(x0 / W.WOODS); i * W.WOODS < x0 + wide; i++) for (let j = Math.floor(z0 / W.WOODS); j * W.WOODS < z0 + high; j++) {
    const list = W.trees(i, j);
    for (let k = 0; k < list.length; k += 5) dot(list[k], list[k + 2], Math.min(1.2, size * 0.7), [60, 110, 85]);
  }
  for (const p of T.posts) dot(p.x, p.z, Math.max(0.3, p.trunk), [30, 120, 60]);
  for (const b of T.boxes) dot(b.x, b.z, Math.min(b.long, b.wide) / 2, [225, 190, 70]);
  for (const l of T.wires) for (let i = 1; i < l.points.length; i++) stroke(l.points[i - 1][0], l.points[i - 1][2], l.points[i][0], l.points[i][2], 0, [120, 90, 160]);
  for (const l of T.paint) for (let i = 1; i < l.points.length; i++) stroke(l.points[i - 1][0], l.points[i - 1][1], l.points[i][0], l.points[i][1], l.wide / 2, [90, 100, 115]);
  for (const r of W.rails) for (let i = 1; i < r.count; i++) stroke(r.x[i - 1], r.z[i - 1], r.x[i], r.z[i], r.wide / 2, [40, 80, 210]);
  for (const p of T.signs) dot(p.x, p.z, 0.8, [240, 200, 60]);
  const RUN = [[200, 60, 150], [255, 140, 0], [230, 20, 20], [20, 90, 255]];
  for (const run of runs) for (let i = 1; i < run.length; i++) if (Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]) < 12) stroke(run[i - 1][0], run[i - 1][1], run[i][0], run[i][1], size * 0.8, RUN[run[i][2]]);
  for (const p of Object.values(W.PLACES)) {
    dot(p.x, p.z, 1.4, [215, 50, 40]);
    stroke(p.x, p.z, p.x + p.fx * 9, p.z + p.fz * 9, 0, [215, 50, 40]);
  }

  const crc = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return (b) => { let c = -1; for (const v of b) c = t[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }; })();
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let j = 0; j < h; j++) Buffer.from(px.buffer, j * w * 3, w * 3).copy(raw, j * (w * 3 + 1) + 1);
  writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
  let low = Infinity;
  let top = -Infinity;
  for (const v of y) {
    low = Math.min(low, v);
    top = Math.max(top, v);
  }
  console.log(`${out}: ${w} x ${h} pixels, heights ${Math.round(low + 2260)} to ${Math.round(top + 2260)} m`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--contours');
  const every = at >= 0 ? Number(args.splice(at, 2)[1]) : 0;
  const [X, Z, wide, high, size, out] = args.map((a, i) => (i < 5 ? Number(a) : a));
  chart({ X, Z, wide, high, size, out, every });
}
