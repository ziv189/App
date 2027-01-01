// From light to picture, the way a film does it (p.14): exposure, a little glow around what is brighter than paper, one
// table of colors for the whole game, darker corners, and a little grain.
//
// The table (grade.json, made by art/grade.py) has 33 steps for each color (p.74). It is read with the logarithm of the
// light, from 2^-10 to 2^6 times middle gray, and answers with what the screen shows.

import * as THREE from 'three/webgpu';
import { Fn, float, fract, log2, max, mix, renderOutput, saturate, screenCoordinate, screenUV, sin, smoothstep, texture3D, uniform, vec3, vec4, dot } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { numbers } from './files.js';
import { EXPOSURE } from './light.js';

const LOW = -10;
const STOPS = 16;
const GRAY = 0.18;
const SIZE = 33;

export async function makeFilm() {
  const { list } = await numbers('grade');
  const t = new THREE.Data3DTexture(new Uint16Array(SIZE ** 3 * 4), SIZE, SIZE, SIZE);
  const one = THREE.DataUtils.toHalfFloat(1);
  for (let i = 0, k = 0; i < list.length; i += 3, k += 4) {
    t.image.data.set(list.subarray(i, i + 3), k);
    t.image.data[k + 3] = one;
  }
  t.format = THREE.RGBAFormat;
  t.type = THREE.HalfFloatType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  const table = texture3D(t);
  const exposure = uniform(EXPOSURE);
  const time = uniform(0);

  /** `light` is the picture as it comes out of the scene, in linear light. */
  const develop = (light) => {
    const glow = bloom(light, 0.16, 0.72, 2.4);
    return Fn(() => {
      const at = screenUV.sub(0.5).toVar();
      const corner = smoothstep(0.35, 0.95, dot(at, at).mul(2.6)).mul(0.34).oneMinus();
      const x = light.rgb.add(glow.rgb).mul(exposure).mul(corner).toVar();
      const e = saturate(log2(max(x, 1e-6).div(GRAY)).sub(LOW).div(STOPS));
      const seen = table.sample(e.mul((SIZE - 1) / SIZE).add(0.5 / SIZE)).level(0).rgb.toVar();
      // Grain sits in the middle grays. It also hides the steps of a smooth evening sky.
      const p = screenCoordinate.xy.toVar();
      const noise = fract(sin(dot(p, vec3(12.9898, 78.233, 0).xy).add(time.mul(61.7))).mul(43758.5453)).sub(0.5);
      const gray = dot(seen, vec3(0.3, 0.6, 0.1));
      return vec4(seen.add(noise.mul(mix(0.016, 0.034, gray.mul(gray.oneMinus()).mul(4)))), 1);
    })();
  };
  return { develop, exposure, time };
}
