// Brings in the skier that was made in Blender (art/skier.py): lists of numbers and a few pictures, still without any look.

import * as THREE from 'three/webgpu';

const BASE = `${import.meta.env?.BASE_URL ?? './'}real/`;

/** A packed list as the numbers it was. */
function list(text, Kind) {
  const s = atob(text);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new Kind(b.buffer);
}

/** Places as three numbers each, with room for a fourth, because the graphics chip reads them in fours. */
function places({ low, size, place }) {
  const q = list(place, Uint16Array);
  const out = new Float32Array((q.length / 3) * 4);
  for (let i = 0, o = 0; i < q.length; i++) {
    out[o++] = (q[i] * size) / 65535 + low[i % 3];
    if (i % 3 === 2) out[o++] = 1;
  }
  return out;
}

/** For every moving point its four neighbors, two in a number, and its own number among the points you see. */
function nearby(near, full) {
  const out = new Uint32Array(full.length * 4);
  for (let i = 0; i < full.length; i++) out.set([near[i * 2], near[i * 2 + 1], full[i]], i * 4);
  return out;
}

export async function loadSkier() {
  const r = await fetch(`${BASE}skier.json`);
  if (!r.ok) throw new Error(`skier: ${r.status}`);
  const { cloth: c, gear: g } = await r.json();
  return {
    cloth: {
      points: c.points, corners: c.corners,
      place: places(c), // three times all points: how they hang in each of the three poses
      hold: list(c.hold, Uint32Array), share: list(c.share, Uint32Array), part: list(c.part, Uint32Array), // four bytes in one number
      around: list(c.around, Uint16Array),
      few: c.few, near: nearby(list(c.near, Uint32Array), list(c.full, Uint16Array)), draw: c.draw, parents: list(c.parents, Uint32Array), air: list(c.air, Uint32Array), // what the chip moves, see skierflow.js
      point: list(c.point, Uint16Array), side: list(c.side, Uint16Array), uv: list(c.uv, Uint16Array), index: list(c.index, Uint16Array),
    },
    gear: {
      corners: g.corners,
      place: places(g), normal: list(g.normal, Int8Array), uv: list(g.uv, Uint16Array),
      hold: list(g.hold, Uint8Array), share: list(g.share, Uint8Array), index: list(g.index, Uint16Array),
    },
  };
}

/**
 * Several gray pictures on one sheet, `across` of them in a row and `down` rows. Gray keeps every pixel sharp, where a colored
 * picture would keep only half of them. Four go into one texture.
 */
export async function loadSheet(name, across, down) {
  const r = await fetch(`${BASE}${name}.webp`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const image = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const wide = image.width / across;
  const high = image.height / down;
  const canvas = new OffscreenCanvas(wide, high);
  const to = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  const textures = [];
  let data = null;
  for (let n = 0; n < across * down; n++) {
    if (n % 4 === 0) {
      data = new Uint8Array(wide * high * 4);
      const t = new THREE.DataTexture(data, wide, high, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = 4;
      t.needsUpdate = true;
      textures.push(t);
    }
    to.drawImage(image, (n % across) * wide, Math.floor(n / across) * high, wide, high, 0, 0, wide, high);
    const from = to.getImageData(0, 0, wide, high).data;
    for (let i = n % 4, j = 0; i < data.length; i += 4, j += 4) data[i] = from[j];
  }
  image.close();
  return textures;
}
