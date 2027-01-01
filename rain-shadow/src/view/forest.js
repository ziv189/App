// Gray-box spruces, all 130,000 of them, planted where the simulation says the trunks are.
//
// "Models near you, and baked pictures of the same trees past about 60 m. Keep them almost black" (p.19). In gray boxes
// there are three kinds: a spruce with a trunk up to 150 m, three flat triangles that always face you up to 620 m, and
// one triangle beyond. Far off, every triangle gets wider and some are left out, so that one stands for several trees
// and the forest stays as dark as it is, a carpet under the ridge.
//
// The list of trees goes to the graphics chip once. Which stretches of it to draw as what is worked out every frame
// (woods.js). The few meshes here are made once and only told where their stretch begins and ends.

import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, bool, cameraPosition, cameraWorldMatrix, clamp, cos, dot, float, hash, instanceIndex, length, min, mix,
  normalize, positionGeometry, positionPrevious, renderGroup, screenCoordinate, sin, smoothstep, storage, transformNormalToView,
  uniform, varying, vec2, vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLOSE_KIND, FAR_KIND, makeWoods, MIDDLE, MIDDLE_KIND, NEAR, NEAR_KIND, SWAY } from './woods.js';

const SKIER_AT = 3.4; // meters ahead of the camera, a little less than where you are
const TINT = [0.9, 1.06, 0.98]; // almost black, and a little green
const SHADE = 0.058; // what the three cones of a spruce come to from further away
const BUNCH = 32; // flat trees in one go: a chip draws a few large things faster than many tiny ones
const SPARSE = 1400; // meters from where on trees are left out
const FEWEST = 0.25; // and the smallest share of them that is always there

/** How many meshes each kind has. Every one that is in use is a call to the graphics chip. */
const MESHES = { [CLOSE_KIND]: 4, [NEAR_KIND]: 6, [MIDDLE_KIND]: 10, [FAR_KIND]: 8 };

/** Three cones on a stick, one meter tall. */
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

/** The same outline as flat triangles, for BUNCH trees: how far to the side, how high, and which tree of the bunch. */
function outline(layers) {
  const points = [];
  for (let n = 0; n < BUNCH; n++) for (const [low, high, half] of layers) points.push(-half, low, n, half, low, n, 0, high, n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return g;
}

const eye = /*@__PURE__*/ uniform(new THREE.Vector3()).setGroup(renderGroup);
const from = /*@__PURE__*/ uniform(0, 'uint').onObjectUpdate(({ object }) => object.userData.from);
const to = /*@__PURE__*/ uniform(0, 'uint').onObjectUpdate(({ object }) => object.userData.to);

/** A number from 0 to 1 that is always the same for the same tree. `k` is 0 to 3, for four different ones. */
const dice = (tree, k) => hash(tree.mul(4).add(k));
/** The distance at which this very tree changes from one kind to the next. */
const edge = (at, tree) => float(at).mul(dice(tree, 1).mul(2 * SWAY).add(1 - SWAY));
/** A tree that is another kind now shrinks into a point, and a point is not drawn. */
const still = (p, builder) => {
  if (builder.needsPreviousData()) positionPrevious.assign(p); // trees don't move, and the speed test wants to hear it
  return p;
};

/**
 * "You can always see yourself" (p.24). The camera follows your track, so no trunk is ever in its way, but a
 * wide crown can be. A tree that hangs between the lens and the skier dissolves down to its trunk.
 */
const thinOut = (at) => Fn(() => {
  const ahead = normalize(cameraWorldMatrix.element(2).xz.negate());
  const away = at.sub(cameraPosition.xz).toVar();
  const beside = length(away.sub(ahead.mul(clamp(dot(away, ahead), 0, SKIER_AT))));
  return mix(0.06, 1, smoothstep(1.2, 3.4, beside)); // how much of its branches is left. The trunk stays: you can hit it
})();

function nearLook(trees) {
  const tree = instanceIndex.add(from);
  const spin = (v) => {
    const a = dice(tree, 0).mul(Math.PI * 2);
    return vec3(v.x.mul(cos(a)).add(v.z.mul(sin(a))), v.y, v.z.mul(cos(a)).sub(v.x.mul(sin(a))));
  };
  const look = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 });
  look.positionNode = Fn((_, builder) => {
    const t = trees.element(tree).toVar();
    const wide = dice(tree, 2).mul(0.3).add(0.85).mul(t.w);
    const here = length(t.xyz.sub(eye)).lessThan(edge(NEAR, tree)).select(1, 0);
    return still(t.xyz.add(spin(positionGeometry).mul(vec3(wide, t.w, wide)).sub(vec3(0, 0.15, 0)).mul(here)), builder);
  })();
  look.normalNode = transformNormalToView(varying(spin(attribute('normal', 'vec3'))));
  look.colorNode = vec3(...TINT).mul(attribute('color', 'vec3'));
  const left = varying(thinOut(trees.element(tree).xz));
  const wood = abs(attribute('color', 'vec3').x.sub(0.06)).lessThan(0.001);
  look.maskNode = wood.or(hash(screenCoordinate.x.add(screenCoordinate.y.mul(1931))).lessThan(left));
  look.maskShadowNode = bool(true); // what dissolves in front of the lens still throws its shadow
  return look;
}

