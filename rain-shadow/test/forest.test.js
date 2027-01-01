// The forest as it is drawn (view/woods.js): every tree in the picture is there, as one kind and not as two, and it
// takes few calls and few triangles to draw them.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { fitLens } from '../src/view/glide.js';
import { CLOSE_KIND, FAR_KIND, makeWoods, MIDDLE, MIDDLE_KIND, NEAR, NEAR_KIND, SWAY } from '../src/view/woods.js';
import { gx, gz } from '../src/sim/land/map.js';
import { height } from '../src/sim/world.js';

const MOST = { [CLOSE_KIND]: 4, [NEAR_KIND]: 6, [MIDDLE_KIND]: 10, [FAR_KIND]: 8 }; // meshes, as in forest.js
const EACH = { [CLOSE_KIND]: 52, [NEAR_KIND]: 52, [MIDDLE_KIND]: 3, [FAR_KIND]: 1 }; // triangles of one tree
const KINDS = [CLOSE_KIND, NEAR_KIND, MIDDLE_KIND, FAR_KIND];

const woods = makeWoods();
let slices = 0;
while (!woods.plant(2)) slices++;

/** As the graphics chip does it: the same dice for the same tree. */
function dice(tree, k) {
  const seed = (tree * 4 + k) >>> 0;
  const state = (Math.imul(seed, 747796405) + 2891336453) >>> 0;
  const word = Math.imul(((state >>> ((state >>> 28) + 4)) ^ state) >>> 0, 277803737) >>> 0;
  return (((word >>> 22) ^ word) >>> 0) / 2 ** 32;
}
const edge = (at, tree) => at * (1 - SWAY + 2 * SWAY * dice(tree, 1));

/** Places to look from: map x, map z, meters up, the map point in the middle of the picture, and whether somebody skis there. */
const VIEWS = {
  'from Pour': [2136, 3240, 2, 1800, 3240, true],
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
  const p = skis ? camera.position : null;
  woods.look(camera.position, sides.planes, p);
  const got = {};
  const out = new Uint32Array(32);
  for (const kind of KINDS) {
    const n = woods.stretches(kind, MOST[kind], out);
    got[kind] = Array.from({ length: n }, (_, i) => [out[i * 2], out[i * 2 + 1]]);
  }
  return { camera, sides, got };
}

describe('The forest', () => {
  test('is planted in small steps, behind the opening photo', () => {
    assert.ok(slices > 5, `${slices} steps`);
    assert.ok(woods.count > 90000, `${woods.count} trees`);
    assert.ok(woods.trees.every(Number.isFinite));
  });

  for (const name in VIEWS) {
    test(name, (t) => {
      const { camera, sides, got } = look(VIEWS[name]);
      const calls = KINDS.reduce((n, k) => n + got[k].length, 0);
      const triangles = KINDS.reduce((n, k) => n + got[k].reduce((m, [a, b]) => m + (b - a) * EACH[k], 0), 0);
      t.diagnostic(`${calls} calls, ${triangles} triangles`);
      assert.ok(calls <= 28 && calls > 0, `${calls} calls`);
      assert.ok(triangles < 260000, `${triangles} triangles`);

      const has = (kind, tree) => got[kind].some(([a, b]) => tree >= a && tree < b);
      const at = new THREE.Vector3();
      let seen = 0;
      for (let tree = 0; tree < woods.count; tree++) {
        at.fromArray(woods.trees, tree * 4);
        at.y += woods.trees[tree * 4 + 3] / 2;
        let inside = true;
        for (let k = 0; k < 4 && inside; k++) inside = sides.planes[k].distanceToPoint(at) > 0;
        if (!inside) continue;
        seen++;
        at.y -= woods.trees[tree * 4 + 3] / 2;
        const d = at.distanceTo(camera.position);
        const right = d < edge(NEAR, tree) ? 'near' : d < edge(MIDDLE, tree) ? 'middle' : 'far';
        const there = right === 'near' ? has(CLOSE_KIND, tree) || has(NEAR_KIND, tree) : has(right === 'middle' ? MIDDLE_KIND : FAR_KIND, tree);
        assert.ok(there, `tree ${tree}, ${Math.round(d)} m away, should be drawn as a ${right} one`);
      }
      assert.ok(seen > 100, `${seen} trees in the picture`);
    });
  }

  test('from the sand nobody sees it, because the mountain is in between', () => {
    const { got } = look([4900, 2700, 3, 3000, 2000, true]);
    assert.equal(KINDS.reduce((n, k) => n + got[k].length, 0), 0);
  });
});
