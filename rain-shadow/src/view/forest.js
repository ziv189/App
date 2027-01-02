// The forest: every spruce of the mountain, planted where the simulation says the trunks are.
//
// "Models near you, and baked pictures of the same trees past about 60 m. Keep them almost black" (p.19). Close to you
// there are models from Blender, a fine copy and a light one. From about 45 m on they are pictures of the same models, and
// from 620 m on one triangle each. Far off, every triangle gets wider and some are left out, so that one stands for
// several trees and the forest stays as dark as it is, a carpet under the ridge.
//
// The list of trees goes to the graphics chip once. Which of them to draw as what is worked out every frame (woods.js),
// what they look like is in real/treelook.js, and how they move in real/treelife.js.

import * as THREE from 'three/webgpu';
import { storage, texture } from 'three/tsl';
import { model, numbers, picture } from './real/files.js';
import { DRIFT, makeFloor, SEEN, THINGS, WELL } from './real/treefloor.js';
import { makeLife } from './real/treelife.js';
import { BUNCH, driftLook, farLook, floorLook, nearLook, now as shown, pictureLook, sixSides } from './real/treelook.js';
import { FAR_KIND, FINEST, LIGHT, makeWoods, MIDDLE_KIND, SHADOWS, SOFT, SORTS } from './woods.js';

/** How many meshes the far kinds have. Every one that is in use is a call to the graphics chip. */
const MESHES = { [MIDDLE_KIND]: 8, [FAR_KIND]: 6 };
/** What only throws shadows is seen by the lamp and not by the camera. The same number as in real/shadows.js. */
const SHADOW_LAYER = 2;
/** Meters from your way to a trunk that still notices you. */
const REACH = 3.2;

