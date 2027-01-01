// What flies: how much at most, which way, and where it comes to rest. All of it without a graphics chip.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three/webgpu';
import { makePad } from '../src/sim/hands.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { Skier } from '../src/sim/skier.js';
import * as W from '../src/sim/world.js';
import { makeLumps } from '../src/view/spray/lumps.js';
import { makeSpray } from '../src/view/spray.js';
import { makeRandom } from '../src/sim/random.js';
import { WAY, wind } from '../src/view/real/wind.js';

/** Skis where the skier stands, as the body would put them. */
const pose = { feet: [-1, 1].map(() => ({ at: { x: 0, y: 0, z: 0 }, ski: { a: { x: 0, y: 0, z: 0 } }, tail: 0 })), arms: [0, 1].map(() => ({ fist: { x: 0, y: 99, z: 0 } })) };
function stand(s) {
  pose.feet.forEach((f, i) => {
    const o = i ? 0.12 : -0.12;
    f.at.x = s.base.x + s.r.x * o;
    f.at.z = s.base.z + s.r.z * o;
    f.at.y = W.height(f.at.x, f.at.z) + 0.02;
    Object.assign(f.ski.a, s.f);
  });
  return pose;
}

/** Every bit in the air right now: { name, x, y, z, vx, vy, vz, age, life }. */
function flying(scene, clock) {
  const out = [];
  scene.traverse((o) => {
    const b = o.geometry?.getAttribute?.('born')?.data;
    if (!b || o.name.startsWith('shade')) return;
    for (let i = 0; i < b.array.length; i += b.stride) {
      const a = b.array;
      const age = clock - a[i + 3];
      if (a[i + 7] > 0 && age >= 0 && age < a[i + 7]) out.push({ name: o.name, x: a[i], y: a[i + 1], z: a[i + 2], vx: a[i + 4], vy: a[i + 5], vz: a[i + 6], age, life: a[i + 7] });
    }
  });
  return out;
}

/** Ski at Pour and let it spray. `steer(pad, t)` holds the stick, `each(t, s)` looks. */
function ski({ at, speed, seconds, steer, each = () => {}, spray, scene }) {
  const skier = new Skier();
  skier.help = 'session';
  const pad = makePad();
  skier.goTo('pour', true);
  skier.stand(at[0], at[1], -1, 0);
  skier.roll(-speed, 0, 0);
  spray.clear();
  const s = makeShot();
  skier.on = (type, a, b, c) => spray.tell(type, a, b, c);
  let t = 0;
  for (; t < seconds; t += 1 / 60) {
    for (const k in pad) pad[k] = 0;
    steer(pad, t);
    for (let i = 0; i < 4; i++) skier.step(pad);
    takeShot(s, skier);
    spray.update(s, 1 / 60, stand(s));
    each(t + 1 / 60, s, scene);
  }
  return { s, t };
}

const stop = (pad, t) => {
  if (t > 0.1) {
    pad.ly = -1;
    pad.lx = 0.8;
  }
};

test('there is room for fewer than 20,000 bits, and nothing is made while you ski', () => {
  const scene = new THREE.Scene();
  const spray = makeSpray(scene);
  let room = 0;
  const buffers = new Set();
  scene.traverse((o) => {
    const b = o.geometry?.getAttribute?.('born')?.data;
    if (b && !buffers.has(b)) room += b.array.length / b.stride;
    if (b) buffers.add(b);
  });
  assert.ok(room > 2000 && room < 20000, `${room}`);
  const before = scene.children.length;
  const arrays = [...buffers].map((b) => b.array);
  ski({ at: [-60, 0], speed: 15, seconds: 1.5, steer: stop, spray, scene });
  assert.equal(scene.children.length, before);
  [...buffers].forEach((b, i) => assert.equal(b.array, arrays[i]));
});

test('a hard stop throws a wall ahead of you and up, a straight run hardly anything', () => {
  const scene = new THREE.Scene();
  const spray = makeSpray(scene);
  let ahead = 0;
  let up = 0;
  let many = 0;
  const end = ski({
    at: [-60, 0], speed: 15, seconds: 0.9, steer: stop, spray, scene,
    each(t, s) {
      if (t < 0.5) return;
      const l = Math.hypot(s.v.x, s.v.z);
      for (const b of flying(scene, t)) {
        if (b.age > 0.05 || !b.name.startsWith('grains')) continue;
        ahead += (b.vx * s.v.x + b.vz * s.v.z) / l - l;
        up += b.vy - s.v.y;
        many++;
      }
    },
  });
  assert.ok(many > 300, `${many} grains`);
  assert.ok(ahead / many > 0.5, `${(ahead / many).toFixed(2)} m/s faster than you`);
  assert.ok(up / many > 1, `${(up / many).toFixed(2)} m/s up`);
  const wall = flying(scene, end.t).length;
  ski({ at: [-60, 0], speed: 15, seconds: 0.9, steer: () => {}, spray, scene });
  const calm = flying(scene, 0.9).length;
  assert.ok(calm < wall / 15, `${calm} against ${wall}`);
});

