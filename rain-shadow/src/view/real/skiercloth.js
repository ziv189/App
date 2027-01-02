// The clothes on their way from the skeleton to the screen, all of it on the graphics chip. Every picture each point of the
// cloth is worked out once: the shape it had in Blender, mixed from three poses, and carried by up to four bones. Shadows
// and the picture itself only look up where it is.

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cross, float, instanceIndex, mat4, normalize, storage, transformNormalToView, uniform, unpackUnorm4x8, uint, uvec4, varying, vec3, vec4, vertexIndex,
} from 'three/tsl';

import { makeBoots } from './skierboots.js';
import { makeFlow } from './skierflow.js';
import { makeSmooth } from './skiersmooth.js';

const WIDE = 64; // points the chip does in one go

const words = (list, type, size) => storage(new THREE.StorageBufferAttribute(list, size), type).toReadOnly();

/** `bones` is the list of matrices that the pose fills, sixteen numbers each. */
export function makeCloth(c, bones) {
  const n = c.points;
  const carry = new THREE.StorageBufferAttribute(new Float32Array(bones.length), 4);
  const bone = storage(carry, 'vec4').toReadOnly();
  const place = words(c.place, 'vec4', 4);
  const hold = words(c.hold, 'uint', 1);
  const share = words(c.share, 'uint', 1);
  const part = words(c.part, 'uint', 1);
  const posed = new THREE.StorageBufferAttribute(new Float32Array(n * 4), 4);
  const aim = storage(posed, 'vec4'); // where the pose alone puts the points
  const places = new THREE.StorageBufferAttribute(new Float32Array(n * 4), 4);
  const at = storage(places, 'vec4'); // where the points are, written here and read by everything that draws

  // How far each part of the body is on its way into a pose: left leg, right leg, left arm, right arm, and the trunk.
  const limbs = { deep: uniform(new THREE.Vector4()), long: uniform(new THREE.Vector4()) };
  const trunk = { deep: uniform(0), long: uniform(0) };

  /** One point of one of the three shapes, carried by its bones. */
  const carried = (i) => {
    const p = place.element(i).xyz.toVar();
    const ids = hold.element(i).toVar();
    const w = unpackUnorm4x8(share.element(i)).toVar();
    const out = vec3(0).toVar();
    for (const [k, axis] of ['x', 'y', 'z', 'w'].entries()) {
      const b = ids.shiftRight(uint(k * 8)).bitAnd(uint(255)).mul(uint(4)).toVar();
      const m = bone.element(b).xyz.mul(p.x)
        .add(bone.element(b.add(uint(1))).xyz.mul(p.y))
        .add(bone.element(b.add(uint(2))).xyz.mul(p.z))
        .add(bone.element(b.add(uint(3))).xyz);
      out.addAssign(m.mul(w[axis]));
    }
    return out;
  };

  const shape = Fn(() => {
    const i = instanceIndex;
    const of = unpackUnorm4x8(part.element(i)).toVar();
    const rest = of.x.add(of.y).add(of.z).add(of.w).oneMinus().max(0).toVar();
    const deep = of.dot(limbs.deep).add(rest.mul(trunk.deep)).toVar();
    const long = of.dot(limbs.long).add(rest.mul(trunk.long)).toVar();
    const all = deep.add(long).max(1).toVar();
    const out = carried(i).mul(deep.add(long).oneMinus().max(0)).toVar();
    out.addAssign(carried(i.add(uint(n))).mul(deep.div(all)));
    out.addAssign(carried(i.add(uint(2 * n))).mul(long.div(all)));
    aim.element(i).assign(vec4(out, 1));
  })().compute(n, [WIDE]);

  const still = storage(posed, 'vec4').toReadOnly();
  const flow = makeFlow(c, still);
  const boots = makeBoots();
  const spread = Fn(() => {
    const i = instanceIndex;
    const p = still.element(i).xyz.add(flow.offset(i)).toVar();
    boots.out(p, unpackUnorm4x8(part.element(i)).toVar());
    at.element(i).assign(vec4(p, 1));
  })().compute(n, [WIDE]);

  const geometry = new THREE.BufferGeometry();
  // Where the points are is looked up. Three.js still wants to see a list of places, as long as that of the corners.
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.corners * 3), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(c.uv, 2, true));
  const around = new Uint16Array(c.corners * 4);
  const sides = new Uint16Array(c.corners * 4);
  for (let i = 0; i < c.corners; i++) {
    around.set(c.around.subarray(c.point[i] * 4, c.point[i] * 4 + 4), i * 4);
    sides[i * 4] = c.point[i];
    sides[i * 4 + 1] = c.side[i * 2];
    sides[i * 4 + 2] = c.side[i * 2 + 1];
  }
  const parts = new Uint8Array(c.corners * 4);
  const from = new Uint8Array(c.part.buffer);
  for (let i = 0; i < c.corners; i++) parts.set(from.subarray(c.point[i] * 4, c.point[i] * 4 + 4), i * 4);
  geometry.setAttribute('around', new THREE.BufferAttribute(around, 4));
  geometry.setAttribute('sides', new THREE.BufferAttribute(sides, 4));
  geometry.setAttribute('part', new THREE.BufferAttribute(parts, 4, true));
  const ahead = new Uint8Array(c.corners * 4); // 255 in front, 0 behind: for snow that sticks to one side
  for (let i = 0; i < c.corners; i++) ahead[i * 4] = 255 * Math.min(1, Math.max(0, 0.5 - c.place[c.point[i] * 4 + 2] * 12));
  geometry.setAttribute('ahead', new THREE.BufferAttribute(ahead, 4, true));
  geometry.setIndex(new THREE.BufferAttribute(c.index, 1));

  const read = storage(places, 'vec4').toReadOnly();
  const where = (k) => read.element(k).xyz;
  const four = attribute('around', 'uvec4');
  const three = attribute('sides', 'uvec4');
  const position = Fn(() => where(three.x))();
  // Out of the cloth, and along it to the right: from the points next to this one, so it is right in every fold.
  const out = varying(Fn(() => normalize(cross(where(four.x).sub(where(four.y)), where(four.z).sub(where(four.w)))))(), 'clothOut');
  const along = varying(Fn(() => normalize(where(three.y).sub(where(three.z))))(), 'clothAlong');

  return {
    geometry, position, out, along, limbs, trunk,
    steps: [flow.before, shape, ...flow.steps, spread, ...makeSmooth(n, c.around, places)],
    places, posed,
    /** Hood behind the helmet on snow, over the head on sand (p.24). */
    hood(up) {
      const [down, rest] = c.draw; // triangles of the first hood, and where the second one begins
      if (up) geometry.setDrawRange(down * 3, Infinity);
      else geometry.setDrawRange(0, rest * 3);
    },
    still: false, // for the picture tools: only what the pose does
    update(shot, dt) {
      flow.update(shot, this.still ? 0 : dt);
      boots.update(bones);
      carry.array.set(bones);
      carry.needsUpdate = true;
    },
  };
}