/** A flat card or a triangle for BUNCH trees: how far to the side, how high, and which tree of the bunch. */
function flat(corners) {
  const points = [];
  for (let n = 0; n < BUNCH; n++) for (const [x, y] of corners) points.push(x, y, n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return g;
}

/** `plant` is only for trying things out: other trees than those of the mountain. */
export function makeForest(scene, plant) {
  const woods = makeWoods(plant);
  const group = new THREE.Group();
  group.name = 'forest';
  const far = [];
  const near = [];
  const things = [];
  const stretches = new Uint32Array(32);
  const view = new THREE.Matrix4();
  const sides = new THREE.Frustum();
  let life = null;
  let floor = null;
  let places = null;
  let slots = null;
  let habits = null;
  let fast = 0; // m/s, how fast the skier goes
  let state = 0; // 0 nothing built yet, 1 being built, 2 ready
  let files = null;

  function mesh(shape, look, order) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(shape.index);
    for (const name in shape.attributes) geometry.setAttribute(name, shape.attributes[name]);
    geometry.instanceCount = 1;
    const m = new THREE.Mesh(geometry, look);
    m.userData.from = 0;
    m.userData.to = 1;
    m.frustumCulled = false; // woods.js has already looked
    m.matrixAutoUpdate = false;
    m.renderOrder = order; // what stands in front first: what is behind it is then skipped
    group.add(m);
    return m;
  }

  function onlyShadow(m) {
    m.castShadow = true;
    m.layers.set(SHADOW_LAYER);
  }

  const fetchAll = () => Promise.all([
    model('spruces'), model('floor'), picture('spruce_sheet'), picture('spruce_shape', { seen: false }),
    picture('spruce_sky', { seen: false, repeat: false }), picture('spruce_sun', { seen: false, repeat: false }), numbers('spruce_far'),
  ]);

  async function build() {
    const [{ parts }, { parts: bits }, color, shape, sky, sun, tones] = await files;
    const list = (a, size, kind) => {
      const buffer = new THREE.StorageBufferAttribute(a, size);
      return [buffer, storage(buffer, kind).toReadOnly()];
    };
    const [, trees] = list(woods.trees, 4, 'vec4');
    const [habitsBuffer, habitsNode] = list(woods.habits, 2, 'uvec2');
    const [slotsBuffer, slotsNode] = list(woods.slots, 4, 'vec4');
    slots = slotsBuffer;
    habits = habitsBuffer;
    life = makeLife(woods, (tree) => {
      habits.addUpdateRange(tree * 2 + 1, 1);
      habits.needsUpdate = true;
    });
    const box = await sixSides(scene.environmentIntensity);
    const lists = { trees, habits: habitsNode, slots: slotsNode, box };
    const sheets = { color: texture(color), shape: texture(shape), size: 2048 };
    const looks = [0, 1, 2].map((kind) => nearLook(lists, sheets, kind));
    for (let sort = 0; sort < SORTS; sort++) {
      // Two copies of each tree come from Blender: the fine one, then the light one.
      for (const level of [FINEST, LIGHT, SHADOWS]) {
        const m = mesh(parts[sort * 2 + (level === FINEST ? 0 : 1)].geometry, looks[level], 4 - level);
        if (level === SHADOWS) onlyShadow(m);
        near.push({ mesh: m, draw: level * SORTS + sort });
      }
    }
    const soft = mesh(parts[SORTS * 2].geometry, nearLook(lists, sheets, -1), 4);
    onlyShadow(soft);
    near.push({ mesh: soft, draw: SOFT });
    scene.traverse((o) => o.isDirectionalLight && o.shadow.camera.layers.enable(SHADOW_LAYER));
    floor = makeFloor(woods);
    const [placesBuffer, placesNode] = list(floor.slots, 4, 'vec4');
    places = placesBuffer;
    const lie = { places: placesNode, box };
    const solid = floorLook(lie, sheets);
    const fades = { [WELL]: driftLook(lie, sheets, true), [DRIFT]: driftLook(lie, sheets, false) };
    for (let what = 0; what < THINGS; what++) {
      // Soft snow goes on the ground before anything else you can look through.
      const m = mesh(bits[what].geometry, fades[what] ?? solid, fades[what] ? -5 : 3.5);
      m.userData.seen = SEEN[what];
      things.push(m);
    }
    const card = flat([[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]);
    const spike = flat([[-1, 0.05], [1, 0.05], [0, 1]]);
    const kinds = [[MIDDLE_KIND, card, pictureLook(lists, { sky: texture(sky), sun: texture(sun), size: new THREE.Vector2(2048, 1920) })], [FAR_KIND, spike, farLook(lists, tones)]];
    for (const [kind, geometry, look] of kinds) {
      far.push({ kind, meshes: Array.from({ length: MESHES[kind] }, () => mesh(geometry, look, 4 + kind)) });
    }
    state = 2;
  }

  /** Plant for about this many milliseconds, behind the opening photo. True when every tree stands. */
  function grow(ms) {
    files ??= fetchAll();
    if (!woods.ready && !woods.plant(ms)) return false;
    if (state === 0) {
      state = 1;
      build().catch((e) => {
        console.error(e);
        state = 2; // better a mountain without trees than none at all
      });
    }
    return state === 2;
  }

  /** The air you push aside makes the tips of a tree tremble, the more the closer and the faster you are. */
  const stir = (tree, close) => life.pass(tree, close * Math.min(1, fast / 18) * 0.8);

  /** Show what this camera sees. `now` is the skier, whose trees throw shadows, or null. */
  function update(now, camera, dt = 0) {
    if (!group.visible || state < 2 || !life) return;
    const eye = shown.eye.value.setFromMatrixPosition(camera.matrixWorld);
    sides.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    woods.look(eye, sides.planes);
    woods.models(eye, sides.planes, now ? now.p : null);
    shown.follows.value = now ? 1 : 0;
    if (now) shown.skier.value.copy(now.p);
    else shown.skier.value.set(1e6, 0, 1e6);
    shown.near.value = woods.near;
    shown.fine.value = woods.fine;
    shown.sharp.value = woods.sharp;
    if (now && dt > 0) {
      fast = Math.hypot(now.v.x, now.v.z);
      if (fast > 3) woods.passing(now.p, REACH, stir);
    }
    life.update(dt);
    life.write(woods.slots, woods.used);
    slots.needsUpdate = true;
    for (let k = 0; k < near.length; k++) {
      const { mesh: m, draw } = near[k];
      const n = woods.many[draw];
      m.visible = n > 0;
      m.userData.from = woods.from[draw];
      m.geometry.instanceCount = Math.max(1, n);
    }
    floor.update(eye, sides.planes);
    places.needsUpdate = true;
    for (let k = 0; k < THINGS; k++) {
      things[k].visible = floor.many[k] > 0;
      things[k].userData.from = floor.from[k];
      things[k].geometry.instanceCount = Math.max(1, floor.many[k]);
    }
    for (let k = 0; k < far.length; k++) {
      const { kind, meshes } = far[k];
      const n = woods.stretches(kind, meshes.length, stretches);
      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i];
        m.visible = i < n;
        if (i >= n) continue;
        const a = (m.userData.from = stretches[i * 2]);
        const b = (m.userData.to = stretches[i * 2 + 1]);
        m.geometry.instanceCount = Math.ceil((b - a) / BUNCH);
      }
    }
  }

  /** What happened to the skier (play.js). */
  function tell(type, x, y, z, now) {
    if (!life) return;
    if (type === 'brush') life.brush(x, z, now?.v?.x ?? 0, now?.v?.z ?? 0);
    else if (type === 'place') life.again();
  }

  scene.add(group);
  return Object.assign(group, { group, grow, update, tell, woods });
}
