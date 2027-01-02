// Seven pieces of snow, close up, that repeat without a seam (art/snow.py made them). They travel as gray pictures, four
// below each other, and lie in one texture with seven layers, so the whole snow material needs a single one for all of them.
//
// What a point of a layer knows: red and green are how steep it is along x and z, blue is how high the sun has to stand
// to get down to it, and alpha is how much of the sky it sees.

import * as THREE from 'three/webgpu';
import { letGo, pixels } from './files.js';
import { STRIP } from './snowlanes.js';

export const LAYERS = ['corduroy', 'skied', 'powder', 'cut', 'worn', 'drift', 'crumbs'];
export const LAYER = Object.fromEntries(LAYERS.map((name, i) => [name, i]));
const SIZE = 1024;
const PLANE = SIZE * SIZE;

const data = new Uint8Array(PLANE * 4 * LAYERS.length);
for (let i = 0; i < data.length; i += 4) {
  data[i] = data[i + 1] = 128; // flat, in the sun, under an open sky, until the pictures are here
  data[i + 3] = 255;
}
export const tiles = new THREE.DataArrayTexture(data, SIZE, SIZE, LAYERS.length);
tiles.format = THREE.RGBAFormat;
tiles.type = THREE.UnsignedByteType;
tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
tiles.minFilter = THREE.LinearMipmapLinearFilter;
tiles.magFilter = THREE.LinearFilter;
tiles.generateMipmaps = true;
tiles.anisotropy = 8;

/**
 * And one picture of the whole run at Pour, seen from above, after a day of skiing (art/snow_run.py). The same, only that
 * alpha says how worn the corduroy is.
 */
export const RUN = { x0: -548, z0: -36, long: 580, wide: 72, steep: 0.5, high: 0.5 };
const [LONG, TALL] = [2048, 1024];
/** Below it in the same texture lie the lanes of the south side as strips (snowlanes.js). This much of it is Pour. */
export const POUR = TALL / (TALL + STRIP.picture[1]);
const day = new Uint8Array(LONG * (TALL + STRIP.picture[1]) * 4);
for (let i = 0; i < day.length; i += 4) day[i] = day[i + 1] = 128;
export const run = new THREE.DataTexture(day, LONG, TALL + STRIP.picture[1], THREE.RGBAFormat);
run.minFilter = THREE.LinearMipmapLinearFilter;
run.magFilter = THREE.LinearFilter;
run.generateMipmaps = true;
run.anisotropy = 8;

/** And the cut sides of Pour's kicker (art/snow_kicker.py), all four walls in one picture of so many meters. The same as a layer. */
export const CUTS = { long: LONG * 0.0092, tall: TALL * 0.0092 };
const cuts = new Uint8Array(LONG * TALL * 4);
for (let i = 0; i < cuts.length; i += 4) {
  cuts[i] = cuts[i + 1] = 128;
  cuts[i + 3] = 191;
}
export const kicker = new THREE.DataTexture(cuts, LONG, TALL, THREE.RGBAFormat);
kicker.minFilter = THREE.LinearMipmapLinearFilter;
kicker.magFilter = THREE.LinearFilter;
kicker.generateMipmaps = true;
kicker.anisotropy = 8;

/** Four gray pictures below each other become the four numbers of each point in `to`, from number `start` on. */
async function unpack(name, wide, tall, to, start) {
  const picture = await pixels(`snow_${name}`);
  const pen = new OffscreenCanvas(wide, tall).getContext('2d', { willReadFrequently: true });
  for (let part = 0; part < 4; part++) {
    pen.drawImage(picture, 0, part * tall, wide, tall, 0, 0, wide, tall);
    const from = pen.getImageData(0, 0, wide, tall).data;
    for (let i = 0, o = start + part; i < from.length; i += 4, o += 4) to[o] = from[i];
  }
  picture.close();
}

/** Fetch all of them. Done once, behind the opening photo. */
export async function loadTiles() {
  const got = await Promise.allSettled([...LAYERS.map((name, layer) => unpack(name, SIZE, SIZE, data, layer * PLANE * 4)), unpack('run', LONG, TALL, day, 0), unpack('south', ...STRIP.picture, day, LONG * TALL * 4), unpack('kicker', LONG, TALL, cuts, 0)]);
  tiles.needsUpdate = run.needsUpdate = kicker.needsUpdate = true;
  for (const t of [tiles, run, kicker]) letGo(t);
  const lost = got.find((g) => g.reason);
  if (lost) throw lost.reason; // the others are there all the same
}
