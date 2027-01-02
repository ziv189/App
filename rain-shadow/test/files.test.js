// The numbers from Blender arrive as they were written (art/tight.py and src/view/real/loose.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { list, loosen } from '../src/view/real/loose.js';

const made = new URL('../public/real/', import.meta.url);

/** As art/tight.py does it, for one list. */
function packed(a, kind, how) {
  const size = a.BYTES_PER_ELEMENT;
  const bits = 8 * size;
  const out = new Uint8Array(a.length * size);
  let next = 0;
  a.forEach((v, i) => {
    let u = BigInt(v);
    if (how === -1) {
      u = BigInt(next - v);
      if (v === next) next++;
    } else if (how > 0) {
      const d = BigInt.asIntN(bits, BigInt(v) - BigInt(i < how ? 0 : a[i - how]));
      u = BigInt.asUintN(bits, (d << 1n) ^ (d >> BigInt(bits - 1)));
    }
    u = BigInt.asUintN(bits, u);
    for (let b = 0; b < size; b++) out[b * a.length + i] = Number((u >> BigInt(8 * b)) & 255n);
  });
  return { some: [{ '#': [kind, 0, a.length, how] }], zip: deflateSync(out).toString('base64') };
}

test('every kind of list comes back exactly', async () => {
  const lists = [
    ['u1', Uint8Array.from({ length: 90 }, (_, i) => (i * 97) & 255), [0, 1, 3]],
    ['i1', Int8Array.from({ length: 90 }, (_, i) => ((i * 55) & 255) - 128), [0, 1, 3]],
    ['u2', Uint16Array.from({ length: 90 }, (_, i) => (i * 9973) & 65535), [0, 1, 3]],
    ['u4', Uint32Array.from({ length: 90 }, (_, i) => (i * 715827883) >>> 0), [0, 1, 4]],
    ['u2', Uint16Array.of(0, 1, 2, 2, 1, 3, 0, 4, 1, 5, 4, 3), [0, 3, -1]],
  ];
  for (const [kind, a, ways] of lists) {
    for (const how of ways) assert.deepEqual((await loosen(packed(a, kind, how))).some[0], a, `${kind}, way ${how}`);
  }
});

test('every model has the corners and triangles it says, and no more than can be', async () => {
  for (const f of readdirSync(made).filter((n) => n.endsWith('.json'))) {
    const { parts = [], half, shape } = await loosen(JSON.parse(readFileSync(new URL(f, made))));
    for (const p of parts) {
      const index = list(p.index, p.corners > 65535 ? Uint32Array : Uint16Array);
      assert.equal(index.length, p.faces * 3, `${f} ${p.material}: triangles`);
      assert.ok(index.every((v) => v < p.corners), `${f} ${p.material}: all corners exist`);
      assert.equal(list(p.place, Uint16Array).length, p.corners * 3, `${f} ${p.material}: places`);
      if (p.normal) assert.ok([3, 4].includes(list(p.normal, Int8Array).length / p.corners), `${f} ${p.material}: normals`);
    }
    if (half) assert.equal(list(half, Uint16Array).length, shape.reduce((a, b) => a * b, 1), f);
  }
});

test('p.22 everything from Blender is less than 37 MB to download', () => {
  const all = readdirSync(made).reduce((sum, f) => sum + statSync(new URL(f, made)).size, 0);
  assert.ok(all < 37e6, `${(all / 1e6).toFixed(1)} MB. Files written by an older art/export.py: python art/tight.py public/real/*.json`);
});
