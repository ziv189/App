// A camera gets used to the light: a little brighter between the trees or with the sun behind it, a little darker on open
// snow and toward the sun, within half a second and by no more than two thirds of a stop (p.14). How light it is around
// the skier comes from the same picture that shades the ground, kept small in memory, so nothing has to be fetched back
// from the graphics chip.

import { EXPOSURE, FAR as ALL, FOG_TOP, WIDE as MAP } from './light.js';

const FAR = 4; // meters for each number around Pour
const COARSE = 16; // and for the whole mountain
const MOST = 1 / 3; // stops up or down
const QUICK = 7; // it has done 97% of the way after half a second

/** The light on the ground, one number for every few meters: 255 in the sun, 0 in the shade. */
function small(image, map, far) {
  const [long, wide] = [map.long / far, map.wide / far];
  const c = new OffscreenCanvas(long, wide).getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, ...(map.at ?? [0, 0]), map.long * map.px, map.wide * map.px, 0, 0, long, wide);
  const all = c.getImageData(0, 0, long, wide).data;
  return Uint8Array.from({ length: long * wide }, (_, i) => all[i * 4]);
}
/** From the two pictures of light.js: around Pour, and the whole mountain. */
export const smallLight = (image) => small(image, MAP, FAR);
export const wholeLight = (image) => small(image, ALL, COARSE);

export function makeEye(light, exposure, whole = null) {
  let at = 0;

  /** Between four of its numbers, or -1 outside of the map. In steps of a few meters the picture would pump as you ski. */
  function read(list, map, far, x, z) {
    const long = map.long / far;
    const wide = map.wide / far;
    const u = (x - map.x0) / far - 0.5;
    const v = (z - map.z0) / far - 0.5;
    const i = Math.floor(u);
    const j = Math.floor(v);
    if (i < 0 || j < 0 || i + 1 >= long || j + 1 >= wide) return -1;
    const a = u - i;
    const b = v - j;
    const o = j * long + i;
    return ((list[o] * (1 - a) + list[o + 1] * a) * (1 - b) + (list[o + long] * (1 - a) + list[o + long + 1] * a) * b) / 255;
  }
  /** 1 in the sun, 0 in the shade. */
  function sun(x, z) {
    let v = read(light, MAP, FAR, x, z);
    if (v < 0 && whole) v = read(whole, ALL, COARSE, x, z);
    return v < 0 ? 1 : v;
  }

  /**
   * `p` is the skier, `toward` is 1 when the camera looks into the sun and 0 when it looks away. What lies ahead counts
   * more: most of them ski west, and so does the camera.
   */
  function adapt({ x, y, z }, toward, dt) {
    const dry = Math.min(1, Math.max(0, (y - FOG_TOP + 14) / 26)); // no sun in the fog (light.js)
    const sunny = (dry * (sun(x, z) * 2 + sun(x - 12, z - 7) + sun(x - 12, z + 7) + sun(x - 26, z) * 2)) / 6;
    const want = (0.5 - sunny * 0.62 - toward * 0.38) * 2 * MOST;
    at = dt > 0 ? want + (at - want) * Math.exp(-QUICK * dt) : want;
    exposure.value = EXPOSURE * 2 ** at;
  }
  return { adapt, sun };
}
