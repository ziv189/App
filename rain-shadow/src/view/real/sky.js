// The sky lights everything (p.17). One picture of it, all the way round, is what you see behind the mountains, what the
// shade is blue from, and what far things melt into.
//
// art/sky.py makes two files. sky_base.json is small and exact: half floats, which hold a smooth evening without steps. It is
// the light that things get. sky.webp says how much brighter or darker than that every spot really is: clouds, ridges, fog.

import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, asin, atan, cameraPosition, cameraProjectionMatrixInverse, cameraWorldMatrix, clamp, exp, exp2, float, length, max, mix, normalize,
  output, positionGeometry, positionView, positionWorld, pow, saturate, sign, sin, smoothstep, sqrt, texture, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { numbers, picture } from './files.js';
import { DIM, FOG_TOP, TO_SUN } from './light.js';
import { SKIER } from './skiermark.js';

const PI = Math.PI;
const SIZE = 0.0047; // radians from the middle of the sun to its edge
// The same numbers as in art/sky.py.
const LOW = -8; // the fine picture reaches from here
const HIGH = 40; // to here, in degrees over the horizon
const MOST = 4;
const BEND = 1.7;
const HELD = 0.82;
const FOG = { top: FOG_TOP, thick: 70, inside: 260 }; // it ends here, and over so many meters a third of the light is left
const INSIDE = 0.9; // and this is how bright it is from within, next to the light that things get
const EDGE = { x0: -2140, x1: 3860, z0: -3240, z1: 760 }; // the map, in the game's own meters

/** The sky in a direction, once it has been made: for the glass of the goggles, which mirrors it. */
export const seen = { sky: null };

/** Where a direction lies in an all-round picture. */
export const allRound = /*@__PURE__*/ Fn(([d]) => vec2(atan(d.z, d.x).div(2 * PI).add(0.5), asin(clamp(d.y, -1, 1)).div(PI).add(0.5)));

