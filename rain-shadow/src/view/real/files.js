// Brings in what was made in Blender (art/). The page the game lives on only serves pictures and JSON, so lists of numbers
// travel as text inside JSON files (art/export.py). Everything is fetched and made once, behind the opening photo.

import * as THREE from 'three/webgpu';

const BASE = `${import.meta.env?.BASE_URL ?? './'}real/`;

const raw = (text) => {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
  const s = atob(text);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
};
/** A packed list as the numbers it was: Uint16Array, Int8Array and so on. */
const list = (text, Kind) => {
  const b = raw(text);
  return new Kind(b.buffer, b.byteOffset, b.byteLength / Kind.BYTES_PER_ELEMENT);
};

const known = new Map();
const once = (key, make) => {
  if (!known.has(key)) known.set(key, make());
  return known.get(key);
};

async function json(name) {
  const r = await fetch(`${BASE}${name}.json`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.json();
}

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
 * A picture as a texture. `seen` is true for colors, false for plain numbers like normals and heights. It repeats unless
 * you say otherwise.
 */
export const picture = (name, { seen = true, repeat = true, sharp = 8 } = {}) => once(`picture ${name}`, async () => {
  const r = await fetch(`${BASE}${name}.webp`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const image = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(image);
  t.flipY = false;
  t.colorSpace = seen ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = sharp;
  t.needsUpdate = true;
  return t;
});
