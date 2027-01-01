// Dust and grains (p.18). Soft round dots, each written to the graphics chip once, at birth. The chip
// works out where it has flown to from its age. So a thousand of them cost the game nothing, and none
// can flicker.

import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import * as V from '../../sim/vec.js';
import * as W from '../../sim/world.js';
import { dotLook, lightOf, shadeLook } from './looks.js';

// With 240 lumps that is 4000 bits in all, never more.
const DUST = 780;
const GRAINS = 2980;

const WIDE = 16; // numbers that describe one bit

export function makeBits(scene, random) {
  const clock = uniform(0);
  const look = {
    clock,
    dust: uniform(new THREE.Color()),
    grain: uniform(new THREE.Color()),
    ground: uniform(new THREE.Color()),
    shade: uniform(0),
    drag: uniform(new THREE.Vector2(1, 1)), // of dust, of grains
    dustEnd: uniform(new THREE.Vector3()), // the speed the air brings each of them to in the end
    grainEnd: uniform(new THREE.Vector3()),
    skier: uniform(new THREE.Vector3()),
    camera: uniform(new THREE.Vector3()), // how fast the camera goes, which is about as fast as the skier
  };

  const data = new Float32Array((DUST + GRAINS) * WIDE);
  const buffer = new THREE.InstancedInterleavedBuffer(data, WIDE, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  const corners = []; // eight, because the corners of a square are a sixth more to draw, and nothing is in them
  for (let a = 0.3927; a < 6.28; a += 0.7854) corners.push(Math.cos(a) * 1.083, Math.sin(a) * 1.083, 0);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  ['born', 'thrown', 'shape', 'floor'].forEach((name, i) => {
    geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4));
  });
  const light = lightOf(scene);
  const show = (shape, material, order, name) => {
    shape.instanceCount = 1; // never 0, so the first real spray finds its material ready
    const mesh = new THREE.Mesh(shape, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = order;
    scene.add(mesh);
  };
  show(geometry, dotLook(look, light), 10, 'spray');
  const shade = new THREE.InstancedBufferGeometry().setIndex(geometry.index); // the same dust, seen by the sun
  for (const name in geometry.attributes) shade.setAttribute(name, geometry.attributes[name]);
  show(shade, shadeLook(look, light), 5, 'spray shade');

  // Two rings in one buffer, because dust outlives grains. `fresh` counts what three has yet to send.
  const part = () => ({ start: 0, count: 0 });
  const ring = (from, size) => ({ from, size, next: 0, fresh: 0, a: part(), b: part() });
  const rings = [ring(0, DUST), ring(DUST, GRAINS)];
  const last = { time: 0 }; // when the last bit in the air will be gone

  const bits = {
    air: null,

    /**
     * A new bit at p with speed v, `ago` seconds old already. It lands on the ground around `g`.
     * If every place is taken nothing happens: one that is flying is never cut short.
     */
    add(kind, p, v, size, more, solid, ago, g) {
      const r = rings[kind];
      const o = (r.from + r.next) * WIDE;
      if (data[o + 3] + data[o + 7] > clock.value) return;
      const { air } = bits;
      const sx = -g.nx / g.ny; // how the ground slopes
      const sz = -g.nz / g.ny;
      let life = air.life * (0.6 + 0.7 * random());
      let far = 1 / air.dustDrag; // seconds of its first speed that it gets in the end
      let into = 1;
      if (kind === 1) {
        // How long until it is down again, if the ground here went on for ever?
        const pull = 9.81 * g.ny;
        const up = v.x * g.nx + v.y * g.ny + v.z * g.nz;
        const high = Math.max(0, (p.y - g.y - sx * (p.x - g.x) - sz * (p.z - g.z)) * g.ny);
        into = Math.sqrt(Math.max(0.01, up * up + 2 * pull * high));
        life = Math.max(0.06, (up + into) / pull);
        far = (1 - Math.exp(-air.grainDrag * life)) / air.grainDrag;
      }
      // The real ground where it ends up, which past a lip is much further down.
      const x = v.x * far;
      const z = v.z * far;
      const floor = W.height(p.x + x, p.z + z);
      const flat = g.y + sx * (p.x + x - g.x) + sz * (p.z + z - g.z); // where it would have been
      if (kind === 1) life += V.clamp((flat - floor) / into, -life * 0.7, 1.5);
      data[o] = p.x;
      data[o + 1] = p.y;
      data[o + 2] = p.z;
      data[o + 3] = clock.value - ago;
      data[o + 4] = v.x;
      data[o + 5] = v.y;
      data[o + 6] = v.z;
      data[o + 7] = life;
      data[o + 8] = size;
      data[o + 9] = more;
      data[o + 10] = solid;
      data[o + 11] = kind;
      data[o + 12] = floor - sx * x - sz * z;
      data[o + 13] = sx;
      data[o + 14] = sz;
      data[o + 15] = random();
      r.next = (r.next + 1) % r.size;
      r.fresh++;
      last.time = Math.max(last.time, clock.value + life);
    },

    begin(s, dt) {
      clock.value += dt;
      if (buffer.updateRanges.length === 0) rings[0].fresh = rings[1].fresh = 0; // three empties it when all is sent
      look.camera.value.copy(s.v);
      look.skier.value.copy(s.p);
    },

    send() {
      const list = buffer.updateRanges;
      list.length = 0;
      for (let i = 0; i < 2; i++) {
        const r = rings[i];
        if (r.fresh === 0) continue;
        const start = r.next - Math.min(r.fresh, r.size); // below 0 it began before the end of the ring
        r.a.start = (r.from + Math.max(0, start)) * WIDE;
        r.a.count = (r.next - Math.max(0, start)) * WIDE;
        r.b.start = (r.from + r.size + start) * WIDE;
        r.b.count = -start * WIDE;
        if (r.a.count > 0) list.push(r.a);
        if (start < 0) list.push(r.b);
        buffer.needsUpdate = true;
      }
      const flying = clock.value < last.time;
      geometry.instanceCount = flying ? DUST + GRAINS : 1;
      shade.instanceCount = flying ? DUST : 1;
    },

    clear() {
      data.fill(0);
      clock.value = last.time = 0;
      for (const r of rings) {
        r.next = 0;
        r.fresh = r.size; // send all the zeros too, or old bits would wake up when the clock gets to them again
      }
      bits.send();
    },

    setAir(air) {
      bits.air = air;
      const [x, y, z] = air.wind;
      look.dust.value.setHex(air.dust);
      look.grain.value.setHex(air.grain);
      look.ground.value.setHex(air.ground);
      look.shade.value = air.shade;
      look.drag.value.set(air.dustDrag, air.grainDrag);
      look.dustEnd.value.set(x, y - air.dustFall, z);
      look.grainEnd.value.set(x * 0.3, -9.81 / air.grainDrag, z * 0.3);
    },
  };
  return bits;
}
