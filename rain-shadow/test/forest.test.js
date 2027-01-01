// The forest as it is drawn (view/woods.js): every tree in the picture is there, near ones as models, and it takes few
// calls and few triangles to draw them. And what lies between the trunks (real/treefloor.js) is never in anybody's way.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { fitLens } from '../src/view/glide.js';
import { BLEND, diceAt, FAR_KIND, FINEST, LIGHT, makeWoods, MIDDLE, MIDDLE_KIND, NEAR, SHADOWS, SLOTS, SOFT, sortOf, SORTS, SWAY } from '../src/view/woods.js';
import { DRIFT, makeFloor, SEEN, THINGS, WELL } from '../src/view/real/treefloor.js';
import { makeLife } from '../src/view/real/treelife.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import { groomed } from '../src/sim/land/mountain.js';
import { height, makeSample, sample, standsAt } from '../src/sim/world.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../public/real/${name}.json`, import.meta.url)));
const spruces = read('spruces').parts.map((p) => p.faces); // for each sort the fine one, then the light one
const things = read('floor').parts.map((p) => p.faces);
const MESHES = { [MIDDLE_KIND]: 8, [FAR_KIND]: 6 }; // as in forest.js
const EACH = { [MIDDLE_KIND]: 2, [FAR_KIND]: 1 }; // triangles of one tree

const woods = makeWoods();
let slices = 0;
while (!woods.plant(2)) slices++;
const floor = makeFloor(woods);

/** As the graphics chip does it: the same dice for the same tree. */
function dice(tree, k) {
  const seed = (tree * 4 + k) >>> 0;
  const state = (Math.imul(seed, 747796405) + 2891336453) >>> 0;
  const word = Math.imul(((state >>> ((state >>> 28) + 4)) ^ state) >>> 0, 277803737) >>> 0;
  return (((word >>> 22) ^ word) >>> 0) / 2 ** 32;
}
const edge = (tree) => MIDDLE * (1 - SWAY + 2 * SWAY * dice(tree, 1));

/** Places to look from: map x, map z, meters up, the map point in the middle of the picture, and whether somebody skis there. */
const VIEWS = {
  'from Pour': [2136, 3240, 2, 1800, 3240, true],
  'between the spruces of the run-in': [2062, 3262, 2, 1990, 3276, true],
  'in the middle of the forest': [1700, 820, 2, 1500, 800, true],
  'in the thickest of it': [2685, 892, 2, 2400, 900, true],
  'from Hollis up the hill': [1010, 2090, 3, 2400, 2000, true],
  'from the ridge': [3060, 1900, 4, 1500, 1900, true],
  'from high above': [3000, 3600, 2600, 2600, 2100, false],
};

function look([X, Z, up, toX, toZ, skis]) {
  const camera = new THREE.PerspectiveCamera(60, 1.6, 0.08, 9000);
  fitLens(camera, 1600, 1000);
  camera.position.set(gx(X), height(gx(X), gz(Z)) + up, gz(Z));
  camera.lookAt(gx(toX), height(gx(toX), gz(toZ)), gz(toZ));
  camera.updateMatrixWorld();
  const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const sides = new THREE.Frustum().setFromProjectionMatrix(view, camera.coordinateSystem);
  woods.look(camera.position, sides.planes);
  woods.models(camera.position, sides.planes, skis ? camera.position : null);
  floor.update(camera.position, sides.planes);
  const got = {};
  const out = new Uint32Array(32);
  for (const kind of [MIDDLE_KIND, FAR_KIND]) {
    const n = woods.stretches(kind, MESHES[kind], out);
    got[kind] = Array.from({ length: n }, (_, i) => [out[i * 2], out[i * 2 + 1]]);
  }
  return { camera, sides, got };
}
/** Everything that is drawn as a model at this level. */
const models = (level) => {
  const set = new Set();
  for (let sort = 0; sort < SORTS; sort++) {
    const k = level * SORTS + sort;
    for (let i = 0; i < woods.many[k]; i++) set.add(woods.slots[(woods.from[k] + i) * 4]);
  }
  return set;
};

