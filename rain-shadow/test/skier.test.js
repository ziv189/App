// What was made in Blender for the skier fits together, snow comes and goes the way it should, and pushing off looks like skating.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ride, startAt } from './coach.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { makePose } from '../src/view/body/pose.js';
import { BONES } from '../src/view/body/skeleton.js';
import { list, loosen } from '../src/view/real/loose.js';
import { HANDS } from '../src/view/real/skierbends.js';
import { makeSnow } from '../src/view/real/skiersnow.js';

const made = (name) => loosen(JSON.parse(readFileSync(new URL(`../public/real/${name}.json`, import.meta.url))));
const { cloth } = await made('skier');
const gear = await made('skier_hard'); // what isn't cloth

test('every corner, neighbor and bone of the skier exists, and shares add up', () => {
  const below = (a, n, what) => assert.ok(a.every((v) => v < n), what);
  below(list(cloth.index, Uint16Array), cloth.corners, 'corners of the clothes');
  below(list(cloth.point, Uint16Array), cloth.points, 'points of the clothes');
  below(list(cloth.near, Uint16Array), cloth.few, 'neighbors');
  below(list(cloth.parents, Uint16Array), cloth.few, 'parents');
  below(list(cloth.full, Uint16Array), cloth.points, 'points that move');
  below(list(gear.index, Uint16Array), gear.corners, 'corners of the gear');
  below(list(cloth.hold, Uint8Array), BONES.length, 'bones of the clothes');
  below(list(gear.hold, Uint8Array), BONES.length + HANDS, 'bones of the gear');
  assert.equal(list(cloth.hold, Uint8Array).length, cloth.points * 4 * 4, 'one set for each of the four poses the clothes were hung in');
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

test('the skier costs no more than was agreed: triangles, and poles that can be left out', () => {
  assert.ok(cloth.faces + gear.bare <= 60000, `${cloth.faces + gear.bare} triangles`);
  const poles = new Set([BONES.indexOf('poleL'), BONES.indexOf('poleR')]);
  const index = list(gear.index, Uint16Array);
  const hold = list(gear.hold, Uint8Array);
  for (let i = 0; i < index.length; i++) assert.equal(poles.has(hold[index[i] * 4]), i >= gear.bare * 3, 'poles are the last triangles');
  const kind = list(cloth.kind, Uint8Array);
  assert.equal(kind.length, cloth.corners);
  for (const k of [0, 1, 2]) assert.ok(kind.includes(k), `mesh 0, denim 1, fleece 2: ${k}`);
});

test('without poles every push is a step as on skates, one leg and then the other', () => {
  const body = makePose();
  const shot = makeShot();
  const steps = [];
  let n = 0;
  ride({
    seconds: 3.4,
    setup: (s) => startAt(s, { x: -484, way: [1, 0] }),
    player: (pad, t) => { if (t > 0.3 && t < 2.6 && (t - 0.3) % 0.66 < 0.1) pad.push = 1; },
    watch: (s) => {
      if (n++ % 4 !== 0) return;
      takeShot(shot, s);
      body.update(shot, n === 1 ? 0 : 1 / 60);
      const [l, r] = body.feet;
      const turned = (foot) => (foot.ski.a.x * s.r.x + foot.ski.a.z * s.r.z) * foot.side; // how far the tip points outward
      const k = body.m.pushes;
      if (k === 0) return;
      const now = (steps[k] ??= { l: 0, r: 0 });
      now.l = Math.max(now.l, turned(l));
      now.r = Math.max(now.r, turned(r));
      assert.ok(!body.hands.plants[0].on && !body.hands.plants[1].on, 'no pole goes into the snow');
    },
  });
  const made = steps.filter(Boolean);
  assert.ok(made.length >= 3, `${made.length} steps`);
  const legs = made.map((s) => (s.l > s.r ? 'l' : 'r'));
  for (let i = 1; i < legs.length; i++) assert.notEqual(legs[i], legs[i - 1], `the legs take turns: ${legs}`);
  for (const s of made) assert.ok(Math.max(s.l, s.r) > 0.28, `a ski turns out by more than 16 degrees: ${s.l.toFixed(2)} ${s.r.toFixed(2)}`);
});
