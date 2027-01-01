// Broken snow that lies around: blocks and crumbs at the foot of Pour's kicker, where Blender let them fall (art/snow_lumps.py),
// and the clods a groomer rolls off the edge of its run.
//
// There are twelve shapes: three for large blocks, three for small ones and six for crumbs. All pieces of one shape are one
// thing to draw. They are sorted along the run, so each frame only says from which one on and how many: what is too far away
// to be seen is left out, and nothing has to be sent.

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cross, distance, instanceIndex, length, normalGeometry, normalLocal, positionGeometry, smoothstep, storage, uint, uniform,
  varyingProperty,
} from 'three/tsl';
import * as Pour from '../../sim/pour.js';
import * as W from '../../sim/world.js';
import { model } from './files.js';
import { lumpLook } from './snow.js';

const SEEN = 340; // a piece is drawn up to this many times its own size away. Before that it gets smaller, so nothing pops
const EDGE = 11; // clods for each meter along each edge of the run
const DARK = 0.065; // pieces larger than this keep the light of the sky from the snow under them
const PER = 8; // numbers for each piece: place and size, and how it is turned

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

/** Clods along both edges of the run, where the blade of the groomer ends. [kind, x, y, z, turn as four numbers, size] */
function alongTheRun(large, kinds) {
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
      const at = (s_, t_) => W.height(-s_, -t_);
      const y = at(s, t) + size * 0.16;
      const [a, b, c] = [r() * 6.283, r() * 2 - 1, r() * 6.283];
      const q = [Math.sqrt(1 - b * b) * Math.cos(c) * Math.sin(a / 2), b * Math.sin(a / 2), Math.sqrt(1 - b * b) * Math.sin(c) * Math.sin(a / 2), Math.cos(a / 2)];
      list.push([size > large ? Math.floor(r() * 3) : size > 0.075 ? 3 + Math.floor(r() * 3) : 6 + Math.floor(r() * (kinds - 6)), -s, y, -t, ...q, size]);
    }
  }
  return list;
}

export function makeLumps(group) {
  const eye = uniform(new THREE.Vector3());
  const kinds = []; // for each shape: its mesh, where its pieces are along x, and the first one drawn

  async function load() {
    const { parts, extra } = await model('snow_lumps');
    const all = [...extra.spots, ...alongTheRun(extra.large, parts.length)];
    darken(all);
    for (let kind = 0; kind < parts.length; kind++) {
      const part = parts.find((p) => p.material === `lump${kind}`);
      const mine = all.filter((l) => l[0] === kind).sort((a, b) => a[1] - b[1]);
      const list = new Float32Array(mine.length * PER);
      mine.forEach(([, x, y, z, qx, qy, qz, qw, size], i) => list.set([x, y, z, size, qx, qy, qz, qw], i * PER));
      const g = new THREE.InstancedBufferGeometry();
      g.index = part.geometry.index;
      for (const name of ['position', 'normal']) g.setAttribute(name, part.geometry.attributes[name]);
      g.instanceCount = 1;
      const first = uniform(0, 'uint');
      const mesh = new THREE.Mesh(g, pieceLook(list, first, eye));
      mesh.name = 'lumps';
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = kind < extra.blocks; // crumbs are finer than the shadow map
      mesh.receiveShadow = true;
      group.add(mesh);
      kinds.push({ mesh, first, along: Float32Array.from(mine, (l) => l[1]), far: SEEN * mine.reduce((most, l) => Math.max(most, l[8]), 0) });
    }
  }

  /** Little light gets under a block. So every one of them lies on a soft dark spot, all in one thing to draw. */
  function darken(list) {
    const place = [];
    const spot = [];
    const index = [];
    const g = W.makeSample();
    for (const [, x, , z, , , , , size] of list) {
      if (size < DARK) continue;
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

  /** How many pieces lie further down the run than x. */
  function before(along, x) {
    let [a, b] = [0, along.length];
    while (a < b) {
      const m = (a + b) >> 1;
      if (along[m] < x) a = m + 1;
      else b = m;
    }
    return a;
  }

  /** Only what is close enough to this place is drawn. */
  function update({ x, y, z }) {
    eye.value.set(x, y, z);
    const near = Math.abs(z) < 200 && Math.abs(y - W.POUR.lipY) < 200;
    for (let i = 0; i < kinds.length; i++) {
      const k = kinds[i];
      const from = near ? before(k.along, x - k.far) : 0;
      const many = near ? before(k.along, x + k.far) - from : 0;
      k.first.value = from;
      k.mesh.geometry.instanceCount = many;
      k.mesh.visible = many > 0;
    }
  }

  return { load, update };
}

function pieceLook(list, first, eye) {
  const pieces = storage(new THREE.StorageBufferAttribute(list, 4), 'vec4', list.length / 4).toReadOnly();
  const size = varyingProperty('float', 'vSize');
  const look = lumpLook(size);
  look.positionNode = Fn(() => {
    const i = uint(instanceIndex).add(first).mul(2).toVar();
    const at = pieces.element(i).toVar();
    const q = pieces.element(i.add(1)).toVar();
    const turned = (v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
    const left = smoothstep(SEEN, SEEN * 0.8, distance(at.xyz, eye).div(at.w)); // what is left of it at this distance
    size.assign(at.w);
    normalLocal.assign(turned(normalGeometry));
    return turned(positionGeometry.mul(at.w.mul(left))).add(at.xyz);
  })();
  return look;
}