describe('The forest', () => {
  test('is planted in small steps, behind the opening photo', () => {
    assert.ok(slices > 5, `${slices} steps`);
    assert.ok(woods.count > 55000, `${woods.count} trees`);
    assert.ok(woods.trees.every(Number.isFinite));
  });

  test('is made of light models', () => {
    for (let sort = 0; sort < SORTS; sort++) {
      assert.ok(spruces[sort * 2] <= 9000, `${spruces[sort * 2]} triangles in the fine tree ${sort}`);
      assert.ok(spruces[sort * 2 + 1] <= 3200, `${spruces[sort * 2 + 1]} triangles in the light tree ${sort}`);
    }
  });

  for (const name in VIEWS) {
    test(name, (t) => {
      const { camera, sides, got } = look(VIEWS[name]);
      let calls = 0;
      let triangles = 0;
      for (const kind of [MIDDLE_KIND, FAR_KIND]) {
        calls += got[kind].length;
        for (const [a, b] of got[kind]) triangles += (b - a) * EACH[kind];
      }
      const far = triangles;
      for (const level of [SHADOWS, LIGHT, FINEST]) {
        for (let sort = 0; sort < SORTS; sort++) {
          const n = woods.many[level * SORTS + sort];
          calls += n > 0;
          triangles += n * spruces[sort * 2 + (level === FINEST ? 0 : 1)];
        }
      }
      calls += woods.many[SOFT] > 0;
      triangles += woods.many[SOFT] * spruces[SORTS * 2];
      const trees = triangles;
      for (let k = 0; k < THINGS; k++) {
        calls += floor.many[k] > 0;
        triangles += floor.many[k] * things[k];
      }
      t.diagnostic(`${calls} calls, ${triangles} triangles: ${far} far, ${trees - far} near in ${woods.used} models, ${triangles - trees} on the ground`);
      assert.ok(calls <= 40 && calls > 0, `${calls} calls`);
      assert.ok(triangles < 300000, `${triangles} triangles`);
      assert.ok(woods.used <= SLOTS);

      const fine = models(FINEST);
      const light = models(LIGHT);
      const has = (kind, tree) => got[kind].some(([a, b]) => tree >= a && tree < b);
      const at = new THREE.Vector3();
      const eye = camera.position;
      let seen = 0;
      for (let tree = 0; tree < woods.count; tree++) {
        at.fromArray(woods.trees, tree * 4);
        const tall = woods.trees[tree * 4 + 3];
        const d = at.distanceTo(eye);
        const a = Math.hypot(at.x - eye.x, at.z - eye.z, Math.max(0, at.y - eye.y, eye.y - at.y - tall));
        at.y += tall / 2;
        let inside = true;
        for (let k = 0; k < 4 && inside; k++) inside = sides.planes[k].distanceToPoint(at) > 0;
        if (!inside) continue;
        seen++;
        const say = `tree ${tree}, ${Math.round(a)} m away, should be drawn as`;
        if (a < woods.fine - BLEND.fine / 2) assert.ok(fine.has(tree), `${say} a fine model`);
        else if (a < woods.near - BLEND.near / 2) assert.ok(light.has(tree) || fine.has(tree), `${say} a model`);
        if (a > woods.near - BLEND.near / 2 && d < edge(tree) + BLEND.middle / 2) assert.ok(has(MIDDLE_KIND, tree), `${say} a picture`);
        if (d > edge(tree) - BLEND.middle / 2) assert.ok(has(FAR_KIND, tree), `${say} a simple shape`);
      }
      assert.ok(seen > 100, `${seen} trees in the picture`);
    });
  }

  test('from the sand nobody sees it, because the mountain is in between', () => {
    const { got } = look([4900, 2700, 3, 3000, 2000, true]);
    assert.equal(got[MIDDLE_KIND].length + got[FAR_KIND].length, 0);
  });

  test('ends the models earlier where it is thickest, but never abruptly, and stays light there', (t) => {
    let q = 0;
    for (let k = 0; k < woods.squares; k++) if (woods.first[k + 1] - woods.first[k] > woods.first[q + 1] - woods.first[q]) q = k;
    const many = woods.first[q + 1] - woods.first[q];
    let x = 0;
    let z = 0;
    for (let n = woods.first[q]; n < woods.first[q + 1]; n++) {
      x += woods.trees[n * 4] / many;
      z += woods.trees[n * 4 + 2] / many;
    }
    const from = (k) => look([mapX(x) + 26 - k * 0.25, mapZ(z), 2, mapX(x) - 30, mapZ(z), true]);
    from(0);
    t.diagnostic(`${many} trees in one square, models up to ${woods.near.toFixed(1)} m, fine ones up to ${woods.fine.toFixed(1)} m`);
    assert.ok(woods.near < NEAR - 1 && woods.near > 12, `models up to ${woods.near} m`);
    for (let k = 1; k < 60; k++) {
      const was = woods.near;
      from(k);
      assert.ok(Math.abs(woods.near - was) < 1.5, `from ${was} to ${woods.near} m in one picture`);
      let triangles = 0;
      for (const level of [SHADOWS, LIGHT, FINEST]) for (let sort = 0; sort < SORTS; sort++) triangles += woods.many[level * SORTS + sort] * spruces[sort * 2 + (level === FINEST ? 0 : 1)];
      assert.ok(triangles < 290000, `${triangles} triangles in models`);
    }
  });

  test('has all five kinds of trees, and the same one always at the same place', () => {
    const many = new Array(SORTS).fill(0);
    for (let n = 0; n < woods.count; n++) many[sortOf(woods.trees[n * 4], woods.trees[n * 4 + 2], woods.trees[n * 4 + 3])]++;
    assert.ok(many.every((m) => m > woods.count * 0.02), many.join(' '));
    assert.equal(diceAt(-80.25, 12.5, 1), diceAt(-80.25, 12.5, 1));
  });
});

