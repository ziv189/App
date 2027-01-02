// The body in the dive (art/chest.py, art/heart.py): what the drawing counts on, and that it stays small enough.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { loosen } from '../src/view/real/loose.js';
import { unpack } from '../src/view/flow/scan.js';

const file = (name) => new URL(`../public/real/${name}.json`, import.meta.url);
const read = async (name) => loosen(JSON.parse(readFileSync(file(name))));
const files = { heart: await read('heart'), chest: await read('chest') };
const shapes = Object.fromEntries(Object.entries(files).map(([k, d]) => [k, unpack(d.parts[0])]));
/** One list of a shape, every corner on its own, with normal numbers again. */
const rows = (shape, name) => {
  const a = shape.geometry.getAttribute(name);
  return Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i), a.getW(i)]);
};
const meters = (name, what) => {
  const { low, size } = files[name].parts[0];
  return rows(shapes[name], what).map((p) => low.map((l, i) => p[i] * size + l));
};
const middle = (list) => list.reduce((a, b) => a.map((v, i) => v + b[i]), [0, 0, 0]).map((v) => v / list.length);

test('heart and bones are one body, in meters around the middle of the heart', () => {
  for (const name of ['heart', 'chest']) assert.equal(files[name].parts.length, 1, name);
  assert.deepEqual(files.heart.extra?.origin, files.chest.extra?.origin, 'measured from the same spot');
  const kind = rows(shapes.heart, 'kind');
  const chambers = meters('heart', 'position').filter((_, i) => kind[i][1] < 0.1 && kind[i][2] < 0.1);
  const m = [0, 1, 2].map((i) => chambers.reduce(([lo, hi], p) => [Math.min(lo, p[i]), Math.max(hi, p[i])], [9, -9]).reduce((a, b) => (a + b) / 2));
  assert.ok(Math.hypot(...m) < 0.02, `the middle of the chambers: ${m.map((v) => v.toFixed(3))}`);
  const bones = meters('chest', 'position');
  for (const i of [0, 1, 2]) {
    const all = bones.map((p) => p[i]);
    const lo = all.reduce((a, b) => Math.min(a, b));
    const hi = all.reduce((a, b) => Math.max(a, b));
    assert.ok(lo < [-0.2, -0.2, -0.08][i] && hi > [0.2, 0.15, 0.05][i], `from ${lo} to ${hi}`);
  }
});

test('every corner says what it is', () => {
  const heart = rows(shapes.heart, 'kind');
  const artery = heart.filter((k) => k[1] > 0.9);
  assert.ok(artery.length > 2000, 'arteries');
  assert.ok(artery.some((k) => k[0] < 0.05) && artery.some((k) => k[0] > 0.9), 'from the aorta to the finest end');
  assert.ok(heart.some((k) => k[1] < 0.1 && k[2] > 0.9) && heart.some((k) => k[1] < 0.1 && k[2] < 0.1), 'auricles and chambers');
  const chest = rows(shapes.chest, 'kind');
  assert.ok(chest.some((k) => k[0] > 0.9) && chest.some((k) => k[0] < 0.1), 'bone and cartilage');
});

test('drawn together it is smaller, and nothing jumps', () => {
  const open = meters('heart', 'position');
  const shut = meters('heart', 'squeezed');
  const kind = rows(shapes.heart, 'kind');
  const wide = (list) => { const m = middle(list); return list.reduce((s, p) => s + Math.hypot(p[0] - m[0], p[2] - m[2]), 0) / list.length; };
  const chambers = (_, i) => kind[i][1] < 0.1 && kind[i][2] < 0.1;
  assert.ok(wide(shut.filter(chambers)) < wide(open.filter(chambers)) * 0.97);
  for (let i = 0; i < open.length; i++) assert.ok(Math.hypot(...open[i].map((v, k) => v - shut[i][k])) < 0.03);
});

test('no more than the shot may cost: 160,000 triangles, 14 MB on the chip, 1.6 MB to download', () => {
  let triangles = 0;
  let bytes = 0;
  for (const { geometry: g } of Object.values(shapes)) {
    triangles += g.index.count / 3;
    bytes += g.index.array.byteLength + Object.values(g.attributes).reduce((s, a) => s + a.array.byteLength, 0);
  }
  bytes += (1024 * 1024 * 4 * 4) / 3; // the relief of the heart, with all its smaller copies
  assert.ok(triangles <= 160000, `${triangles} triangles`);
  assert.ok(bytes < 14e6, `${(bytes / 1e6).toFixed(1)} MB`);
  const load = ['heart.json', 'chest.json', 'heart_relief.webp'].reduce((s, n) => s + statSync(new URL(`../public/real/${n}`, import.meta.url)).size, 0);
  assert.ok(load <= 1.6e6, `${(load / 1e6).toFixed(2)} MB`);
});

test('whoever scanned the body is named in the game', () => {
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /Bones, heart, airways and brain in the dives: BodyParts3D, © The Database Center for Life Science, CC BY 4\.0/);
});
