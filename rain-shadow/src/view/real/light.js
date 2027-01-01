// Last light at Pour. The sun stands still, 1.9 degrees up and a little to the left of straight down the run, as in the
// sunset video. So where it reaches the ground past every tree, with edges as soft as the real sun makes them, could be
// worked out once in Blender (art/light.py) and is only looked up here. What moves throws its shadow the usual way.
//
// The numbers come from a clear evening sky over a mountain of 2,200 m (art/sky_base.py): the sun is nearly pure orange and
// the sky is blue, and everything else in the picture follows from that.

import * as THREE from 'three/webgpu';
import { Fn, float, max, min, mix, positionWorld, saturate, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';

/** The arrow to the sun. West is -x, south is +z. */
export const TO_SUN = new THREE.Vector3(-0.9607, 0.0332, 0.2755);
/** How strong the light is on something that faces it, and the sky on level ground: red, green, blue. */
export const SUN = [27.73, 9.73, 1.26];
export const SKY = [0.81, 1.57, 3.59];
/** Before the film sees it, everything is made this much darker: lit snow ends up near 64% (p.14). */
export const EXPOSURE = 0.42;

/** shade.webp: where its corner lies and how large it is, in meters. */
const SHADE = { x0: -960, z0: -256, long: 1280, wide: 832 };
const shade = texture(new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1));

export function setShade(t) {
  shade.value = t;
}

/** At a place in the world: how much of the sun gets there, and how much of the sky. Outside of the place it is all of both. */
export const reaches = /*@__PURE__*/ Fn(([p]) => {
  const uv = vec2(p.x.sub(SHADE.x0).div(SHADE.long), p.z.sub(SHADE.z0).div(SHADE.wide)).toVar();
  const edge = min(min(uv.x, uv.x.oneMinus()), min(uv.y, uv.y.oneMinus()));
  const inside = smoothstep(0, 0.03, edge);
  return mix(vec2(1, 1), shade.sample(uv).xy, inside);
});
export { positionWorld, saturate, max, float, vec3, uniform };