describe('Between the trunks', () => {
  const PER = 8;
  /** Everything that stands around a place. */
  function around(X, Z) {
    const eye = new THREE.Vector3(gx(X), height(gx(X), gz(Z)) + 2, gz(Z));
    const all = { normal: new THREE.Vector3(0, 1, 0), constant: 1e9 };
    floor.update(eye, [all, all, all, all]);
    const list = [];
    for (let i = 0; i < floor.used; i++) list.push(Array.from(floor.slots.subarray(i * PER, (i + 1) * PER)));
    return list;
  }

  test('things stand on the snow, never on a run and never inside something else', () => {
    const s = makeSample();
    let n = 0;
    for (const [X, Z] of [[2060, 3262], [1980, 3200], [2100, 3200], [1700, 820]]) {
      for (const [x, y, z, size, , what] of around(X, Z)) {
        sample(x, z, s);
        assert.ok(Math.abs(s.y - y) < 0.01, `${what} at ${x}, ${z} is ${(y - s.y).toFixed(2)} m off the ground`);
        assert.ok(size > 0.3 && size < 2.2);
        if (what === WELL) continue;
        assert.ok(groomed(x, z) <= -2, `${what} at ${x}, ${z} is on a run`);
        assert.ok(!standsAt(x, z), `${what} at ${x}, ${z} is inside something`);
        n++;
      }
    }
    assert.ok(n > 100, `${n} things`);
  });

  test('every tree close by has its hollow, and the drifts belong to what stands before them in the list', () => {
    const list = around(2060, 3262);
    const wells = list.filter((v) => v[5] === WELL);
    assert.ok(wells.length > 10);
    assert.equal(floor.from[DRIFT], 0);
    for (let i = 0; i < floor.many[DRIFT]; i++) assert.ok(list[i][5] < 6);
    assert.equal(SEEN.length, THINGS);
  });
});

describe('The trees live', () => {
  const tree = 1000;
  const [x, z] = [woods.trees[tree * 4], woods.trees[tree * 4 + 2]];
  const snow = () => ((woods.habits[tree * 2 + 1] >>> 8) & 255) / 255;

  test('a brushed branch gives way, springs back, and the snow stays down for the rest of the run', () => {
    let told = 0;
    const life = makeLife(woods, () => told++);
    const slots = new Float32Array(4);
    slots[0] = tree;
    const rest = woods.habits[tree * 2 + 1] & ~0xff00;
    life.brush(x + 0.4, z, 9, 0);
    let most = 0;
    for (let i = 0; i < 360; i++) {
      life.update(1 / 60);
      slots.fill(0, 1);
      life.write(slots, 1);
      most = Math.max(most, slots[1]);
    }
    assert.ok(most > 0.1 && most < 0.8, `${most} m`);
    assert.ok(Math.abs(slots[1]) < 0.02, `still ${slots[1]} m aside`);
    assert.ok(snow() < 0.2, `${snow()} of its snow left`);
    assert.equal(woods.habits[tree * 2 + 1] & ~0xff00, rest, 'nothing but its snow has changed');
    life.again();
    assert.equal(snow(), 1);
    assert.ok(told > 5);
  });

  test('passing close by makes only the closest ones tremble', () => {
    const life = makeLife(woods, () => {});
    const near = [];
    woods.passing({ x: x + 1, y: woods.trees[tree * 4 + 1], z }, 3.2, (n, close) => {
      near.push(n);
      life.pass(n, close);
    });
    assert.ok(near.includes(tree));
    const slots = new Float32Array(4);
    slots[0] = tree;
    life.update(1 / 60);
    life.write(slots, 1);
    assert.ok(slots[3] > 0.3, `${slots[3]}`);
    for (let i = 0; i < 300; i++) life.update(1 / 60);
    slots[3] = 0;
    life.write(slots, 1);
    assert.ok(slots[3] < 0.01, `still ${slots[3]}`);
    assert.equal(snow(), 1);
  });
});
