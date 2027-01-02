// The ground you see. The mountain itself is drawn in rings around you (rings.js). Everything with an edge, every ramp,
// wall, roof and dune, was worked out ahead of time and stands on top of it (nets.js, patches.js). Both read the same
// heights the skis ride on (p.20: "One height for everything").

import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { makeCover } from './cover.js';
import { FINER, netLook, ORIGIN, ringLook } from './look.js';
import { makeNets, netMesh } from './nets.js';
import { CELLS, HOLE, makeRings, RINGS, stepOf } from './rings.js';
import { loadSand } from './real/sand.js';
import { loadKicker } from './real/snowkicker.js';
import { makeLumps } from './real/snowlumps.js';
import { loadTiles } from './real/snowtiles.js';
import { makeMarks } from './real/snowmarks.js';
import { makeWalls } from './real/snowwalls.js';
import { drawWays } from './real/snowways.js';

const AWAY = 1e7; // nobody is there

export function makeGround(scene) {
  const group = new THREE.Group();
  group.name = 'ground';
  scene.add(group);

  const covers = [makeCover(), makeCover()];
  const rings = makeRings(covers);
  const { look, list, at, first, origin, middle } = ringLook(rings);
  const [around, inner] = ringShapes();
  const ringsSeen = [put(group, around, look), put(group, inner, look)];

  const nets = makeNets(covers);
  const skier = uniform(new THREE.Vector2(AWAY, AWAY));
  const netPaint = netLook(skier);
  const built = []; // one mesh for every square of nets
  const lumps = makeLumps(group);
  const walls = makeWalls(group);

  /** Work on everything that was built for about this many milliseconds. True when it stands. */
  function grow(ms) {
    const until = performance.now() + ms;
    if (!nets.work(until)) return false;
    for (const [key, heap] of nets.heaps) {
      if (heap.faces > 0) {
        const mesh = netMesh(heap, netPaint);
        group.add(mesh);
        built.push(mesh);
      }
      nets.heaps.delete(key);
      if (performance.now() > until) break;
    }
    if (nets.heaps.size > 0) return false;
    rings.forget(); // they can hide now under what stands on them
    return true;
  }

  const ranges = [];
  const tell = (start, count, n) => {
    const r = (ranges[n] ||= { start: 0, count: 0 });
    r.start = start;
    r.count = count;
    list.updateRanges.push(r);
  };

  /** Put the middle of all nets here, and leave out the finest `skip` of them. */
  function center(x, z, skip) {
    if (list.updateRanges.length === 0) rings.sent(); // three has emptied it, so the graphics chip has everything
    if (rings.go(x, z, skip)) {
      list.updateRanges.length = 0;
      rings.changed(tell);
      list.needsUpdate = true;
      for (let n = 0; n < RINGS; n++) {
        at[n + FINER].x = rings.at[n * 2];
        at[n + FINER].y = rings.at[n * 2 + 1];
      }
    }
    // The two finest nets have no numbers of their own, so they only have to know where they are (look.js).
    for (let n = 0; n < FINER; n++) {
      const step = stepOf(n - FINER);
      at[n].x = 2 * Math.round((x / step - CELLS / 2) / 2);
      at[n].y = 2 * Math.round((z / step - CELLS / 2) / 2);
    }
    const from = skip === 0 ? ground.coarser : skip + FINER;
    first.value = from;
    // Only the finest rings can show soft things themselves. Without them the nets have to stay.
    if (skip === 0) skier.value.set(x, z);
    else skier.value.set(AWAY, AWAY);
    around.instanceCount = RINGS + FINER - from;
    const ox = Math.round(x / ORIGIN) * ORIGIN;
    const oz = Math.round(z / ORIGIN) * ORIGIN;
    middle.value.set(x - ox, z - oz);
    if (ox === origin.value.x && oz === origin.value.y) return;
    origin.value.set(ox, oz);
    for (const mesh of ringsSeen) {
      mesh.matrix.makeTranslation(ox, 0, oz);
      mesh.updateMatrixWorld(true);
    }
  }

  const ground = {
    group,
    rings,
    grow,
    /** How many of the finest nets to leave out around the skier, to save time: 0 to FINER. */
    coarser: 0,
    /** Everything that was made in Blender and as pictures (art/snow*.py): what the snow looks like from close up. */
    load: () => Promise.all([loadTiles(), drawWays(), walls.load(), makeMarks(group).load(), loadKicker(group), lumps.load(), loadSand()]),
    /** Leave out what is too small to be seen from where this camera is. */
    update(camera) {
      const { x, y, z } = camera.position;
      for (let i = 0; i < built.length; i++) {
        const { ball, reach } = built[i].userData;
        built[i].visible = (ball.x - x) ** 2 + (ball.y - y) ** 2 + (ball.z - z) ** 2 < reach * reach;
      }
      lumps.update(camera.position);
      walls.update(camera.position);
    },
    /** While you ski: the finest net is always under your feet. */
    follow: (p) => center(p.x, p.z, 0),
    /** For a camera far above: `far` is how many meters it is from this place. Nobody sees centimeters from up there. */
    look: (x, z, far) => center(x, z, Math.min(6, Math.max(0, Math.round(Math.log2(far / 130))))),
  };
  return ground;
}

function put(group, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false; // it is all around you
  mesh.renderOrder = -2; // tracks go straight on top, before anything else
  group.add(mesh);
  return mesh;
}

/** One net as triangles, in two parts: the ring, which is drawn once for every net, and the middle of the finest one. */
function ringShapes() {
  const count = CELLS + 1;
  const position = new Float32Array(count * count * 3);
  const normal = new Int8Array(count * count * 4);
  for (let b = 0, k = 0; b < count; b++) {
    for (let a = 0; a < count; a++, k++) {
      position[k * 3] = a;
      position[k * 3 + 2] = b;
      normal[k * 4 + 1] = 127;
    }
  }
  const ring = [];
  const inside = [];
  // In blocks of 8 by 8, so that the chip has most corners still at hand when the next triangle needs them.
  for (let B = 0; B < CELLS; B += 8) {
    for (let A = 0; A < CELLS; A += 8) {
      for (let b = B; b < Math.min(CELLS, B + 8); b++) {
        for (let a = A; a < Math.min(CELLS, A + 8); a++) {
          const k = b * count + a;
          const hole = a >= HOLE[0] && a < HOLE[1] && b >= HOLE[0] && b < HOLE[1];
          // Always split the same way, or a net could not turn into the next coarser one without a crease.
          (hole ? inside : ring).push(k, k + count, k + count + 1, k, k + count + 1, k + 1);
        }
      }
    }
  }
  const points = new THREE.BufferAttribute(position, 3);
  const up = new THREE.BufferAttribute(normal, 4, true);
  return [ring, inside].map((index) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', points);
    g.setAttribute('normal', up);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1));
    g.instanceCount = 1;
    return g;
  });
}
