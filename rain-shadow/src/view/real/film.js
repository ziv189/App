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
  Fn, If, Loop, atan, dot, float, floor, fract, int, interleavedGradientNoise, length, log2, max, min, mix, saturate, screenCoordinate, select, screenSize, screenUV,
  smoothstep, texture, texture3D, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { numbers } from './files.js';
import { spill } from './glow.js';
import { EXPOSURE } from './light.js';
import { makeShutter } from './shutter.js';
import { isSkier, isYou } from './skiermark.js';
import { chance2 } from '../flow/dots.js';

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
  /** What flow does to the picture (flow/flow.js): how much of it, the heart, how strong the threads of the eye are, how dark everything but the skier is. */
  const flow = { on: uniform(0), beat: uniform(0), threads: uniform(1), dark: uniform(1), broken: uniform(0), jolt: uniform(0), seed: uniform(0) };
  const threads = texture(new THREE.Texture()); // the eye, as a fan (flow/eye.js)
  const turned = uniform(shutter.turned);
  const gone = uniform(shutter.gone);
  const open = uniform(0).onRenderUpdate(() => shutter.open);

  /** `light` is the picture as it comes out of the scene: linear light, and one over the distance. */
  const develop = (light) => {
    const glow = spill(light);
    return Fn(() => {
      const uv = screenUV.toVar();
      const wide = screenSize.x.div(screenSize.y);
      // A hard landing in flow, or the end of it in a fall: a few tiles near the edge show a place next to theirs.
      const torn = float(1).toVar();
      If(flow.jolt.greaterThan(0.002), () => {
        const q = uv.sub(0.5).toVar();
        // Long ones and small ones: every other tile is cut into four.
        const net = vec2(q.x.mul(wide), q.y).mul(vec2(5, 9)).add(40).toVar();
        const large = chance2(floor(net).add(flow.seed.mul(3))).toVar();
        const luck = select(large.w.lessThan(0.5), chance2(floor(net.mul(vec2(3, 2))).add(flow.seed)), large).toVar();
        If(luck.x.lessThan(flow.jolt.mul(smoothstep(0.3, 0.9, length(q.mul(2))))), () => {
          uv.addAssign(luck.yz.sub(0.5).mul(vec2(0.13, 0.05)));
          torn.assign(luck.w.mul(0.35).add(0.8));
        });
      });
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

      sum.mulAssign(isSkier(here.a).select(float(1), flow.dark)); // into the dive only you are lit

      const edge = uv.sub(0.5).toVar();
      const corner = smoothstep(0.3, 1.0, dot(edge, edge).mul(2)).mul(0.3).oneMinus();
      const x = mix(sum, glow.result.rgb, VEIL).mul(exposure).mul(lift).mul(corner).toVar();
      const e = saturate(log2(max(x, 1e-6).div(GRAY)).sub(LOW).div(STOPS)).toVar();
      const seen = table.sample(e.mul((SIZE - 1) / SIZE).add(0.5 / SIZE)).level(0).rgb.toVar();
      // In flow you look out of an eye. In the middle nothing changes. Toward the edge the red goes and the blue stays, it gets
      // darker with every beat of the heart, and there stand the threads around the pupil.
      If(flow.on.greaterThan(0.002), () => {
        // A thin cold light on your own outline, so that nobody takes one of the others for you.
        If(isYou(here.a), () => {
          const s = vec2(max(screenSize.y.div(540), 1)).div(screenSize).toVar();
          const open = (x, y) => isYou(light.sample(uv.add(s.mul(vec2(x, y)))).level(0).a).select(float(0), float(1));
          const edgy = open(1, 0).add(open(-1, 0)).add(open(0, 1)).add(open(0, -1)).add(open(2, 1)).add(open(-2, -1)).add(open(-1, 2)).add(open(1, -2)).div(5).min(1);
          seen.addAssign(vec3(0.1, 0.42, 0.85).mul(edgy).mul(flow.on).mul(flow.beat.mul(0.45).add(0.5)));
        });
        const e = length(edge.div(vec2(0.5, 0.62))).toVar();
        const out = flow.on.mul(smoothstep(0.5, 1.05, e));
        seen.assign(mix(seen, vec3(0.72, 0.9, 1.16).mul(dot(seen, vec3(0.3, 0.6, 0.1))), out.mul(0.6)));
        seen.mulAssign(flow.on.mul(0.55).mul(smoothstep(0.72, 1.25, e.sub(flow.beat.mul(0.045)))).oneMinus());
        If(e.greaterThan(0.84), () => {
          const turn = fract(atan(edge.y.negate(), edge.x.mul(wide)).div(Math.PI * 2));
          const from = mix(1.32, 0.88, flow.on).sub(flow.beat.mul(0.02)); // it opens outward when it ends
          const t = threads.sample(vec2(turn, e.sub(from).mul(0.55).add(0.27))).level(0).toVar();
          const k = flow.threads.mul(flow.on).mul(smoothstep(from, from.add(0.16), e));
          seen.addAssign(vec3(0.35, 0.85, 1).mul(t.x).mul(k).mul(flow.beat.mul(0.26).add(0.2)));
        });
      });
      seen.mulAssign(torn);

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
  return { develop, exposure, lift, flat, shutter, next, flow, threads };
}
