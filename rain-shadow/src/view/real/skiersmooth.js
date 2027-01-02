// Cloth in a deep fold. Behind a knee that is bent all the way, and where the jacket folds up over the lap, the points of the
// cloth come to lie across each other, and out of a crease stick splinters. So at the very end every point that is far off
// from where its four neighbors would have it, for how wide the net is there, is drawn to their middle. What only hangs in
// soft folds stays as it is. Along a hem only the two points beside it on the hem count, or it would shrink.

import * as THREE from 'three/webgpu';
import { Fn, float, instanceIndex, length, max, mix, select, smoothstep, storage, uint, vec4 } from 'three/tsl';

const ROUNDS = 2; // there and back
const WIDE = 64;
const FROM = 0.3; // so far off, in steps of the net, is still a fold
const TO = 0.6; // and this is a splinter

/** `around`: four neighbors for every point, as numbers of two bytes. `places` is where the points are, read and written. */
export function makeSmooth(n, around, places) {
  const other = new THREE.StorageBufferAttribute(new Float32Array(n * 4), 4);
  const beside = storage(new THREE.StorageBufferAttribute(new Uint32Array(around.buffer, around.byteOffset, n * 2), 2), 'uvec2').toReadOnly();

  const pass = (from, to) => {
    const read = storage(from, 'vec4').toReadOnly();
    const write = storage(to, 'vec4');
    return Fn(() => {
      const i = instanceIndex;
      const two = beside.element(i).toVar();
      const last = two.y.shiftRight(uint(16)).toVar();
      const four = [two.x.bitAnd(uint(0xffff)), two.x.shiftRight(uint(16)), two.y.bitAnd(uint(0xffff)), last].map((k) => read.element(k).xyz.toVar());
      const p = read.element(i).xyz.toVar();
      const hem = last.equal(i); // on the edge of a piece there is nobody on the fourth side
      const row = four[0].add(four[1]).mul(0.5);
      const middle = select(hem, row, row.add(four[2].add(four[3]).mul(0.5)).mul(0.5)).toVar();
      const step = four.reduce((sum, q) => sum.add(length(q.sub(p))), float(0)).div(select(hem, float(3), float(4)));
      const off = length(middle.sub(p)).div(max(step, 1e-4));
      write.element(i).assign(vec4(mix(p, middle, smoothstep(FROM, TO, off).mul(0.8)), 1));
    })().compute(n, [WIDE]);
  };

  const steps = [];
  for (let k = 0; k < ROUNDS; k++) steps.push(pass(places, other), pass(other, places));
  return steps;
}
