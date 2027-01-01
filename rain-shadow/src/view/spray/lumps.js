// Lumps bounce and roll on the real ground, so these few are moved here and not on the graphics chip.

import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, cross, dot, positionGeometry, smoothstep, uniform } from 'three/tsl';
import * as V from '../../sim/vec.js';
import * as W from '../../sim/world.js';

const LUMPS = 240;

export function makeLumps(scene, random) {
  const color = uniform(new THREE.Color());
  const geometry = new THREE.InstancedBufferGeometry().copy(stone());
  const place = new Float32Array(LUMPS * 8); // x y z size, then an axis and how far it has turned about it
  const motion = new Float32Array(LUMPS * 6); // speed, spin, size, seconds left
  const buffer = new THREE.InstancedInterleavedBuffer(place, 8, 1);
  geometry.setAttribute('place', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
  geometry.setAttribute('spin', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
  geometry.instanceCount = 1;
  const mesh = new THREE.Mesh(geometry, lumpLook(color));
  mesh.name = 'lumps';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  const ring = { next: 0, left: 0 }; // and seconds until the last lump has melted away
  const ground = W.makeSample();

  function add(p, v, size) {
    const m = ring.next * 6;
    if (motion[m + 5] > 0) return;
    const o = ring.next * 8;
    ring.next = (ring.next + 1) % LUMPS;
    const life = 1.6 + random() * 1.6;
    ring.left = Math.max(ring.left, life);
    motion[m] = v.x;
    motion[m + 1] = v.y;
    motion[m + 2] = v.z;
    motion[m + 3] = 4 + random() * 14;
    motion[m + 4] = size;
    motion[m + 5] = life;
    const a = random() * 6.28;
    const up = random() * 2 - 1;
    const flat = Math.sqrt(1 - up * up);
    place[o] = p.x;
    place[o + 1] = p.y;
    place[o + 2] = p.z;
    place[o + 4] = flat * Math.cos(a);
    place[o + 5] = up;
    place[o + 6] = flat * Math.sin(a);
    place[o + 7] = a;
  }

  function move(dt) {
    if (ring.left <= 0) return;
    ring.left -= dt;
    for (let m = 0, o = 0; m < motion.length; m += 6, o += 8) {
      if (motion[m + 5] <= 0) continue;
      motion[m + 5] -= dt;
      motion[m + 1] -= 9.81 * dt;
      place[o] += motion[m] * dt;
      place[o + 1] += motion[m + 1] * dt;
      place[o + 2] += motion[m + 2] * dt;
      place[o + 7] += motion[m + 3] * dt;
      const size = motion[m + 4];
      W.sample(place[o], place[o + 2], ground);
      const deep = size * 0.55 - (place[o + 1] - ground.y) * ground.ny;
      if (deep > 0) {
        // A soft bounce, then it rolls, and gives up where the ground is flat enough.
        place[o + 1] += deep / ground.ny;
        const into = Math.min(0, motion[m] * ground.nx + motion[m + 1] * ground.ny + motion[m + 2] * ground.nz);
        const hard = into < -1.2;
        const back = into * (hard ? 1.28 : 1);
        const slow = Math.exp(-dt * 2.2) * (hard ? 0.75 : 1);
        motion[m] = (motion[m] - ground.nx * back) * slow;
        motion[m + 1] = (motion[m + 1] - ground.ny * back) * slow;
        motion[m + 2] = (motion[m + 2] - ground.nz * back) * slow;
        motion[m + 3] = Math.min(22, Math.hypot(motion[m], motion[m + 1], motion[m + 2]) / size);
      }
      place[o + 3] = size * V.ramp(motion[m + 5], 0, 0.5);
    }
    geometry.instanceCount = ring.left > 0 ? LUMPS : 1;
    buffer.needsUpdate = true;
  }

  function clear() {
    place.fill(0);
    motion.fill(0);
    ring.next = ring.left = 0;
    buffer.needsUpdate = true;
    geometry.instanceCount = 1;
  }

  return { add, move, clear, color };
}

/** A small stone with corners, the same one for every lump. */
function stone() {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.78 + 0.34 * Math.abs(Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k);
  }
  g.deleteAttribute('uv');
  return g;
}

function lumpLook(color) {
  const place = attribute('place', 'vec4');
  const spin = attribute('spin', 'vec4');
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, flatShading: true });
  m.colorNode = color;
  m.positionNode = Fn(() => {
    const near = smoothstep(0.6, 1.8, cameraPosition.distance(place.xyz)); // never on the lens
    const p = positionGeometry.mul(place.w).mul(near);
    const c = spin.w.cos();
    const axis = spin.xyz;
    const turned = p.mul(c).add(cross(axis, p).mul(spin.w.sin())).add(axis.mul(dot(axis, p)).mul(c.oneMinus()));
    return turned.add(place.xyz);
  })();
  return m;
}
