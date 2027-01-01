// What everything that people built is made of (p.19). Wood, zinc, paint, plastic, tin and the rest lie on top of each other
// like a stack of paper: two pictures with twelve sheets each, made by art/things_textures.py. So one material is enough for
// every rail, post and house, everything that stands still can be put together, and the graphics chip gets few things to draw.
//
// Every corner brings along (things/pile.js):
//   uv     where on its sheet it lies
//   color  red, green, blue of what was painted or stained, and how much of the sky it can see (its corners and gaps are darker)
//   what   the number of its sheet, how worn the paint is, how much it glows, and one number that is free

import * as THREE from 'three/webgpu';
import { abs, attribute, float, max, mix, normalMap, positionGeometry, saturate, smoothstep, sqrt, texture, uniform, uniformArray, uv, vec3 } from 'three/tsl';

const BASE = `${import.meta.env?.BASE_URL ?? './'}real/`;
const SIDE = 1024; // pixels

/** The sheets in the order they lie, and for each of them: how much it is a metal with paint on it and without, how rough it is where the paint is gone, and whether the color only belongs to the paint. */
export const SHEETS = {
  wood: [0, 0, 0.9, 0],
  boards: [0, 0, 0.9, 0],
  bark: [0, 0, 0.95, 0],
  zinc: [0.72, 0.72, 0.5, 0],
  paint: [0, 0.35, 0.78, 1],
  slide: [0, 1, 0.3, 1],
  plastic: [0, 0, 0.5, 0],
  tin: [0.55, 0.55, 0.6, 0],
  weave: [0, 0, 0.9, 0],
  stone: [0, 0, 0.9, 0],
  snow: [0, 0, 0.9, 0],
  bits: [0, 0, 0.5, 0],
};
const NAMES = Object.keys(SHEETS);
export const sheetOf = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const GLOW = 14; // how bright something is that glows as much as it can, in the same numbers as the sun (light.js)

const blank = (r, g, b) => {
  const t = new THREE.DataArrayTexture(new Uint8Array(NAMES.length * 4).map((_, i) => [r, g, b, 255][i % 4]), 1, 1, NAMES.length);
  t.needsUpdate = true;
  return t;
};
const colors = texture(blank(190, 190, 190));
const shapes = texture(blank(128, 128, 190));
/** Small squares around the camera show everything there is to see. `size` of a square and how far its middle may be away, in meters. */
export const NEAR = { size: 60, far: 150 };
/** Where the camera is. */
export const eye = uniform(new THREE.Vector3());
/** 0 to 1: lamps that are warming up. */
export const warmth = uniform(1);

let asked = null;
/** Fetch both pictures, once. Without a browser there are none, and everything stays gray. */
export function fetchSheets() {
  if (typeof document === 'undefined') return Promise.resolve();
  asked ||= Promise.all([stack('things_color', true), stack('things_shape', false)]).then(([c, s]) => {
    colors.value = c;
    shapes.value = s;
  });
  return asked;
}

async function stack(name, seen) {
  const r = await fetch(`${BASE}${name}.webp`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const image = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const deep = image.height / SIDE;
  const data = new Uint8Array(SIDE * SIDE * 4 * deep);
  const canvas = new OffscreenCanvas(SIDE, SIDE);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < deep; i++) {
    pen.clearRect(0, 0, SIDE, SIDE);
    pen.drawImage(image, 0, i * SIDE, SIDE, SIDE, 0, 0, SIDE, SIDE);
    data.set(pen.getImageData(0, 0, SIDE, SIDE).data, i * SIDE * SIDE * 4);
  }
  image.close();
  const t = new THREE.DataArrayTexture(data, SIDE, SIDE, deep);
  t.colorSpace = seen ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** One sheet as it lies there: its color, and its shape. */
export const sheet = (name, at) => ({ color: colors.sample(at).depth(sheetOf[name]), shape: shapes.sample(at).depth(sheetOf[name]) });

/** The nodes of a material for things: whoever draws something of his own with these sheets begins here. */
export function surface({ at = uv(), what = attribute('what', 'vec4'), paint = attribute('color', 'vec4') } = {}) {
  const number = what.x.mul(255).add(0.5).toInt();
  const c = colors.sample(at).depth(number).toVar();
  const s = shapes.sample(at).depth(number).toVar();
  const kind = uniformArray(NAMES.map((n) => new THREE.Vector4(...SHEETS[n])), 'vec4').element(number).toVar();
  const tint = paint.xyz.mul(paint.xyz).toVar();
  const hold = c.a.mul(2).sub(1).toVar();
  const painted = smoothstep(what.y.sub(0.05), what.y.add(0.05), hold.add(0.0001)).toVar(); // 1 where paint is left
  // Paint hides what is under it. Everything else is only stained, and its own pattern stays.
  const over = mix(c.rgb, tint, painted);
  const color = mix(c.rgb.mul(tint), over, kind.w);
  const tip = s.xy.mul(2).sub(1);
  const normal = normalMap(vec3(s.xy, sqrt(saturate(tip.dot(tip).oneMinus())).mul(0.5).add(0.5)));
  return {
    color,
    normal,
    roughness: mix(mix(kind.z, s.z, 0.35), s.z, mix(float(1), painted, kind.w)),
    metalness: mix(kind.y, kind.x, painted),
    shade: paint.w,
    hold: saturate(hold), // on the sheet of small parts: where a net is, and where its holes are
    glow: tint.mul(c.rgb).mul(what.z.mul(GLOW)),
  };
}

/** The simple version of something folds up into one point while the better one is drawn (things.js: both). */
function unlessNear() {
  const home = attribute('home', 'vec2');
  const off = abs(home.add(0.5).mul(NEAR.size).sub(eye.xz));
  return max(off.x, off.y).lessThan(NEAR.far).select(vec3(0, 0, 0), positionGeometry);
}

let shared = null;
/** The one material for everything that is drawn the plain way. */
export const thingsLook = () => (shared ||= makeThingsLook());

/** A new one of the same kind, for whoever moves its corners in a way of his own. */
export function makeThingsLook() {
  const look = new THREE.MeshStandardNodeMaterial();
  look.positionNode = unlessNear();
  const s = surface();
  look.colorNode = s.color;
  look.normalNode = s.normal;
  look.roughnessNode = s.roughness;
  look.metalnessNode = s.metalness;
  look.aoNode = s.shade;
  look.emissiveNode = s.glow.mul(warmth);
  return look;
}
