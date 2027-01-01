// Clods of snow: what a ski breaks loose (p.18: "lumps that tumble"). Five kinds, modelled in Blender (art/powder_clods.py).
// They bounce and roll on the real ground, so these few are moved here and not on the graphics chip. A hard hit breaks one
// in pieces, and where it stops it stays for a while, until it sinks into the snow.

import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, cross, dot, max, mix, normalWorld, positionGeometry, normalGeometry, positionWorld, smoothstep, transformNormalToView, uniform, vec3, vertexColor } from 'three/tsl';
import * as V from '../../sim/vec.js';
import * as W from '../../sim/world.js';
import { model } from '../real/files.js';
import { reaches } from '../real/light.js';
import { SUNLIT, TOWARD } from './light.js';

const KINDS = 5;
const EACH = 48;
const LUMPS = KINDS * EACH;
const BREAKS = 2.6; // m/s into the ground that a clod survives
const LIES = 7; // seconds, about
const ROUGH = 0.42; // a clod is no ball: it stays where the ground rises less than this, and runs on where it is steeper

export function makeLumps(scene, random) {
  const group = new THREE.Group();
  group.name = 'clods';
  scene.add(group);
  const color = uniform(new THREE.Color());
  const shapes = []; // for each kind: its instances, and the buffer with where they are
  const place = new Float32Array(LUMPS * 8); // x y z size, then an axis and how far it has turned about it. One kind after the other
  const motion = new Float32Array(LUMPS * 6); // speed, spin, size, seconds left
  const still = new Uint8Array(LUMPS); // 1 has come to rest
  const ground = W.makeSample();
  let next = 0;
  let left = 0; // seconds until the last one is gone

  /** Kinds take turns, so neighbors never look the same. */
  const index = (i) => (i % KINDS) * EACH + Math.floor(i / KINDS);

  function add(p, v, size) {
    const i = index(next);
    const m = i * 6;
    if (motion[m + 5] > 0) return;
    const o = i * 8;
    next = (next + 1) % LUMPS;
    const life = LIES * (0.5 + random());
    left = Math.max(left, life);
    motion[m] = v.x;
    motion[m + 1] = v.y;
    motion[m + 2] = v.z;
    motion[m + 3] = 4 + random() * 14;
    motion[m + 4] = size;
    motion[m + 5] = life;
    still[i] = 0;
    const a = random() * 6.28;
    const up = random() * 2 - 1;
    const flat = Math.sqrt(1 - up * up);
    place[o] = p.x;
    place[o + 1] = p.y;
    place[o + 2] = p.z;
    place[o + 3] = size;
    place[o + 4] = flat * Math.cos(a);
    place[o + 5] = up;
    place[o + 6] = flat * Math.sin(a);
    place[o + 7] = a;
  }

  const at = V.vec();
  const off = V.vec();

  /** `burst(p, size)` hears where one broke. */
  function move(dt, burst) {
    if (left <= 0) return;
    left -= dt;
    for (let i = 0, m = 0, o = 0; i < LUMPS; i++, m += 6, o += 8) {
      if (motion[m + 5] <= 0) continue;
      motion[m + 5] -= dt;
      const size = motion[m + 4];
      if (still[i] === 1) {
        // In the end it sinks into the snow. Nothing ever just disappears.
        if (motion[m + 5] < 0.8) place[o + 1] -= (size * 1.6 * dt) / 0.8;
        if (motion[m + 5] <= 0) place[o + 3] = 0;
        continue;
      }
      motion[m + 1] -= 9.81 * dt;
      place[o] += motion[m] * dt;
      place[o + 1] += motion[m + 1] * dt;
      place[o + 2] += motion[m + 2] * dt;
      place[o + 7] += motion[m + 3] * dt;
      W.sample(place[o], place[o + 2], ground);
      const deep = size * 0.55 - (place[o + 1] - ground.y) * ground.ny;
      if (deep > 0) {
        // A soft bounce, then it tumbles on until friction has it. On a steep face it follows you down the hill (p.48).
        place[o + 1] += deep / ground.ny;
        const into = Math.min(0, motion[m] * ground.nx + motion[m + 1] * ground.ny + motion[m + 2] * ground.nz);
        const hard = into < -1.2;
        const back = into * (hard ? 1.28 : 1);
        const was = Math.hypot(motion[m], motion[m + 1], motion[m + 2]);
        const slow = hard ? 0.66 : Math.max(0, 1 - (ROUGH * 9.81 * ground.ny * dt) / Math.max(was, 0.001)) * Math.exp(-dt * 0.8);
        motion[m] = (motion[m] - ground.nx * back) * slow;
        motion[m + 1] = (motion[m + 1] - ground.ny * back) * slow;
        motion[m + 2] = (motion[m + 2] - ground.nz * back) * slow;
        const fast = Math.hypot(motion[m], motion[m + 1], motion[m + 2]);
        motion[m + 3] = Math.min(22, fast / size);
        if (into < -BREAKS && size > 0.016) {
          const part = 0.45 + 0.2 * random();
          motion[m + 4] = place[o + 3] = size * part;
          V.set(at, place[o], place[o + 1], place[o + 2]);
          for (let n = 0; n < 2; n++) add(at, V.set(off, motion[m] + random() * 1.4 - 0.7, motion[m + 1] + random() * 0.8, motion[m + 2] + random() * 1.4 - 0.7), size * (0.3 + 0.3 * random()));
          burst(at, size);
        } else if (fast < 0.12 && Math.hypot(ground.nx, ground.nz) < ROUGH * ground.ny) {
          still[i] = 1;
          place[o + 1] -= size * 0.15; // it has made itself a small bed
        }
      }
      if (motion[m + 5] <= 0) place[o + 3] = 0;
    }
    send();
  }

  function send() {
    for (let k = 0; k < shapes.length; k++) {
      shapes[k].mesh.visible = left > 0;
      shapes[k].buffer.needsUpdate = true;
    }
  }

  function clear() {
    place.fill(0);
    motion.fill(0);
    next = left = 0;
    send();
  }

  async function load() {
    const { parts } = await model('clods');
    const material = look(color);
    parts.forEach((part, k) => {
      const geometry = new THREE.InstancedBufferGeometry().copy(part.geometry);
      const buffer = new THREE.InstancedInterleavedBuffer(place.subarray(k * EACH * 8, (k + 1) * EACH * 8), 8, 1);
      geometry.setAttribute('place', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
      geometry.setAttribute('spin', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
      geometry.instanceCount = EACH;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = part.material;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.visible = false;
      shapes.push({ mesh, buffer });
      group.add(mesh);
    });
  }

  return { add, move, clear, load, color, place, still };
}

function look(color) {
  const place = attribute('place', 'vec4');
  const spin = attribute('spin', 'vec4');
  const turn = (p) => {
    const c = spin.w.cos();
    const axis = spin.xyz;
    return p.mul(c).add(cross(axis, p).mul(spin.w.sin())).add(axis.mul(dot(axis, p)).mul(c.oneMinus()));
  };
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.94, metalness: 0 });
  const seen = vertexColor();
  m.colorNode = color.mul(mix(0.72, 1, seen.r));
  m.aoNode = seen.r;
  m.positionNode = Fn(() => {
    const near = smoothstep(0.6, 1.8, cameraPosition.distance(place.xyz)); // never on the lens
    return turn(positionGeometry.mul(place.w).mul(near)).mul(2).add(place.xyz);
  })();
  m.normalNode = transformNormalToView(turn(normalGeometry));
  // The low sun shines through where it is thin.
  const through = max(normalWorld.dot(TOWARD).negate().add(0.5), 0).mul(seen.g).mul(0.5);
  m.emissiveNode = color.mul(SUNLIT).mul(vec3(1, 0.85, 0.75)).mul(through).mul(reaches(positionWorld).x);
  return m;
}