/** Trees out of flat triangles that turn to you, from `near` meters on, up to `far`. */
function flatLook(trees, near, far) {
  const point = positionGeometry; // to the side, up, and which tree of the bunch
  const tree = instanceIndex.mul(BUNCH).add(point.z.toUint()).add(from);
  const last = to.sub(1);
  /** The level way from the eye to the tree, and its height over how far that is. */
  const facing = (t) => {
    const away = t.xyz.sub(eye).toVar();
    const level = length(away.xz).add(0.001);
    return { ahead: away.xz.div(level), steep: clamp(away.y.negate().div(length(away)), 0, 1), distance: length(away) };
  };
  const look = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 });
  look.positionNode = Fn((_, builder) => {
    const t = trees.element(min(tree, last)).toVar();
    const { ahead, steep, distance } = facing(t);
    const d = distance.toVar();
    const share = far < Infinity ? float(1) : clamp(float(SPARSE).div(d), FEWEST, 1).toVar();
    const wide = dice(tree, 2).mul(0.3).add(0.85).mul(t.w).div(share);
    // From above you look into a crown, so its foot comes toward you and its tip leans away.
    const top = point.x.equal(0);
    const back = top.select(steep.mul(steep).mul(0.17), abs(point.x).negate()).mul(wide);
    const side = point.x.mul(wide);
    const here = tree.lessThanEqual(last).and(d.greaterThanEqual(edge(near, tree)));
    const all = far < Infinity ? here.and(d.lessThan(edge(far, tree))) : here.and(dice(tree, 3).lessThan(share));
    const off = vec3(ahead.x.mul(back).sub(ahead.y.mul(side)), point.y.mul(t.w).sub(0.15), ahead.y.mul(back).add(ahead.x.mul(side)));
    return still(t.xyz.add(off.mul(all.select(1, 0))), builder);
  })();
  // Lit as if it was round: both lower corners look away to their side.
  look.normalNode = transformNormalToView(normalize(varying(Fn(() => {
    const { ahead } = facing(trees.element(min(tree, last)).toVar());
    const a = point.x.sign().mul(1.05);
    const n = vec2(ahead.y.negate(), ahead.x).mul(sin(a)).sub(ahead.mul(cos(a))).mul(0.92);
    return vec3(n.x, 0.38, n.y);
  })())));
  look.colorNode = vec3(...TINT).mul(SHADE);
  return look;
}

export function makeForest(scene) {
  const woods = makeWoods();
  const group = new THREE.Group();
  group.name = 'forest';
  const kinds = [];
  const stretches = new Uint32Array(32);
  const view = new THREE.Matrix4();
  const sides = new THREE.Frustum();

  /** One kind of tree, and the few meshes that show it. */
  function add(kind, shape, look, bunch) {
    const meshes = [];
    for (let i = 0; i < MESHES[kind]; i++) {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.setIndex(shape.index);
      for (const name in shape.attributes) geometry.setAttribute(name, shape.attributes[name]);
      geometry.instanceCount = 1;
      const mesh = new THREE.Mesh(geometry, look);
      mesh.userData.from = 0;
      mesh.userData.to = 1;
      mesh.castShadow = kind === CLOSE_KIND;
      mesh.frustumCulled = false; // woods.js has already looked
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = kind; // what stands in front first: what is behind it is then skipped
      group.add(mesh);
      meshes.push(mesh);
    }
    kinds.push({ kind, meshes, bunch });
  }

  function build() {
    const trees = storage(new THREE.StorageBufferAttribute(woods.trees, 4), 'vec4').toReadOnly();
    const shape = spruce();
    const near = nearLook(trees);
    add(CLOSE_KIND, shape, near, 1);
    add(NEAR_KIND, shape, near, 1);
    // A little longer at the foot than a real one, because nobody sees the trunk from there.
    add(MIDDLE_KIND, outline([[0.07, 0.61, 0.19], [0.4, 0.8, 0.145], [0.68, 1, 0.09]]), flatLook(trees, NEAR, MIDDLE), BUNCH);
    add(FAR_KIND, outline([[0.05, 1, 0.17]]), flatLook(trees, MIDDLE, Infinity), BUNCH);
  }

  /** Plant for about this many milliseconds, behind the opening photo. True when every tree stands. */
  function grow(ms) {
    if (!woods.ready && woods.plant(ms)) build();
    return woods.ready;
  }

  /** Show what this camera sees. `now` is the skier, whose trees throw shadows, or null. */
  function update(now, camera) {
    if (!group.visible) return;
    if (!woods.ready) grow(Infinity);
    eye.value.setFromMatrixPosition(camera.matrixWorld);
    sides.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    woods.look(eye.value, sides.planes, now ? now.p : null);
    for (let k = 0; k < kinds.length; k++) {
      const { kind, meshes, bunch } = kinds[k];
      const n = woods.stretches(kind, meshes.length, stretches);
      for (let i = 0; i < meshes.length; i++) {
        const mesh = meshes[i];
        mesh.visible = i < n;
        if (i >= n) continue;
        const a = (mesh.userData.from = stretches[i * 2]);
        const b = (mesh.userData.to = stretches[i * 2 + 1]);
        mesh.geometry.instanceCount = Math.ceil((b - a) / bunch);
      }
    }
  }

  scene.add(group);
  return Object.assign(group, { group, grow, update, woods });
}
