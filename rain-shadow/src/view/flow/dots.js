// Chance for the pictures of flow: one small picture of random numbers, and three ways to read it. Every time the same numbers,
// so the eye, the brain and the blocks look the same for everybody.

import * as THREE from 'three/webgpu';
import { float, floor, fract, int, ivec2, mix, texture, textureLoad, vec2 } from 'three/tsl';
import { makeRandom } from '../../sim/random.js';

const SIZE = 256;
let dots = null;

export function picture() {
  if (dots) return dots;
  const random = makeRandom(7);
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(random() * 256);
  dots = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  dots.wrapS = dots.wrapT = THREE.RepeatWrapping;
  dots.minFilter = dots.magFilter = THREE.LinearFilter;
  dots.needsUpdate = true;
  return dots;
}

const ease = (f) => f.mul(f).mul(f.mul(-2).add(3));

/** Smooth hills, 0 to 1, four different ones at once. One step of `q` from one hill to the next. */
export const hills = (q) => {
  const at = q.toVar();
  const i = floor(at);
  return texture(picture(), i.add(ease(fract(at))).add(0.5).div(SIZE)).level(0);
};

const one = (x, y) => textureLoad(picture(), ivec2(x, y), int(0));
/** The same, but after `around` steps to the side it is back where it began: for whatever runs around a circle. */
export const ring = (x, y, around) => {
  const i = floor(x).toVar();
  const j = floor(y).toVar();
  const fx = ease(fract(x)).toVar();
  const fy = ease(fract(y)).toVar();
  const a = int(i.mod(around)).toVar();
  const b = int(i.add(1).mod(around)).toVar();
  const c = int(j.mod(SIZE)).toVar();
  const d = int(j.add(1).mod(SIZE)).toVar();
  return mix(mix(one(a, c), one(b, c), fx), mix(one(a, d), one(b, d), fx), fy);
};

/** Four random numbers for a thing with a number, and for a square of a net. */
export const chance = (i) => one(int(float(i).mul(7).mod(SIZE)), int(float(i).mul(13).add(5).mod(SIZE)));
export const chance2 = (q) => textureLoad(picture(), ivec2(floor(vec2(q).add(0.5)).mod(SIZE)), int(0)); // a number that came through the net of a body is never quite whole
