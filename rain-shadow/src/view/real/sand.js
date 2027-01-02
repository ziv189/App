// Dry sand at last light. The sun itself is behind the mountain over there, so what falls on the dunes is the glow it leaves
// in the west: red like the sun, but soft, and from a little higher up (art/light_far.py knows where it gets to). It makes
// the back of every ripple and every crest shine, and the side that looks away sinks into the blue of the sky.
//
// The ripples are one picture of a real height field (art/sand.py), laid down twice: as they are, a hand wide, and eight
// times as large, which is what one sees of a dune from far away. Where sand is so steep that it runs, there are none.

import * as THREE from 'three/webgpu';
import { Fn, If, dFdx, dFdy, dot, exp2, float, length, log2, max, mix, mx_noise_float, mx_worley_noise_vec2, normalize, positionLocal, positionWorld, saturate, smoothstep, sqrt, struct, texture, vec2, vec3, vec4 } from 'three/tsl';
import { TO_SUN } from './light.js';

const SIZE = 1024;
const PLANE = SIZE * SIZE;
const TILE = 5; // meters
const RISE = 0.2126; // how steeply the glow comes down: the same as in art/light_far.py
const level = Math.hypot(TO_SUN.x, TO_SUN.z);
const SIDE = vec2(TO_SUN.x / level, TO_SUN.z / level);
const GLOW = new THREE.Vector3(TO_SUN.x / level, RISE, TO_SUN.z / level).normalize();
/** The glow next to the sun itself: less red, because it is not only the sun that glows. */
export const TINT = [0.84, 1.55, 2.9];

const data = new Uint8Array(PLANE * 4);
for (let i = 0; i < data.length; i += 4) {
  data[i] = data[i + 1] = 128;
  data[i + 3] = 191;
}
const tile = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
tile.minFilter = THREE.LinearMipmapLinearFilter;
tile.magFilter = THREE.LinearFilter;
tile.generateMipmaps = true;
tile.anisotropy = 8;
tile.needsUpdate = true;
const ripples = texture(tile);

/** Fetch the picture: four gray ones below each other become the four numbers of each point. */
export async function loadSand() {
  const r = await fetch(`${import.meta.env?.BASE_URL ?? './'}real/sand.webp`);
  if (!r.ok) throw new Error(`sand: ${r.status}`);
  const picture = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const pen = new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true });
  for (let part = 0; part < 4; part++) {
    pen.drawImage(picture, 0, part * SIZE, SIZE, SIZE, 0, 0, SIZE, SIZE);
    const from = pen.getImageData(0, 0, SIZE, SIZE).data;
    for (let i = 0; i < from.length; i += 4) data[i + part] = from[i];
  }
  picture.close();
  tile.needsUpdate = true;
}

/** What the light has to know about sand at this pixel. */
const Sand = struct({ normal: 'vec3', lit: 'float', sky: 'float', color: 'vec3' });

const read = (at, dx, dy, k) => {
  const t = ripples.sample(at.mul(k / TILE)).grad(dx.mul(k / TILE), dy.mul(k / TILE)).toVar();
  return vec4(t.xy.mul(2).sub(1), t.z.mul(t.z).mul(0.75), t.w.div(0.75));
};

/**
 * `n` is the ground itself, `tone` its color, `loose` 1 for dry sand and 0 for the hard crust of salt. `mark` is what skis
 * have done to it, as in snow.js.
 */
export const sandLook = (n, tone, loose, mark, is) => Fn(() => {
  const normal = vec3(n).toVar();
  const lit = float(0).toVar();
  const sky = float(1).toVar();
  const color = vec3(0).toVar();
  If(is.greaterThan(0.004), () => {
    const at = positionLocal.xz.toVar();
    const far = positionWorld.xz.toVar(); // for what does not repeat
    const dx = dFdx(at).toVar();
    const dy = dFdy(at).toVar();
    const wide = sqrt(max(length(dx).mul(length(dy)), 1e-8)).toVar();
    const ground = n.xz.negate().div(max(n.y, 0.35)).toVar();
    const steep = length(ground).toVar();
    // Wind ripples end where sand begins to run. What runs leaves long soft tongues down the face.
    const calm = smoothstep(0.58, 0.40, steep).mul(mix(float(0.22), 1, loose)).toVar();
    const some = smoothstep(-0.55, 0.3, mx_noise_float(far.div(13.3))).mul(0.75).add(0.25);
    const small = read(at, dx, dy, 1).toVar();
    const large = read(at.add(vec2(1.7, 3.1)), dx, dy, 1 / 8).toVar();
    const strong = calm.mul(some).toVar();
    const slope = ground.add(small.xy.mul(strong)).add(large.xy.mul(calm.mul(loose).mul(smoothstep(1.2, 0.15, wide)).mul(0.42))).add(mark.xy).toVar();
    // Tongues of sand that ran down.
    const way = ground.div(max(steep, 0.05));
    const across = dot(far, vec2(way.y.negate(), way.x));
    const runs = mx_noise_float(vec2(across.mul(1.9), dot(far, way).mul(0.13))).mul(smoothstep(0.45, 0.62, steep)).mul(smoothstep(0.6, 0.1, wide)).toVar();
    slope.addAssign(vec2(way.y.negate(), way.x).mul(runs.mul(0.16)));
    normal.assign(normalize(vec3(slope.x.negate(), 1, slope.y.negate())));

    // The glow comes from a wide piece of sky, so it also reaches a little around an edge.
    const blurred = saturate(log2(wide.mul(200)).div(5)).toVar();
    const edge = mix(float(0.05), 0.2, blurred);
    const over = float(RISE).sub(dot(ground, SIDE)).toVar();
    const clear = smoothstep(edge.negate(), edge, over.sub(max(small.z.mul(strong), large.z.mul(calm.mul(loose).mul(0.42)))));
    const facing = dot(normal, GLOW).add(0.10).div(1.10).clamp(0, 1);
    lit.assign(facing.mul(clear));
    sky.assign(mix(float(1), small.w, strong.mul(0.8)).mul(mix(float(1), large.w, calm.mul(loose).mul(0.4))));
    // Coarse grains gather on the backs and are lighter, and no two dunes have quite the same color.
    const patch = mx_noise_float(far.div(41)).mul(0.10).add(runs.mul(0.12));
    // Salt dries into plates as large as a table, and their edges push up against each other.
    const plate = float(0).toVar();
    If(loose.lessThan(0.5).and(wide.lessThan(0.08)), () => {
      const d = mx_worley_noise_vec2(far.mul(0.8).add(mx_noise_float(far.mul(1.9)).mul(0.22))).toVar();
      plate.assign(smoothstep(0.09, 0.0, d.y.sub(d.x)).mul(smoothstep(0.08, 0.02, wide)).mul(loose.oneMinus()));
      lit.assign(mix(lit, 0.3, plate.mul(0.6)));
    });
    color.assign(tone.mul(exp2(patch)).mul(mix(float(1), small.w.mul(0.5).add(0.5), strong)).mul(plate.mul(0.16).add(1)));
  });
  return Sand(normal, lit, sky, color);
})().toVar();

