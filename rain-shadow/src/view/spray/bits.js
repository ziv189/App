// Where bits of snow and sand are kept (p.18). Each is written to the graphics chip once, at birth, and the chip works out
// where it has flown to from its age. So thousands of them cost the game nothing, and none can flicker.

import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';

/** What every bit in the air is measured by. One for everything that flies. */
export function makeAir() {
  return {
    clock: uniform(0), // seconds since the spray was cleared
    head: uniform(new THREE.Vector3()), // of the skier,
    knees: uniform(new THREE.Vector3()), // and the middle between their knees
    camera: uniform(new THREE.Vector3()), // how fast the camera goes, which is about as fast as the skier
  };
}

/** One flat shape for every bit: corners that go round, and where in `data` its numbers are, four by four. */
function flat(at, index, groups, data) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  groups.forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
  return g;
}

/** For what is many pixels wide: eight corners. A square's own corners are a sixth more to paint, and nothing is in them. */
export function round(groups, data) {
  const at = [];
  for (let a = 0.3927; a < 6.28; a += 0.7854) at.push(Math.cos(a) * 1.0824, Math.sin(a) * 1.0824, 0);
  return flat(at, [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7], groups, data);
}

/** The same, but its corners only say which one they are. */
export const counted = (groups, data) => flat(Array.from({ length: 24 }, (_, i) => (i % 3 === 0 ? i / 3 : 0)), [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7], groups, data);

/** For what is hardly wider than a pixel. */
export const square = (groups, data) => flat([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3], groups, data);

/**
 * Room for `size` bits of `wide` numbers each. Number 3 is when it was born and number 7 how long it lasts. They are used
 * one after the other, and one that is still in the air is never cut short.
 */
export function makeRing(size, wide) {
  const data = new Float32Array(size * wide);
  const buffer = new THREE.InstancedInterleavedBuffer(data, wide, 1);
  const a = { start: 0, count: 0 };
  const b = { start: 0, count: 0 };
  let next = 0;
  let fresh = 0; // how many three.js has yet to send
  let over = 0; // when the last one will be gone

  const ring = {
    data, buffer, size,
    shown: [], // everything that is drawn from this buffer

    /** Where in `data` the next bit may be written, or -1 if all places are taken. */
    take(now, life) {
      const o = next * wide;
      if (data[o + 3] + data[o + 7] > now) return -1;
      next = (next + 1) % size;
      fresh++;
      over = Math.max(over, now + life);
      return o;
    },

    begin() {
      if (buffer.updateRanges.length === 0) fresh = 0; // three.js empties it when all is sent
    },

    send(now) {
      const list = buffer.updateRanges;
      list.length = 0;
      if (fresh > 0) {
        const start = next - Math.min(fresh, size); // below 0 it began before the end of the ring
        a.start = Math.max(0, start) * wide;
        a.count = (next - Math.max(0, start)) * wide;
        b.start = (size + start) * wide;
        b.count = -start * wide;
        if (a.count > 0) list.push(a);
        if (start < 0) list.push(b);
        buffer.needsUpdate = true;
      }
      // What is not there costs nothing. Before the first run everything is drawn once anyway (stage.js), so it is ready.
      for (let i = 0; i < ring.shown.length; i++) ring.shown[i].visible = now < over;
    },

    clear() {
      data.fill(0);
      next = over = 0;
      fresh = size; // send all the zeros too, or old bits would wake up when the clock gets to them again
      ring.send(0);
    },

    /** Draws the ring: this shape and this material for every bit. */
    show(scene, g, material, order, name) {
      g.instanceCount = size;
      const mesh = new THREE.Mesh(g, material);
      mesh.visible = false;
      ring.shown.push(mesh);
      mesh.name = name;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = order;
      scene.add(mesh);
      return mesh;
    },
  };
  return ring;
}
