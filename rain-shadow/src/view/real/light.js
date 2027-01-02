// Last light at Pour. The sun stands still, 1.9 degrees up and a little to the left of straight down the run, as in the
// sunset video. So where it reaches the ground past every tree, with edges as soft as the real sun makes them, could be
// worked out once in Blender (art/light.py) and is only looked up here. What moves throws its shadow the usual way.
//
// The sun has come a long way through the air and is red. The sky (art/sky.py) is blue with gray clouds. Everything else in
// the picture follows from these two.

import * as THREE from 'three/webgpu';
import { Fn, If, cameraPosition, float, length, log2, max, min, mix, positionWorld, saturate, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';

/** The arrow to the sun. West is -x, south is +z. */
export const TO_SUN = new THREE.Vector3(-0.9607, 0.0332, 0.2755);
/**
 * How strong the light is on something that faces the sun, and that of the sky on level ground: red, green, blue. A phone
 * exposes for the bright sky, so snow comes out darker than paper (p.14). Things get this much of the light that the sky
 * you see would give: it is in these numbers already, and in the picture that lights everything.
 */
export const DIM = 0.53;
export const SUN = [3.15, 0.74, 0.08];
export const SKY = [0.583, 0.804, 1.483];
/** The fog in the valley ends here, in meters. No sun gets any deeper: lying this low, it would have to cross kilometers of it. */
export const FOG_TOP = -298;
/** Before the film sees it, everything is made this much darker: lit snow ends up near 64% (p.14). */
export const EXPOSURE = 0.42;

/**
 * shade.webp holds two maps of the light on the ground: a fine one where you ski, and a wider one around it. Meters, pixels
 * for a meter, and where they lie in the picture. The same numbers are in art/light.py.
 */
export const SHEET = { wide: 3712, high: 4072 };
export const NEAR = { x0: -420, z0: -60, long: 460, wide: 120, px: 8, at: [0, 0] };
export const WIDE = { x0: -1080, z0: -560, long: 1400, wide: 1216, px: 2.5, at: [0, 1000] };
/** And a third picture, shade_far.webp, for the whole mountain: art/light_far.py. */
export const FAR = { x0: -2140, z0: -3240, long: 6000, wide: 4000, px: 0.25 };

const nothing = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
const shade = texture(nothing);
const above = texture(nothing);
const shadeFar = texture(nothing);
const aboveFar = texture(nothing);

/**
 * The light on the ground (a picture), and how far up the shadows reach (numbers, for the same place as WIDE). Then both again
 * for the whole mountain.
 */
export function setShade(ground, up, groundFar, upFar) {
  shade.value = ground;
  above.value = heights(up);
  shadeFar.value = groundFar;
  aboveFar.value = heights(upFar);
}

/** Two or three numbers for each place, as a picture the graphics chip can read. */
function heights({ shape: [high, wide, each], list }) {
  const rgba = new Uint16Array(wide * high * 4);
  for (let i = 0, k = 0; i < list.length; i += each, k += 4) rgba.set(list.subarray(i, i + each), k);
  const t = new THREE.DataTexture(rgba, wide, high, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** What one of the two maps says about a place, and how far inside of it the place is: 0 at its edge, 1 from `soft` meters on. */
const ask = (map, p, soft) => {
  const m = vec2(p.x.sub(map.x0), p.z.sub(map.z0)).toVar();
  const edge = min(min(m.x, float(map.long).sub(m.x)), min(m.y, float(map.wide).sub(m.y)));
  const uv = m.clamp(vec2(0), vec2(map.long, map.wide)).mul(map.px).add(vec2(...map.at)).div(vec2(SHEET.wide, SHEET.high));
  return { light: shade.sample(uv).rgb, inside: smoothstep(0, soft, edge), uv: m.div(vec2(map.long, map.wide)) };
};

/** Everywhere else, coarse. The heights are a point every 20 m, so there is no telling how high something is over a dent. */
const askFar = (p) => {
  const uv = vec2(p.x.sub(FAR.x0).div(FAR.long), p.z.sub(FAR.z0).div(FAR.wide)).toVar();
  const small = log2(max(length(p.sub(cameraPosition)).mul(0.003 * FAR.px), 1)); // seen from far away, one pixel holds many of these
  const ground = shadeFar.sample(uv).level(small).toVar();
  const a = aboveFar.sample(uv.mul(vec2(300, 200)).add(0.5).div(vec2(301, 201))).level(0).toVar();
  const up = smoothstep(4, 14, p.y.sub(a.x)).toVar(); // over the trees only the mountain counts
  const free = smoothstep(a.y.sub(6), a.y.add(6), p.y);
  const sun = mix(ground.x, free, up).toVar();
  return vec3(sun, mix(ground.y, 1, up), sun);
};

/** The sun, the sky, and the sun without what stands close by: for any place in the world, 0 to 1. */
const look = /*@__PURE__*/ Fn(([p]) => {
  const wide = ask(WIDE, p, 70);
  const near = ask(NEAR, p, 6);
  const ground = mix(wide.light, near.light, near.inside).toVar();
  const a = above.sample(wide.uv).level(0).toVar(); // how high the ground is, where the sun begins, and how soft that is
  const up = p.y.sub(a.x).toVar();
  const free = smoothstep(a.y.sub(a.z), a.y.add(a.z), p.y);
  const away = smoothstep(0.7, 2.2, up);
  const all = vec3(mix(ground.x, free, away), mix(ground.y, 1, smoothstep(0, 12, up)), mix(ground.z, free, away)).toVar();
  If(wide.inside.lessThan(1), () => {
    all.assign(mix(askFar(p), all, wide.inside));
  });
  const dry = smoothstep(FOG_TOP - 14, FOG_TOP + 12, p.y);
  return all.mul(vec3(dry, 1, dry));
});

/** The same for the spot that is being drawn. Several parts of a material ask for it, and it is looked up only once. */
const here = look(positionWorld).toVar();
const at = (p) => (p === positionWorld ? here : look(p));

/**
 * At a place in the world: how much of the sun gets there, and how much of the sky. It knows the ground and everything
 * above it: a tree top, a skier in the air, a cloud of snow. Around Pour in every detail, and further away coarsely.
 */
export const reaches = (p) => at(p).xy;

/** How much sun gets to a place. `near` is 1 where the shadow map (shadows.js) already knows what stands close by. */
export const sunAt = (p, near) => mix(at(p).x, at(p).z, near);
export { positionWorld, saturate, max, float, vec3, uniform };
