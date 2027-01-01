// The sky lights everything (p.17). One picture of it, all the way round, is what you see behind the mountains, what the
// shade is blue from, and what far things melt into.

import * as THREE from 'three/webgpu';
import {
  Fn, acos, asin, atan, clamp, dot, exp, float, length, max, mix, normalize, output, positionView, positionWorld,
  positionWorldDirection, saturate, smoothstep, texture, uniform, vec2, vec3, vec4, cameraPosition,
} from 'three/tsl';
import { numbers } from './files.js';
import { SUN, TO_SUN } from './light.js';

const PI = Math.PI;
const SIZE = 0.0047; // radians from the middle of the sun to its edge

/** Where a direction lies in an all-round picture. */
export const allRound = /*@__PURE__*/ Fn(([d]) => vec2(atan(d.z, d.x).div(2 * PI).add(0.5), asin(clamp(d.y, -1, 1)).div(PI).add(0.5)));

/** Fetch the picture. Returns what the stage needs: { background, environment, air }. */
export async function makeSky() {
  const { shape: [high, wide], list } = await numbers('sky_base');
  const rgba = new Uint16Array(wide * high * 4);
  const one = THREE.DataUtils.toHalfFloat(1);
  for (let i = 0, k = 0; i < list.length; i += 3, k += 4) {
    rgba.set(list.subarray(i, i + 3), k);
    rgba[k + 3] = one;
  }
  const t = new THREE.DataTexture(rgba, wide, high, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;

  const base = texture(t);
  const sun = uniform(TO_SUN);
  const dust = uniform(0); // more of it on the sand side

  /** What you see in this direction when nothing is in the way. */
  const background = Fn(() => {
    const d = normalize(positionWorldDirection).toVar();
    const sky = base.sample(allRound(d)).level(0).rgb.toVar();
    const off = acos(clamp(dot(d, sun), -1, 1)).toVar();
    // The disc itself, a little darker at its edge, and the glow right around it.
    const disc = smoothstep(SIZE * 1.15, SIZE * 0.9, off).mul(d.y.greaterThan(0).select(1, 0));
    const glow = exp(off.div(-0.035)).mul(0.9).add(exp(off.div(-0.16)).mul(0.22));
    const c = vec3(...SUN).div(SUN[0]);
    return sky.add(c.mul(glow).mul(3.2)).add(c.mul(disc).mul(260));
  })();

  /**
   * Air between you and things. It takes away what comes from them and adds the light of the evening: blue in the shade side
   * of the sky, orange toward the sun. Low in the valley it is thicker.
   */
  const air = Fn(() => {
    const way = positionWorld.sub(cameraPosition).toVar();
    const far = length(way).toVar();
    const d = way.div(max(far, 0.001)).toVar();
    const low = smoothstep(-150, -330, positionWorld.y).toVar(); // meters: the valley floor lies at -360
    const thick = far.mul(mix(float(1 / 7600), float(1 / 2600), low)).mul(dust.mul(0.8).add(1));
    const k = exp(thick.pow(1.15).negate()).oneMinus();
    // The color of the air is the sky just above the horizon, washed out.
    const h = normalize(vec3(d.x, 0.045, d.z));
    const c = base.sample(allRound(h)).level(3).rgb.mul(0.82);
    return vec4(mix(output.rgb, c, saturate(k)), output.a);
  })();

  return { texture: t, background, air, dust, base };
}
