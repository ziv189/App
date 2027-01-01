// From light to picture, the way a phone does it (p.14): the blur of a real shutter, light that spills in the lens,
// exposure, one table of colors for the whole game, darker corners, and a little grain.
//
// The table (grade.json, made by art/grade.py) has 33 steps for each color (p.74). It is read with the logarithm of the
// light, from 2^-10 to 2^6 times middle gray, and answers with what the screen shows.
//
// The picture from the scene carries one number more in its fourth place: one over the distance. With that and the way the
// camera has gone, every pixel knows where it was a moment ago. The skier stays sharp (skiermark.js).

import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, dot, float, fract, int, interleavedGradientNoise, length, log2, max, min, mix, saturate, screenCoordinate, screenSize, screenUV,
  smoothstep, texture3D, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { numbers } from './files.js';
import { spill } from './glow.js';
import { EXPOSURE } from './light.js';
import { makeShutter } from './shutter.js';
import { isSkier } from './skiermark.js';

const LOW = -10;
const STOPS = 16;
const GRAY = 0.18;
const SIZE = 33;
const LOOKS = 8; // along the way a pixel has gone
const LONGEST = 0.085; // of the picture's height. More would need more looks
const VEIL = 0.045; // this part of all light lands beside its place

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
  const lift = uniform(1);
  const time = uniform(0);
  const flat = uniform(0); // 1 shows the light as the table gets it, for comparing and for grading somewhere else (p.16)
  const shutter = makeShutter();
  const turned = uniform(shutter.turned);
  const gone = uniform(shutter.gone);
  const open = uniform(0).onRenderUpdate(() => shutter.open);

  /** `light` is the picture as it comes out of the scene: linear light, and one over the distance. */
  const develop = (light) => {
    const glow = spill(light);
    return Fn(() => {
      const uv = screenUV.toVar();
      const here = light.sample(uv).toVar();
      const sum = here.rgb.toVar();

      // Where was this spot when the shutter opened?
      const at = vec3(uv.x.mul(2).sub(1), uv.y.mul(-2).add(1), 1);
      const was = turned.mul(at).add(gone.mul(max(here.a, 0))).toVar();
      const v = vec2(was.x.div(was.z).mul(0.5).add(0.5), was.y.div(was.z).mul(-0.5).add(0.5)).sub(uv).mul(open).toVar();
      v.mulAssign(min(1, float(LONGEST).div(max(length(v), 1e-5))));
      const long = length(v.mul(screenSize)).toVar(); // in pixels
      If(isSkier(here.a).not().and(long.greaterThan(0.7)), () => {
        const first = interleavedGradientNoise(screenCoordinate.xy.add(time.mul(5.588))).toVar();
        // On a long way the looks are far apart, and what sparkles would turn into a row of dots. There they look at the small
        // picture, where every spot is as wide as the gaps.
        const wide = smoothstep(13, 24, long).toVar();
        const many = float(1).toVar();
        const look = (read) => {
          Loop({ start: int(0), end: int(LOOKS), type: 'int', condition: '<' }, ({ i }) => {
            const c = read(uv.add(v.mul(float(i).add(first).div(LOOKS).sub(0.5)))).toVar();
            sum.addAssign(c.rgb);
            many.addAssign(c.a);
          });
        };
        If(wide.lessThan(1), () => {
          look((p) => {
            const c = light.sample(p).level(0).toVar();
            const k = isSkier(c.a).select(0, 1).mul(wide.oneMinus()); // the skier is in front of it, not part of it
            return vec4(c.rgb.mul(k), k);
          });
        });
        If(wide.greaterThan(0), () => {
          look((p) => glow.small.sample(p).level(0).mul(wide));
        });
        sum.divAssign(many);
      });

      const edge = uv.sub(0.5).toVar();
      const corner = smoothstep(0.3, 1.0, dot(edge, edge).mul(2)).mul(0.3).oneMinus();
      const x = mix(sum, glow.result.rgb, VEIL).mul(exposure).mul(lift).mul(corner).toVar();
      const e = saturate(log2(max(x, 1e-6).div(GRAY)).sub(LOW).div(STOPS)).toVar();
      const seen = table.sample(e.mul((SIZE - 1) / SIZE).add(0.5 / SIZE)).level(0).rgb.toVar();
      // Grain sits in the middle grays. It also hides the steps of a smooth evening sky.
      const p = fract(vec3(screenCoordinate.xyx).mul(vec3(0.1031, 0.103, 0.0973)).add(time.mul(0.0371))).toVar();
      p.addAssign(dot(p, p.yzx.add(33.33)));
      const noise = fract(p.x.add(p.y).mul(p.z)).add(fract(p.x.add(p.z).mul(p.y))).sub(1);
      const gray = dot(seen, vec3(0.3, 0.6, 0.1));
      return vec4(mix(seen.add(noise.mul(mix(0.006, 0.02, gray.mul(gray.oneMinus()).mul(4)))), e, flat), 1);
    })();
  };
    /** Before every drawing. */
  function next(camera) {
    shutter.still(camera);
    time.value = (time.value + 0.618) % 64;
  }
  return { develop, exposure, lift, flat, shutter, next };
}
