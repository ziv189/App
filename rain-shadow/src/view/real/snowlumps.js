// Broken snow that lies around: blocks and crumbs at the foot of Pour's kicker, where Blender let them fall (art/snow_lumps.py),
// the same under the walls of every other jump, and the clods a groomer rolls off the edge of its runs.
//
// There are twelve shapes: three for large blocks, three for small ones and six for crumbs. Each of the three sizes is one
// thing to draw, and a piece says itself which of the shapes it has. They lie sorted by squares of 16 m. Each time the eye has moved a few meters, the numbers of those pieces
// that are large enough to be seen from there are written into a short list, and only they are drawn.

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cross, distance, instanceIndex, length, normalLocal, smoothstep, storage, uniform, varyingProperty, vertexIndex,
} from 'three/tsl';
import * as Pour from '../../sim/pour.js';
import { groomed, shaping } from '../../sim/land/mountain.js';
import * as W from '../../sim/world.js';
import { model } from './files.js';
import { lumpLook } from './snow.js';
import { aroundJump, jumps } from './snowwalls.js';

const SEEN = 300; // a piece is drawn up to this many times its own size away. Before that it gets smaller, so nothing pops
const EDGE = 11; // clods for each meter along each edge of the run
const FEWER = 4; // and along those of other runs, in this part of the mountain:
const NEAR = { x0: -1000, x1: 120, z0: -260, z1: 560 };
const DARK = 0.065; // pieces larger than this keep the light of the sky from the snow under them
const PER = 8; // numbers for each piece: place and size, and how it is turned
/** The first shape of each size, and how many there are. The last one is only for shadows: nobody can tell a block by its shadow. */
const SIZES = [[0, 3], [3, 3], [6, 6], [6, 6, true]];
const UNSEEN = 3; // no camera looks at this layer. The shadow map has its own (shadows.js)
const SHADED = 38; // meters: further away there is no shadow map
const SQUARE = 16; // meters
const ROOM = 4096; // pieces of one shape that can be drawn at once
const MOVED = 2.5; // so many meters the eye moves until the list is made again

/** The same numbers every time, 0 to 1. */
function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const turned = (r) => {
  const [a, b, c] = [r() * 6.283, r() * 2 - 1, r() * 6.283];
  return [Math.sqrt(1 - b * b) * Math.cos(c) * Math.sin(a / 2), b * Math.sin(a / 2), Math.sqrt(1 - b * b) * Math.sin(c) * Math.sin(a / 2), Math.cos(a / 2)];
};

/** Clods along both edges of the run, where the blade of the groomer ends. [kind, x, y, z, turn as four numbers, size] */
function alongTheRun(shape) {
  const r = dice(1951);
  const list = [];
  const end = Pour.LIP.s + 150;
  for (let s = 6; s < end; s += 1 / EDGE) {
    for (const side of [-1, 1]) {
      // They come in heaps, where the blade was full.
      const full = Math.max(0, Math.sin(s * 0.9 + side) + Math.sin(s * 0.37 + 2 * side) * 0.8 + 0.25);
      if (r() > 0.25 + full * 0.5) continue;
      const t = Pour.center(s) + side * (Pour.GROOMED_HALF + 0.85 + (r() + r() - 1) * 0.5);
      const size = 0.026 + 0.2 * r() ** 4;
      list.push([shape(size, r), -s, W.height(-s, -t) + size * 0.16, -t, ...turned(r), size]);
    }
  }
  return list;
}

/** And along every other groomed run close to the jumps, on the windrow that snowways.js draws there. */
function alongTheWays(shape) {
  const r = dice(77);
  const list = [];
  for (const { way, x0, x1, z0, z1 } of shaping) {
    if (!way || x1 < NEAR.x0 || x0 > NEAR.x1 || z1 < NEAR.z0 || z0 > NEAR.z1) continue;
    const c = way.curve;
    const long = c ? c.length : way.long;
    for (let s = 0; s < long; s += 1 / FEWER) {
      for (const side of [-1, 1]) {
        const full = Math.max(0, Math.sin(s * 0.9 + side) + Math.sin(s * 0.37 + 2 * side) * 0.8 + 0.25);
        if (r() > 0.2 + full * 0.55) continue;
        const t = side * (way.half + 0.45 + (r() + r() - 1) * 0.55);
        let x;
        let z;
        if (c) {
          const i = Math.min(c.count - 1, Math.round(s / c.step));
          const off = s - c.s[i];
          x = c.x[i] + c.fx[i] * off - c.fz[i] * t;
          z = c.z[i] + c.fz[i] * off + c.fx[i] * t;
        } else [x, z] = [way.frame.px(s, t), way.frame.pz(s, t)];
        if (Math.abs(groomed(x, z) + 0.45) > 0.8) continue; // here another run goes on
        const size = 0.03 + 0.2 * r() ** 4;
        list.push([shape(size, r), x, W.height(x, z) + size * 0.16, z, ...turned(r), size]);
      }
    }
  }
  return list;
}