test('grains are written once and come down on the real ground', () => {
  const scene = new THREE.Scene();
  const spray = makeSpray(scene);
  ski({ at: [-60, 0], speed: 15, seconds: 0.8, steer: stop, spray, scene });
  const mesh = scene.children.find((o) => o.name === 'grains');
  const { array: a, stride } = mesh.geometry.getAttribute('born').data;
  let off = 0;
  let n = 0;
  for (let i = 0; i < a.length; i += stride) {
    if (!(a[i + 7] > 0) || a[i + 9] > 0) continue; // silk never gets there
    const drag = Math.abs(a[i + 19]);
    const down = a[i + 16];
    const left = Math.exp(-drag * down);
    const x = a[i] + ((a[i + 4] - a[i + 17]) * (1 - left)) / drag + a[i + 17] * down;
    const z = a[i + 2] + ((a[i + 6] - a[i + 18]) * (1 - left)) / drag + a[i + 18] * down;
    off += Math.abs(a[i + 12] + a[i + 13] * (x - a[i]) + a[i + 14] * (z - a[i + 2]) - W.height(x, z));
    n++;
  }
  assert.ok(n > 300);
  assert.ok(off / n < 0.06, `${(off / n).toFixed(3)} m beside the ground on average`);
});

test('clods roll, lie still on the snow, and are gone in the end', () => {
  const lumps = makeLumps(new THREE.Scene(), makeRandom(3));
  /** All that are there: how high over the snow, how thick, and if they lie still. */
  const there = () => Array.from(lumps.still, (still, i) => [lumps.place[i * 8 + 1] - W.height(lumps.place[i * 8], lumps.place[i * 8 + 2]), lumps.place[i * 8 + 3], still]).filter((c) => c[1] > 0);
  for (let i = 0; i < 20; i++) lumps.add({ x: -60, y: W.height(-60, 0) + 0.3, z: 0 }, { x: -4 - i * 0.2, y: 2, z: (i - 10) * 0.2 }, 0.02);
  for (let t = 0; t < 3.4; t += 1 / 60) lumps.move(1 / 60, () => {});
  const at = there();
  assert.ok(at.length >= 10, `${at.length} are there`);
  assert.ok(at.filter((c) => c[2]).length >= at.length * 0.6, 'most have come to rest');
  for (const [high, size] of at) assert.ok(high > -size && high < size * 2, `${high.toFixed(3)} m over the snow, ${size} m thick`);
  for (let t = 0; t < 12; t += 1 / 60) lumps.move(1 / 60, () => {});
  assert.equal(there().length, 0);
});

test('a brushed spruce lets go from the branch down, and the last of it falls after a second or so', () => {
  const scene = new THREE.Scene();
  const spray = makeSpray(scene);
  const [x, z] = [-90.54, 14.31];
  const y = W.height(x, z) + 4.2;
  spray.clear();
  spray.letGo(x, y, z);
  const a = scene.children.find((o) => o.name === 'puffs curtain').geometry.getAttribute('born').data;
  const born = [];
  for (let i = 0; i < a.array.length; i += a.stride) if (a.array[i + 7] > 0) born.push([a.array[i + 3], a.array[i + 1]]);
  assert.ok(born.length > 8, `${born.length} curtains`);
  born.sort((p, q) => p[0] - q[0]);
  assert.ok(born[0][0] < 0.35 && born.at(-1)[0] > 0.4 && born.at(-1)[0] < 2);
  for (const [, high] of born) assert.ok(high < y + 0.8 && high > y - 5);
});

test('the evening is calm: a breeze down the run, and gusts that come and go', () => {
  const out = {};
  let most = 0;
  let gusty = 0;
  let n = 0;
  for (let t = 0; t < 600; t += 0.5) {
    wind.time = t;
    const g = wind.at(-200, 0, out);
    const fast = Math.hypot(out.x, out.z);
    most = Math.max(most, fast);
    if (g > 0.5) gusty++;
    n++;
    assert.ok(fast >= 1.4 && fast < 7, `${fast}`);
    assert.ok((out.x * WAY.x + out.z * WAY.z) / fast > 0.85, 'it blows down the run');
  }
  wind.time = 0;
  assert.ok(most > 5, `${most.toFixed(1)} m/s at most`);
  assert.ok(gusty / n > 0.03 && gusty / n < 0.25, `${((gusty / n) * 100).toFixed(0)}% of the time`);
});
