// The light of the evening on things without a surface: clouds of snow, grains, drifting veils. The sun and the sky of the
// scene itself, so spray always matches the ground it came off.

import * as THREE from 'three/webgpu';
import { Fn, clamp, exp, float, max, mix, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { reaches, SUN, TO_SUN } from '../real/light.js';

export const TOWARD_SUN = TO_SUN.clone().normalize();
export const TOWARD = vec3(TOWARD_SUN.x, TOWARD_SUN.y, TOWARD_SUN.z);
/** What a white sheet of paper that faces the sun sends back. */
export const SUNLIT = vec3(...SUN).div(Math.PI);

/**
 * The light that comes out of the sky and off the snow from six sides: +x, -x, +y, -y, +z, -z, as a white sheet that faces
 * that way would send it back. Read once from the picture that lights everything else. These are the numbers of a clear
 * evening, in case somebody hands us a sky we can't read.
 */
const SIDES = [[0.19, 0.38, 0.72], [1.16, 0.86, 0.79], [0.17, 0.33, 0.76], [0.2, 0.15, 0.21], [0.44, 0.49, 0.75], [0.37, 0.46, 0.76]];
const sides = SIDES.map((c) => uniform(new THREE.Vector3(...c)));

export function readSky(t) {
  const image = t?.image;
  if (!image?.data || t.type !== THREE.HalfFloatType || t.mapping !== THREE.EquirectangularReflectionMapping) return;
  const { data, width, height } = image;
  const sum = SIDES.map(() => [0, 0, 0]);
  const value = THREE.DataUtils.fromHalfFloat;
  const step = Math.max(1, Math.round(height / 64));
  for (let j = step >> 1; j < height; j += step) {
    const up = ((j + 0.5) / height - 0.5) * Math.PI;
    const size = Math.cos(up) * (Math.PI / height) * ((2 * Math.PI) / width) * step * step;
    for (let i = step >> 1; i < width; i += step) {
      const turn = ((i + 0.5) / width - 0.5) * 2 * Math.PI;
      const way = [Math.cos(turn) * Math.cos(up), Math.sin(up), Math.sin(turn) * Math.cos(up)];
      const o = (j * width + i) * 4;
      for (let k = 0; k < 6; k++) {
        const w = Math.max(0, k & 1 ? -way[k >> 1] : way[k >> 1]) ** 2 * size;
        for (let c = 0; c < 3; c++) sum[k][c] += w * value(data[o + c]);
      }
    }
  }
  sum.forEach((c, k) => sides[k].value.set(...c.map((v) => v / Math.PI)));
}

/** The light of sky and snow from this way. `below` is what comes up from the ground, if you know it better. */
export const skyFrom = (d, below = sides[3]) => {
  const q = d.mul(d).toVar();
  return mix(sides[1], sides[0], d.x.greaterThan(0).select(1, 0)).mul(q.x)
    .add(mix(below, sides[2], d.y.greaterThan(0).select(1, 0)).mul(q.y))
    .add(mix(sides[5], sides[4], d.z.greaterThan(0).select(1, 0)).mul(q.z));
};

/** How much of the sun gets to this place in the air, 0 to 1. */
export const sunAt = (p) => reaches(p).x;

/**
 * What snow on the ground sends back up, when the ground slopes like this. A slope that faces the evening sun is the
 * brightest thing there is, and lights every cloud above it from below.
 */
export const snowLight = (slope, sun) => {
  const facing = max(TOWARD.y.sub(slope.dot(TOWARD.xz)), 0).div(vec3(slope.x, 1, slope.y).length());
  return SUNLIT.mul(facing).mul(sun).add(skyFrom(vec3(0, 1, 0))).mul(0.86);
};

const ALONG = 0.62; // how nearly straight snow dust sends light on: 0 to all sides, 1 straight
/** So only this share of it gets lost for whoever looks through a cloud. The same number is in art/powder.py. */
export const FREE = 1 - ALONG;
/**
 * Light from the sky comes from everywhere, so what was sent on is not lost but replaced by more of it. A cloud shows that much
 * more of its own light, or in front of black trees it would look like fire and not like snow.
 */
export const WHITE = 0.62;
/** What comes this way of light that was sent on once. `toward` is the cosine to the sun. */
export const lobe = (toward, g) => {
  const k = float(1).add(g * g).sub(toward.mul(2 * g));
  return float((1 - g * g) / (4 * Math.PI)).div(k.mul(k.sqrt()));
};
/** The same for light that was sent on once, twice, three times, and often. */
export const onward = (toward) => vec4(lobe(toward, ALONG), lobe(toward, ALONG ** 2), lobe(toward, ALONG ** 3), lobe(toward, ALONG ** 7));
/**
 * The sun that comes through a cloud, for `glows`. Measured in the sunset video, where powder in front of the sun is coral
 * and gold (#ff864b), and pink further away from it (#f19490): a lot more red than the snow below it, and always some blue,
 * which comes from the haze around the sun and from light that has met snow more than once.
 */
export const SUNGLOW = vec3(...SUN).mul(1.3).add(vec3(0.5, 0.5, 0.56));
/**
 * The light of the snow on the ground around here, on its way to you. Snow passes light on toward whoever looks at the sun
 * (snowlight.js), so against the sun it is a lot brighter than paper. Snow in the air is the same snow with light from all
 * sides: it is never darker than this, or it would look like smoke.
 */
export const snowSeen = (slope, sun, way) => {
  const facing = max(TOWARD.y.sub(slope.dot(TOWARD.xz)), 0).div(vec3(slope.x, 1, slope.y).length()).toVar();
  const shine = facing.div(facing.add(way.y.abs()).add(0.08)).mul(lobe(way.dot(TOWARD), 0.7)).mul(0.75);
  return skyFrom(vec3(0, 1, 0)).mul(0.9).add(SUNLIT.mul(sun).mul(facing.add(shine.mul(Math.PI))));
};
/**
 * How much of the sun comes through so much snow and on to you. Thin snow sends it on once, still nearly straight, and
 * glows. What is thick spreads it out to all sides.
 */
export const glows = /*@__PURE__*/ Fn(([snow, on]) => {
  const left = exp(snow.negate()).toVar();
  const one = snow.mul(left).toVar();
  const two = one.mul(snow).div(2).toVar();
  const three = two.mul(snow).div(3).toVar();
  const often = max(left.oneMinus().sub(one).sub(two).sub(three), 0).mul(3.2).div(snow.mul(0.2).add(1));
  return on.dot(vec4(one, two, three, often));
});

/** The light in a thin veil that hangs low over the ground: from the sky, from the snow right below, and from the sun. */
export const veilLight = (slope, sun, way) => max(skyFrom(vec3(0, 1, 0)).add(snowLight(slope, sun)).mul(0.5).add(SUNLIT.mul(sun).mul(0.25)), snowSeen(slope, sun, way).mul(1.08));

/**
 * For a cloud: it adds its own light and takes away a little of what is behind it. The film keeps one number more for every
 * pixel, how far away it is (real/film.js), and that is left as it was.
 */
export function adds(material) {
  Object.assign(material, {
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  return material;
}

/** Gone before it could fill the lens: `far` is meters in front of the camera, `size` how far it reaches. */
export const roomFor = (far, size, early = 1) => smoothstep(early * 0.3, early * 1.1, far).mul(smoothstep(0.64, 0.24, size.div(max(far, 0.01))));

/**
 * "You can always see yourself" (p.24). So a cloud in front of the skier has a soft opening from head to knees, that leans the
 * way they lean, and they are a dark shape in front of what flies behind. Only the skis may be in the thick of it.
 *
 * This is where a spot lies, seen from the camera, in meters at the skier. xy: how far from the head, to the right and up. zw:
 * the way from the head to the knees. `at` is the middle of the bit, `here` the spot in it.
 */
export const besideSkier = (air, { at, here, eye, right, up, ahead }) => {
  const own = max(at.sub(eye).dot(ahead), 0.01).toVar();
  const seen = (p) => {
    const q = p.sub(eye);
    return vec2(q.dot(right), q.dot(up));
  };
  const far = air.head.sub(eye).dot(ahead);
  const head = seen(air.head).toVar();
  return vec4(seen(here).mul(far.div(own)).sub(head), seen(air.knees).mul(far.div(max(air.knees.sub(eye).dot(ahead), 0.01))).sub(head));
};
/** 1 if this bit is in front of them, 0 if it is behind. */
export const beforeSkier = (air, { at, eye, ahead }) => {
  const own = at.sub(eye).dot(ahead).toVar();
  const far = max(air.head.sub(eye).dot(ahead), air.knees.sub(eye).dot(ahead)).toVar();
  return smoothstep(far.add(0.3), far.sub(0.1), own);
};
/** And how much of it may be there. Over the body only a trace: toward the sun even the thinnest snow shines. */
export const clearOf = (body, before) => {
  const along = clamp(body.xy.dot(body.zw).div(max(body.zw.dot(body.zw), 0.0001)), 0, 1);
  return mix(1, smoothstep(0.1, 1, body.xy.sub(body.zw.mul(along)).length()).mul(0.975).add(0.025), before);
};