/** Under the walls: most of it close to them, and the higher the wall, the larger the blocks and the further they rolled. */
function underTheWalls(shape) {
  const r = dice(4711);
  const list = [];
  const g = W.makeSample();
  for (const p of jumps()) {
    for (const side of [-1, 1]) {
      const { places } = aroundJump(p, side, 0.5);
      for (const q of places) {
        if (q.high < 0.3) continue;
        const much = Math.min(1, q.high / 1.6);
        const heap = 0.35 + 1.1 * Math.max(0, Math.sin(q.d * 0.8 + p.lip.x + side) * 0.7 + Math.sin(q.d * 0.31 + p.lip.z) * 0.5);
        const many = Math.round((3 + 6.5 * much) * heap * (0.6 + 0.8 * r()));
        for (let n = 0; n < many; n++) {
          const size = 0.03 + (0.16 + 0.24 * much) * r() ** 5;
          const far = 0.1 + (0.35 + 0.9 * much) * r() ** 1.7 + size * 0.5 + (r() < 0.04 ? r() * 2 : 0);
          const along = (r() - 0.5) * 0.6;
          const x = q.foot.x + q.nx * far - q.nz * along;
          const z = q.foot.z + q.nz * far + q.nx * along;
          W.sample(x, z, g);
          if (g.ny < 0.72) continue;
          const loose = 0.1 * much * Math.max(0, 1 - far / 0.7); // it lies on the slope of snow at the foot
          list.push([shape(size, r), x, g.y + loose + size * (0.1 + 0.2 * r()), z, ...turned(r), size]);
        }
      }
    }
  }
  return list;
}

