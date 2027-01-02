// The bones and the heart as they come out of the scan of a real body (art/chest.py, art/heart.py): corners packed tightly, and on the
// graphics chip they stay so. Only numbers in here. What it looks like is in heart.js.
//
// x to the right in the picture, y up, z toward whoever looks, in meters. (0, 0, 0) is the middle of the chambers of the heart.

import * as THREE from 'three/webgpu';
import { attribute, uniform } from 'three/tsl';
import { list } from '../real/loose.js';

/** Threes become fours, because that is what the chip likes. */
function fours(a, from) {
  if (from === 4) return a.slice();
  const out = new a.constructor((a.length / 3) * 4);
  for (let i = 0, o = 0; i < a.length; i += 3, o += 4) for (let j = 0; j < 3; j++) out[o + j] = a[i + j];
  return out;
}

/** One part of a file as a shape: `place`, `normal`, `kind`, and for the heart `squeezed`. */
export function unpack(p) {
  const g = new THREE.BufferGeometry();
  const add = (name, key, Kind) => {
    if (!p[key]) return;
    const a = list(p[key], Kind);
    g.setAttribute(name, new THREE.BufferAttribute(fours(a, a.length / p.corners), 4, true));
  };
  add('position', 'place', Uint16Array);
  add('normal', 'normal', Int8Array);
  add('kind', 'kind', Uint8Array);
  add('squeezed', 'squeezed', Uint16Array);
  // The fourth number of a normal says something more. It travels in the fourth number of the place, which is free, because the
  // chip would take it for a part of the normal.
  const { array: at } = g.attributes.position;
  const { array: way } = g.attributes.normal;
  for (let i = 3; i < at.length; i += 4) {
    at[i] = (way[i] + 128) * 256;
    way[i] = 0;
  }
  g.setIndex(new THREE.BufferAttribute(list(p.index, p.corners > 65535 ? Uint32Array : Uint16Array).slice(), 1));
  const low = uniform(new THREE.Vector3(...p.low));
  /** Where a corner is, in meters. */
  const meters = (name) => attribute(name, 'vec4').xyz.mul(p.size).add(low);
  /** That fourth number, -127 to 127. In the heart it is how much of a spot is fat, in the bones how thick their hard shell is there. */
  const fourth = attribute('position', 'vec4').w.mul(65535 / 256).sub(128);
  return { geometry: g, meters, fourth };
}
