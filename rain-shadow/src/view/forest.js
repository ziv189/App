// Gray-box spruce. One geometry, planted where the simulation says the trunks are, in square
// patches so the camera and the shadow window can skip whole patches at a time.

import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cameraWorldMatrix, clamp, dot, hash, length, mix, modelWorldMatrix, normalize,
  screenCoordinate, smoothstep, varying, vec4,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TREES } from '../sim/world.js';
import { makeRandom } from '../sim/random.js';

const PATCH = 48;
const SKIER_AT = 3.4; // meters ahead of the camera, a little less than where you are

function spruce() {
  const paint = (g, shade) => {
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(shade), 3));
    g.deleteAttribute('uv');
    return g;
  };
  return mergeGeometries([
    paint(new THREE.CylinderGeometry(0.018, 0.026, 0.2, 5, 1, true).translate(0, 0.1, 0), 0.06),
    paint(new THREE.ConeGeometry(0.19, 0.46, 7).translate(0, 0.38, 0), 0.05),
    paint(new THREE.ConeGeometry(0.145, 0.4, 7).translate(0, 0.6, 0), 0.062),
    paint(new THREE.ConeGeometry(0.09, 0.32, 7).translate(0, 0.84, 0), 0.075),
  ]);
}

/**
 * "You can always see yourself" (p.24). The camera follows your track, so no trunk is ever in its way, but a
 * wide crown can be. A tree that hangs between the lens and the skier dissolves down to its trunk.
 */
function thinOut() {
  const trunk = attribute('trunk', 'vec2');
  const at = modelWorldMatrix.mul(vec4(trunk.x, 0, trunk.y, 1)).xz;
  const ahead = normalize(cameraWorldMatrix.element(2).xz.negate());
  const from = at.sub(cameraPosition.xz).toVar();
  const beside = length(from.sub(ahead.mul(clamp(dot(from, ahead), 0, SKIER_AT))));
  return mix(0.06, 1, smoothstep(1.2, 3.4, beside)); // how much of its branches is left. The trunk stays: you can hit it
}

export function makeForest(scene) {
  const spruceShape = spruce();
  const material = new THREE.MeshLambertNodeMaterial({ vertexColors: true });
  const left = varying(Fn(thinOut)());
  const wood = abs(attribute('color', 'vec3').x.sub(0.06)).lessThan(0.001);
  material.maskNode = wood.or(hash(screenCoordinate.x.add(screenCoordinate.y.mul(1931))).lessThan(left));
  const patches = new Map();
  for (const tree of TREES) {
    const key = `${Math.floor(tree.x / PATCH)},${Math.floor(tree.z / PATCH)}`;
    if (!patches.has(key)) patches.set(key, []);
    patches.get(key).push(tree);
  }
  const random = makeRandom(7);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const group = new THREE.Group();
  for (const list of patches.values()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(spruceShape.index);
    for (const name in spruceShape.attributes) geometry.setAttribute(name, spruceShape.attributes[name]);
    const trunks = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2);
    geometry.setAttribute('trunk', trunks);
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    // Trees are placed from their patch, so the renderer can tell near patches from far ones and
    // draw the near ones first: what is behind them is then skipped.
    const from = list[0];
    mesh.position.set(from.x, from.y, from.z);
    mesh.updateMatrix();
    list.forEach((tree, i) => {
      const wide = tree.height * (0.85 + random() * 0.3);
      at.set(tree.x - from.x, tree.y - from.y - 0.15, tree.z - from.z);
      trunks.setXY(i, at.x, at.z);
      mesh.setMatrixAt(i, m.compose(at, q.setFromAxisAngle(up, random() * 6.28), size.set(wide, tree.height, wide)));
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.static = true; // planted for good: the renderer can stop checking (p.22, habit 3)
    group.add(mesh);
  }
  scene.add(group);
  return group;
}