/** A list of half floats (red, green, blue, 1) as an all-round picture. */
function around(rgba, wide, high) {
  const t = new THREE.DataTexture(rgba, wide, high, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Fetch the picture. Returns what the stage needs: { backdrop, texture, air }. */
export async function makeSky() {
  const [{ shape: [high, wide], list, ground }, detail] = await Promise.all([numbers('sky_base'), picture('sky', { seen: false, sharp: 1 })]);
  const rgba = new Uint16Array(wide * high * 4);
  const one = THREE.DataUtils.toHalfFloat(1);
  for (let i = 0, k = 0; i < list.length; i += 3, k += 4) {
    rgba.set(list.subarray(i, i + 3), k);
    rgba[k + 3] = one;
  }
  // What you see has fog below the horizon. What lights things from below is snow.
  const lit = rgba.slice();
  const below = [...ground.map((v) => THREE.DataUtils.toHalfFloat(v)), one];
  for (let i = 0; i < lit.length / 2; i += 4) lit.set(below, i);
  const t = around(rgba, wide, high);
  detail.wrapT = THREE.ClampToEdgeWrapping;
  // On a screen it is never much smaller than it is, so smaller copies of it would only fill memory.
  detail.generateMipmaps = false;
  detail.minFilter = THREE.LinearFilter;

  const base = texture(t);
  const fine = texture(detail);
  const sun = uniform(TO_SUN);
  const across = new THREE.Vector2(TO_SUN.x, TO_SUN.z).normalize();
  const dust = uniform(0); // more of it on the sand side
  const plan = uniform(0); // 1 while the whole mountain is looked at like a map. Then nothing is hidden

  /** The sky in this direction. The left and right edge of the fine picture meet opposite the sun. */
  const sky = Fn(([d]) => {
    const ahead = d.x.mul(across.x).add(d.z.mul(across.y));
    const right = d.z.mul(across.x).sub(d.x.mul(across.y));
    const up = asin(clamp(d.y, -1, 1)).mul(180 / PI);
    const e = fine.sample(vec2(atan(right, ahead).div(2 * PI).add(0.5), float(HIGH).sub(up).div(HIGH - LOW))).level(0).rgb.mul(2).sub(1).toVar();
    const k = smoothstep(LOW, LOW + 1, up); // below it, only the base is left
    // A phone holds a bright sky back and lifts the snow. So the upper sky is darker to look at than the light that comes from it.
    const held = mix(1, HELD, smoothstep(0.14, 0.75, d.y)).div(DIM);
    return base.sample(allRound(d)).level(0).rgb.mul(exp2(sign(e).mul(pow(abs(e), vec3(BEND))).mul(k.mul(MOST)))).mul(held);
  });

  const sink = float(FOG.top).sub(cameraPosition.y).toVar(); // how deep in the fog the camera is, in meters
  /** The fog from inside: no picture, just the light of that side. */
  const gray = (d) => base.sample(allRound(normalize(vec3(d.x, 0.25, d.z)))).level(5).rgb.mul(INSIDE);
  /** The sky in this direction. From inside the fog it is soft and gray at the sides, and comes through overhead. */
  const beyond = Fn(([d]) => {
    const c = sky(d).toVar();
    If(sink.greaterThan(0), () => {
      const lost = exp(sink.div(max(d.y, 0.02)).div(-FOG.inside)).oneMinus();
      c.assign(mix(c, gray(d), lost));
    });
    return c;
  });

  /** What you see in this direction when nothing is in the way. */
  const open = Fn(([d]) => {
    const off = length(d.sub(sun)).toVar(); // as good as the angle, and exact for small ones
    // The disc itself, a little darker at its edge. The haze around it is in the picture.
    const disc = smoothstep(SIZE * 1.12, SIZE * 0.92, off).mul(sqrt(max(off.div(SIZE * 1.12).pow(2).oneMinus(), 0)).mul(0.5).add(0.5));
    return beyond(d).add(vec3(1, 0.66, 0.3).mul(disc).mul(240).mul(smoothstep(5, -5, sink)));
  });

  // One triangle over the whole picture, behind everything. It is drawn last, so what is hidden costs nothing.
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const paint = new THREE.NodeMaterial();
  paint.vertexNode = vec4(positionGeometry.xy, 0, 1); // 0 is as far away as it gets
  const ray = Fn(() => {
    const p = cameraProjectionMatrixInverse.mul(vec4(positionGeometry.xy, 0.5, 1));
    return cameraWorldMatrix.mul(vec4(p.xyz.div(p.z.negate()), 0)).xyz;
  })();
  paint.fragmentNode = vec4(open(normalize(varying(ray))), 0); // 0: one over how far away it is, for the film
  paint.fog = false;
  paint.depthWrite = false;
  const backdrop = new THREE.Mesh(sheet, paint);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = 1000;
  backdrop.name = 'sky';

  /** The sky on that side without any detail: what air between you and things looks like. Two looks half a dot apart, or the dots would show as edges. */
  const soft = (d) => {
    const at = allRound(normalize(vec3(d.x, max(d.y, 0.05), d.z))).toVar();
    const half = vec2(1 / 32, 0);
    return base.sample(at.add(half)).level(5).rgb.add(base.sample(at.sub(half)).level(5).rgb).mul(0.5);
  };

  /**
   * Air between you and things. Clear evening air takes little away: it is the fog in the valley that swallows the lower
   * forest. Where the map ends there is only the picture behind it, so nobody sees the edge.
   */
  const air = Fn(({ material }) => {
    const p = positionWorld.toVar();
    const way = p.sub(cameraPosition).toVar();
    const far = length(way).toVar();
    const d = way.div(max(far, 0.001)).toVar();
    // How many meters of this way lie in the fog. Its top rolls a little.
    const top = sin(p.x.div(83).add(sin(p.z.div(57)).mul(1.3))).mul(7).add(sin(p.z.div(131).add(p.x.div(211))).mul(11)).add(FOG.top).toVar();
    const deep = top.sub(p.y).toVar();
    const fromAbove = saturate(deep.div(max(cameraPosition.y.sub(p.y), 1)));
    const fromInside = deep.greaterThan(0).select(1, saturate(sink.div(max(p.y.sub(cameraPosition.y), 1))));
    const part = sink.greaterThan(0).select(fromInside, fromAbove);
    const clears = smoothstep(-10, 30, sink); // ski down into it and it opens up around you
    const fog = exp(far.mul(part).mul(smoothstep(-8, 40, max(deep, sink))).div(mix(float(FOG.thick), FOG.inside, clears).negate())).oneMinus();
    // Over the sand hangs dust, and most of it low down: a mountain behind it loses its foot before its top.
    const low = smoothstep(420, -160, p.y).mul(11).add(7);
    const haze = exp(far.mul(dust.mul(low).add(1)).div(-26000)).oneMinus().mul(plan.mul(-0.7).add(1));
    const c = mix(output.rgb, soft(d), haze).toVar();
    // Nothing is real beyond the edge of the map.
    const over = max(max(float(EDGE.x0).sub(p.x), p.x.sub(EDGE.x1)), max(float(EDGE.z0).sub(p.z), p.z.sub(EDGE.z1)));
    const gone = smoothstep(0, 1500, over).mul(dust.oneMinus());
    // The last number is for the film: one over the distance, and less than nothing for the skier, who stays sharp.
    const a = material.transparent || material.blending === THREE.CustomBlending ? output.a : material.userData.sharp ? float(SKIER * material.userData.sharp) : float(1).div(max(positionView.z.negate(), 0.05));
    const seen = plan.oneMinus();
    If(max(fog, gone).mul(seen).greaterThan(0.002), () => {
      const behind = beyond(d).toVar();
      c.assign(mix(c, mix(behind, gray(d), smoothstep(-6, 6, sink)), fog.mul(seen)));
      c.assign(mix(c, behind, gone.mul(seen)));
    });
    return vec4(c, a);
  })();

  seen.sky = sky;
  return { texture: around(lit, wide, high), backdrop, air, dust, plan, base, sky };
}
