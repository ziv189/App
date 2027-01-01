// What was made in Blender for the skier fits together, and snow comes and goes the way it should.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BONES } from '../src/view/body/skeleton.js';
import { makeSnow } from '../src/view/real/skiersnow.js';

const { cloth, gear } = JSON.parse(readFileSync(new URL('../public/real/skier.json', import.meta.url)));
const list = (t, Kind) => { const b = Buffer.from(t, 'base64'); return new Kind(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

test('every corner, neighbor and bone of the skier exists, and shares add up', () => {
  const below = (a, n, what) => assert.ok(a.every((v) => v < n), what);
  below(list(cloth.index, Uint16Array), cloth.corners, 'corners of the clothes');
  below(list(cloth.point, Uint16Array), cloth.points, 'points of the clothes');
  below(list(cloth.near, Uint16Array), cloth.few, 'neighbors');
  below(list(cloth.parents, Uint16Array), cloth.few, 'parents');
  below(list(cloth.full, Uint16Array), cloth.points, 'points that move');
  below(list(gear.index, Uint16Array), gear.corners, 'corners of the gear');
  below(list(cloth.hold, Uint8Array), BONES.length, 'bones of the clothes');
  below(list(gear.hold, Uint8Array), BONES.length + 2, 'bones of the gear');
  assert.equal(list(cloth.hold, Uint8Array).length, cloth.points * 3 * 4);
  for (const s of [list(cloth.share, Uint8Array), list(gear.share, Uint8Array)]) {
    for (let i = 0; i < s.length; i += 4) assert.equal(s[i] + s[i + 1] + s[i + 2] + s[i + 3], 255);
  }
});

const shot = (o) => ({ mode: 0, speed: 12, sand: false, cuts: 0, surface: 0, slipL: 0, slipR: 0, dragL: 0, dragR: 0, p: { x: 0, y: 0, z: 0 }, ...o });
const after = (snow, seconds, o) => { for (let i = 0; i < seconds * 60; i++) snow.update(shot(o), 1 / 60); return snow.on.value; };

test('snow sticks in a fall and in powder, and is gone half a minute later', () => {
  const s = makeSnow();
  assert.equal(after(s, 3, {}).length(), 0, 'rolling straight down a groomed run keeps you clean');
  const fell = after(s, 1.5, { mode: 2, speed: 8 }).clone();
  assert.ok(fell.x > 0.4 && fell.y > 0.4 && fell.z > 0.3, `a fall covers legs, arms and front: ${fell.toArray()}`);
  const half = after(s, 10, {}).x;
  assert.ok(half > 0.05 && half < fell.x * 0.5, `ten seconds later less than half: ${half}`);
  assert.ok(after(s, 20, {}).x < 0.03, `half a minute later: ${s.on.value.x}`);
  assert.ok(after(s, 6, { surface: 2 }).x > 0.25, 'deep powder comes up to the knees');
  assert.ok(after(s, 0.1, { cuts: 1, p: { x: 8, y: 0, z: 3 } }).x > 0.25, 'who gets up where they fell still has it on');
  const there = { x: 200, y: 0, z: 0 };
  assert.equal(after(s, 0.1, { cuts: 2, p: there }).length(), 0, 'back at the marker, clean');
  after(s, 1, { mode: 2, cuts: 2, p: there });
  assert.equal(after(s, 0.1, { sand: true, cuts: 2, p: there }).length(), 0, 'nothing sticks on sand');
});