export function makeLumps(group) {
  const eye = uniform(new THREE.Vector3());
  const kinds = []; // for each shape: its mesh, and the numbers of the pieces that are drawn with it
  let list = new Float32Array(0); // all pieces
  let shapeOf = new Uint8Array(0);
  let squares = new Float32Array(0);
  const last = new THREE.Vector3(1e9, 0, 0); // where the eye was when those lists were made

  async function load() {
    const { parts, extra } = await model('snow_lumps');
    const shape = (size, r) => (size > extra.large ? Math.floor(r() * 3) : size > 0.075 ? 3 + Math.floor(r() * 3) : 6 + Math.floor(r() * (parts.length - 6)));
    const all = [...extra.spots, ...alongTheRun(shape), ...underTheWalls(shape), ...alongTheWays(shape)];
    darken(all, extra.spots.length);
    const square = (l) => Math.floor(l[1] / SQUARE) * 4096 + Math.floor(l[3] / SQUARE);
    // Square by square, and in each the large ones first: behind the first one that is too small for the eye come only smaller ones.
    all.sort((a, b) => square(a) - square(b) || b[8] - a[8]);
    list = new Float32Array(all.length * PER);
    shapeOf = Uint8Array.from(all, (l) => l[0]);
    all.forEach(([, x, y, z, qx, qy, qz, qw, size], i) => list.set([x, y, z, size, qx, qy, qz, qw], i * PER));
    const starts = []; // where each square begins, its middle and how high it lies
    all.forEach((l, i) => {
      if (i && square(all[i - 1]) === square(l)) return;
      starts.push(i, (Math.floor(l[1] / SQUARE) + 0.5) * SQUARE, l[2], (Math.floor(l[3] / SQUARE) + 0.5) * SQUARE);
    });
    squares = Float32Array.from(starts);
    const pieces = storage(new THREE.StorageBufferAttribute(list, 4), 'vec4', list.length / 4).toReadOnly();
    for (const [first, many, dark] of SIZES) {
      const own = Array.from({ length: many }, (_, i) => parts.find((p) => p.material === `lump${first + i}`).geometry);
      const corners = Math.max(...own.map((g) => g.index.count));
      const points = new Float32Array(corners * many * 8); // for every corner of every triangle: where it is, and which way it faces
      own.forEach((g, n) => {
        for (let i = 0; i < corners; i++) {
          const v = g.index.array[i < g.index.count ? i : 0];
          for (let k = 0; k < 3; k++) {
            points[(n * corners + i) * 8 + k] = g.attributes.position.array[v * 3 + k];
            points[(n * corners + i) * 8 + 4 + k] = g.attributes.normal.array[v * 4 + k] / 127;
          }
        }
      });
      const shown = new THREE.StorageBufferAttribute(new Uint32Array(ROOM), 1);
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners * 3), 3)); // only says how many corners there are
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(corners * 4), 4, true));
      g.instanceCount = 1;
      const shapes = storage(new THREE.StorageBufferAttribute(points, 4), 'vec4', points.length / 4).toReadOnly();
      const mesh = new THREE.Mesh(g, pieceLook(pieces, shapes, corners, shown, eye));
      mesh.name = 'lumps';
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      mesh.castShadow = Boolean(dark);
      mesh.receiveShadow = !dark;
      if (dark) mesh.layers.set(UNSEEN);
      group.add(mesh);
      kinds.push({ mesh, shown, part: { start: 0, count: 0 }, many: 0 });
    }
  }

  /** Little light gets under a block. So every one of them lies on a soft dark spot, all in one thing to draw. */
  function darken(list, own) {
    const place = [];
    const spot = [];
    const index = [];
    const g = W.makeSample();
    for (let n = 0; n < list.length; n++) {
      const [, x, , z, , , , , size] = list[n];
      if (size < (n < own ? DARK : DARK * 3)) continue;
      W.sample(x, z, g);
      if (g.ny < 0.6) continue; // on the slope at the foot of a wall it has nothing even to lie on
      const c = place.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const [px, pz] = [x + a * size, z + b * size];
        place.push(px, g.y + 0.014 - ((px - x) * g.nx + (pz - z) * g.nz) / g.ny, pz);
        spot.push(a, b);
      }
      index.push(c, c + 2, c + 1, c + 1, c + 2, c + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
    geometry.setAttribute('spot', new THREE.Float32BufferAttribute(spot, 2));
    geometry.setIndex(index);
    const look = new THREE.MeshBasicNodeMaterial({ color: 0x0b1626, depthWrite: false, fog: false });
    look.opacityNode = smoothstep(1, 0.15, length(attribute('spot', 'vec2'))).pow(1.6).mul(0.62);
    look.transparent = false; // in the queue of solid things, straight after the ground
    look.blending = THREE.CustomBlending;
    look.blendSrc = THREE.SrcAlphaFactor;
    look.blendDst = THREE.OneMinusSrcAlphaFactor;
    look.blendSrcAlpha = THREE.ZeroFactor;
    look.blendDstAlpha = THREE.OneFactor;
    look.polygonOffset = true;
    look.polygonOffsetFactor = -2;
    look.polygonOffsetUnits = -8;
    const mesh = new THREE.Mesh(geometry, look);
    mesh.name = 'under lumps';
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = -1.2;
    group.add(mesh);
  }

  /** Only what is large enough to be seen from here is drawn. */
  function update({ x, y, z }) {
    eye.value.set(x, y, z);
    if ((x - last.x) ** 2 + (y - last.y) ** 2 + (z - last.z) ** 2 < MOVED * MOVED || kinds.length === 0) return;
    last.set(x, y, z);
    for (let i = 0; i < kinds.length; i++) kinds[i].many = 0;
    for (let q = 0; q < squares.length; q += 4) {
      const to = q + 4 < squares.length ? squares[q + 4] : list.length / PER;
      const off = Math.max(0, Math.hypot(squares[q + 1] - x, squares[q + 2] - y, squares[q + 3] - z) - SQUARE - MOVED);
      for (let j = squares[q]; j < to && list[j * PER + 3] * SEEN > off; j++) {
        // From far away a block looks like a crumb, which has a fifth of the triangles.
        const far = Math.hypot(list[j * PER] - x, list[j * PER + 1] - y, list[j * PER + 2] - z) / list[j * PER + 3];
        const own = shapeOf[j];
        const shape = own < 6 && far > 90 ? 6 + (j % 6) : own < 3 && far > 45 ? own + 3 : own;
        const k = kinds[shape < 3 ? 0 : shape < 6 ? 1 : 2];
        if (far < SEEN + 40 && k.many < ROOM) k.shown.array[k.many++] = j * 8 + (shape < 6 ? shape % 3 : shape - 6);
        const d = kinds[3];
        if (own < 6 && far * list[j * PER + 3] < SHADED && d.many < ROOM) d.shown.array[d.many++] = j * 8 + (j % 6);
      }
    }
    for (let i = 0; i < kinds.length; i++) {
      const k = kinds[i];
      k.mesh.geometry.instanceCount = k.many;
      k.mesh.visible = k.many > 0;
      if (k.many === 0) continue;
      k.part.count = k.many;
      if (k.shown.updateRanges.length === 0) k.shown.updateRanges.push(k.part); // three empties it when everything was sent
      k.shown.needsUpdate = true;
    }
  }

  return { load, update };
}

function pieceLook(pieces, shapes, corners, shown, eye) {
  const numbers = storage(shown, 'uint', shown.count).toReadOnly();
  const size = varyingProperty('float', 'vSize');
  const look = lumpLook(size);
  look.positionNode = Fn(() => {
    const number = numbers.element(instanceIndex).toVar();
    const i = number.shiftRight(3).mul(2).toVar();
    const corner = number.bitAnd(7).mul(corners).add(vertexIndex).mul(2).toVar();
    const at = pieces.element(i).toVar();
    const q = pieces.element(i.add(1)).toVar();
    const turned = (v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
    const left = smoothstep(SEEN, SEEN * 0.8, distance(at.xyz, eye).div(at.w)); // what is left of it at this distance
    size.assign(at.w);
    normalLocal.assign(turned(shapes.element(corner.add(1)).xyz));
    return turned(shapes.element(corner).xyz.mul(at.w.mul(left))).add(at.xyz);
  })();
  return look;
}
