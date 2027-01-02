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
  sin, smoothstep, texture, texture3D, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { numbers } from './files.js';
import { spill } from './glow.js';
import { EXPOSURE } from './light.js';
import { makeShutter } from './shutter.js';
import { isSkier, isYou } from './skiermark.js';
import { chance2 } from '../flow/dots.js';
import { EMBER, rainbow } from '../flow/eye.js';

const LOW = -10;
const STOPS = 16;
const GRAY = 0.18;
const SIZE = 33;
const LOOKS = 8; // along the way a pixel has gone
const LONGEST = 0.085; // of the picture's height. More would need more looks
const LUMA = vec3(0.3, 0.6, 0.1);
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
  /** What flow does to the picture (flow/flow.js): how much of it, which level, 1 to 4, seconds, the heart, how strong the threads of the eye are, how dark everything but the skier is. */
  const flow = { on: uniform(0), level: uniform(1), beat: uniform(0), threads: uniform(1), dark: uniform(1), broken: uniform(0), jolt: uniform(0), seed: uniform(0), time: uniform(0) };
  const threads = texture(new THREE.Texture()); // the eye, as a fan (flow/eye.js)
  const turned = uniform(shutter.turned);
  const gone = uniform(shutter.gone);
  const open = uniform(0).onRenderUpdate(() => shutter.open);

  /**
   * In flow you look out of an eye. In the middle hardly anything changes. Toward the edge the red goes and the blue stays, it gets
   * darker with every beat of the heart, and there stand the threads around the pupil. That is the second level. In the first the world
   * has lost its color, and only you have kept yours. In the third sparks run along the threads, and the edge glows. In the fourth
   * there is every color there is. `mark` says whose pixel it is, `q` is where it is from the middle, and `light` the scene.
   */
  const inFlow = (seen, mark, q, uv, wide, light) => {
    const { level, on, beat } = flow;
    const pale = smoothstep(2, 1, level).toVar(); // how much of each level it is. The second is what is left
    const warm = smoothstep(2, 3, level).toVar();
    const all = smoothstep(3, 4, level).toVar();
    const fire = warm.sub(all).toVar();
    const turn = fract(atan(q.y.negate(), q.x.mul(wide)).div(Math.PI * 2)).toVar();

    const rich = mix(1, warm.mul(0.1).add(all.mul(0.14)).sub(pale.mul(0.74)).add(1), on);
    const gray = dot(seen, LUMA).toVar();
    const world = max(mix(vec3(gray), seen, rich), 0).mul(mix(vec3(1), vec3(0.95, 1, 1.06), pale.mul(on)));
    seen.assign(mix(world, seen, smoothstep(0.5, 0.9, mark.negate())));
    // A thin light on your own outline, so that nobody takes one of the others for you.
    If(isYou(mark), () => {
      const s = vec2(max(screenSize.y.div(540), 1)).div(screenSize).toVar();
      const open = (x, y) => isYou(light.sample(uv.add(s.mul(vec2(x, y)))).level(0).a).select(float(0), float(1));
      const right = open(1, 0).add(open(2, 1)).add(open(1, -2)).toVar();
      const left = open(-1, 0).add(open(-2, -1)).add(open(-1, 2)).toVar();
      const edgy = right.add(left).add(open(0, 1)).add(open(0, -1)).div(5).min(1);
      const c = mix(vec3(0.1, 0.42, 0.85), vec3(0.3, 0.36, 0.42), pale).toVar();
      c.assign(mix(c, EMBER.mul(0.95), fire.mul(smoothstep(-1, 2, right.sub(left)))));
      c.assign(mix(c, rainbow(uv.y.mul(5).add(uv.x.mul(3)).sub(flow.time.mul(0.2))).mul(0.95), all));
      seen.addAssign(c.mul(edgy).mul(on).mul(beat.mul(0.45).add(0.5)));
    });

    const e = length(q.div(vec2(0.5, 0.62))).toVar();
    const out = on.mul(smoothstep(0.5, 1.05, e)).toVar();
    const tint = vec3(0.72, 0.9, 1.16).toVar();
    // Blue and ember lie beside each other and wander. And then the light falls apart as in a prism.
    const wander = smoothstep(-0.5, 0.9, sin(turn.mul(2).add(flow.time.mul(0.05)).mul(Math.PI * 2)).mul(0.5).add(q.y.mul(1.6))).mul(fire).toVar();
    const prism = rainbow(turn.add(e.mul(0.35)).sub(flow.time.mul(0.04))).toVar();
    tint.assign(mix(tint, vec3(1.3, 0.84, 0.56), wander.mul(0.9)));
    tint.assign(mix(tint, prism.mul(0.75).add(0.55), all));
    seen.assign(mix(seen, tint.mul(dot(seen, LUMA)), out.mul(0.6)));
    seen.mulAssign(on.mul(0.55).mul(smoothstep(0.72, 1.25, e.sub(beat.mul(0.045)))).oneMinus());
    seen.addAssign(mix(EMBER.mul(wander), prism.mul(0.8), all).mul(flow.threads).mul(on).mul(warm).mul(smoothstep(0.82, 1.4, e)).mul(beat.mul(0.05).add(0.16)));
    If(e.greaterThan(0.8), () => {
      // It opens outward when it ends. The first level has fewer of them, and with every level they come a little nearer.
      const from = mix(1.32, float(0.88).add(pale.mul(0.07)).sub(warm.mul(0.03)).sub(all.mul(0.03)), on).sub(beat.mul(0.02)).toVar();
      const t = threads.sample(vec2(turn, e.sub(from).mul(0.55).add(0.27))).level(0).toVar();
      const k = flow.threads.mul(on).mul(smoothstep(from, from.add(0.16), e)).toVar();
      const c = mix(vec3(0.35, 0.85, 1), vec3(0.62, 0.68, 0.76).mul(t.x), pale).toVar();
      c.assign(mix(c, EMBER.add(vec3(0, 0.1, 0.03)), fire.mul(smoothstep(0.3, 0.5, t.y)).mul(0.8)));
      c.assign(mix(c, rainbow(turn.mul(2).add(e.mul(0.5)).add(t.y.mul(0.12)).sub(flow.time.mul(0.07))).mul(1.35), all));
      const lit = c.mul(t.x).mul(beat.mul(0.26).add(0.2)).toVar();
      // Sparks: each thread has its own, and they run outward along it.
      const run = fract(t.y.mul(17.3).add(turn.mul(23)).add(e.mul(-1.6)).add(flow.time.mul(0.55))).toVar();
      const spark = smoothstep(0.86, 0.985, run).mul(smoothstep(1, 0.985, run)).mul(smoothstep(0.25, 0.6, t.x)).mul(warm);
      lit.addAssign(mix(EMBER, rainbow(turn.mul(2).add(0.5)).mul(1.2), all).mul(spark));
      seen.addAssign(lit.mul(k));
    });
  };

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

      sum.mulAssign(mix(flow.dark, 1, smoothstep(0.5, 0.9, here.a.negate()))); // into the dive only you are lit

      const edge = uv.sub(0.5).toVar();
      const corner = smoothstep(0.3, 1.0, dot(edge, edge).mul(2)).mul(0.3).oneMinus();
      const x = mix(sum, glow.result.rgb, VEIL).mul(exposure).mul(lift).mul(corner).toVar();
      const e = saturate(log2(max(x, 1e-6).div(GRAY)).sub(LOW).div(STOPS)).toVar();
      const seen = table.sample(e.mul((SIZE - 1) / SIZE).add(0.5 / SIZE)).level(0).rgb.toVar();
      If(flow.on.greaterThan(0.002), () => inFlow(seen, here.a, edge, uv, wide, light));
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
