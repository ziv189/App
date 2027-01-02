// Brings in what was made in Blender (art/). The page the game lives on only serves pictures and JSON, so lists of numbers
// travel as text inside JSON files (art/export.py). Everything is fetched and made once, behind the opening photo.
//
// All files are asked for at once, as soon as the page is open, so that they come in while the mountain is being built
// (play.js). If one doesn't come, it is asked for once more. What to do without it is up to whoever wanted it.

import * as THREE from 'three/webgpu';
import { list, loosen } from './loose.js';
import { canPress, press } from './press.js';

const BASE = `${import.meta.env?.BASE_URL ?? './'}real/`;
/** Every file there is, and how many bytes it has. vite.config.js looks that up. */
const SIZES = typeof __REAL_FILES__ === 'undefined' ? {} : __REAL_FILES__;
const QUIET = 20000; // ms without a single byte: then it won't come any more
const AGAIN = 800; // ms to wait before asking once more

const all = Object.values(SIZES).reduce((a, b) => a + b, 0);
let here = 0; // bytes that have arrived
const coming = new Map();

/** How much of everything has arrived, 0 to 1. */
export const arrived = () => (all ? Math.min(1, here / all) : 1);
/** Ask for everything. Nobody has to wait for it here. */
export const fetchAll = () => Object.keys(SIZES).forEach((file) => get(file).catch(() => {}));

/** One file as a Blob. Ask as often as you like, it is fetched only once. */
function get(file) {
  if (!coming.has(file)) coming.set(file, ask(file).catch(() => wait(AGAIN).then(() => ask(file))));
  return coming.get(file);
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function ask(file) {
  const stop = new AbortController();
  let bell = setTimeout(() => stop.abort(), QUIET);
  let got = 0;
  try {
    const r = await fetch(BASE + file, { signal: stop.signal });
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    const type = file.endsWith('.json') ? 'application/json' : 'image/webp';
    if (!r.body) return await r.blob();
    const pieces = [];
    const reader = r.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(bell);
      bell = setTimeout(() => stop.abort(), QUIET);
      pieces.push(value);
      got += value.length;
      here += value.length;
    }
    return new Blob(pieces, { type });
  } catch (e) {
    here -= got;
    throw Object.assign(new Error(`${file} did not come: ${e.message}`), { missing: file });
  } finally {
    clearTimeout(bell);
  }
}

/** The pixels of a picture, exactly as they were saved. Close it when you have read them. */
export async function pixels(name) {
  const file = `${name}.webp`;
  const blob = await get(file);
  coming.delete(file); // it is only needed once
  return createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
/** What is in a JSON file. */
export async function json(name) {
  const file = `${name}.json`;
  const blob = await get(file);
  coming.delete(file);
  return loosen(await new Response(blob).json());
}

/** As soon as the graphics chip has a picture, the main memory doesn't need it any more. */
export function letGo(t) {
  t.onUpdate = () => {
    t.onUpdate = null;
    const { image } = t;
    if (image?.close) {
      t.image = { width: image.width, height: image.height };
      image.close();
    } else if (image?.data) image.data = null;
    for (const copy of t.mipmaps ?? []) copy.data = null;
  };
  return t;
}

const known = new Map();
const once = (key, make) => {
  if (!known.has(key)) known.set(key, make());
  return known.get(key);
};

/**
 * A model: { parts: [{ material, geometry }], extra }. `material` is the name it had in Blender. What it looks like is up
 * to whoever asked for it.
 */
export const model = (name) => once(`model ${name}`, async () => {
  const { parts, extra } = await json(name);
  return {
    extra,
    parts: parts.map((p) => {
      const g = new THREE.BufferGeometry();
      const q = list(p.place, Uint16Array);
      const place = new Float32Array(q.length);
      const k = p.size / 65535;
      for (let i = 0; i < q.length; i++) place[i] = q[i] * k + p.low[i % 3];
      g.setAttribute('position', new THREE.BufferAttribute(place, 3));
      const n = list(p.normal, Int8Array);
      const normal = new Int8Array((n.length / 3) * 4);
      for (let i = 0, o = 0; i < n.length; i += 3, o += 4) normal.set(n.subarray(i, i + 3), o);
      g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
      if (p.uv) {
        const u = list(p.uv, Uint16Array);
        const uv = new Float32Array(u.length);
        const s = p.uvRange[2] / 65535;
        // Pictures are read from top to bottom, Blender counts from the bottom.
        for (let i = 0; i < u.length; i += 2) {
          uv[i] = u[i] * s + p.uvRange[0];
          uv[i + 1] = 1 - (u[i + 1] * s + p.uvRange[1]);
        }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      }
      if (p.uv2) g.setAttribute('uv1', new THREE.BufferAttribute(list(p.uv2, Uint16Array).slice(), 2, true));
      if (p.color) g.setAttribute('color', new THREE.BufferAttribute(list(p.color, Uint8Array).slice(), 4, true));
      g.setIndex(new THREE.BufferAttribute(p.corners > 65535 ? list(p.index, Uint32Array).slice() : list(p.index, Uint16Array).slice(), 1));
      g.computeBoundingSphere();
      return { material: p.material, geometry: g };
    }),
  };
});

/** Numbers as half floats: { shape, list, ...whatever else was written down }. */
export const numbers = (name) => once(`numbers ${name}`, async () => {
  const { half, ...rest } = await json(name);
  return { ...rest, list: list(half, Uint16Array) };
});

/**
 * Pictures that are packed tight on the graphics chip (press.js), to a quarter of their size. The others hold four numbers
 * that have nothing to do with each other, or a long soft evening sky, and would suffer. `plain` ones have nothing in their
 * fourth number.
 */
const PACKED = {
  shade: { plain: true }, spruce_sheet: {}, spruce_shape: { plain: true }, spruce_sky: {}, spruce_sun: { plain: true },
  things_color: {}, things_shape: { plain: true }, skier_black: { plain: true }, skier_white: { plain: true },
};

/**
 * A picture as a texture. `seen` is true for colors, false for plain numbers like normals and heights. It repeats unless
 * you say otherwise. `deep` is how many square sheets lie below each other in it: they become a stack. `first` may look at
 * the picture before it goes to the graphics chip.
 */
export const picture = (name, { seen = true, repeat = true, sharp = 8, deep = 1, first = null } = {}) => once(`picture ${name}`, async () => {
  const image = await pixels(name);
  first?.(image);
  let t;
  if (canPress() && PACKED[name]) {
    t = await press(image, { deep, seen, ...PACKED[name] });
    image.close();
  } else if (deep > 1) t = stack(image, deep);
  else {
    t = new THREE.Texture(image);
    t.generateMipmaps = true;
  }
  t.name = name;
  t.flipY = false;
  t.colorSpace = seen ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = sharp;
  t.needsUpdate = true;
  return letGo(t);
});

/** Square sheets that lie below each other in one picture, as a stack. */
function stack(image, deep) {
  const side = image.width;
  const data = new Uint8Array(side * side * 4 * deep);
  const pen = new OffscreenCanvas(side, side).getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < deep; i++) {
    pen.clearRect(0, 0, side, side);
    pen.drawImage(image, 0, i * side, side, side, 0, 0, side, side);
    data.set(pen.getImageData(0, 0, side, side).data, i * side * side * 4);
  }
  image.close();
  const t = new THREE.DataArrayTexture(data, side, side, deep);
  t.generateMipmaps = true;
  return t;
}
