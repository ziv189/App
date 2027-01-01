// A camera gets used to the light: a little brighter between the trees or with the sun behind it, a little darker on open
// snow and toward the sun, within half a second and by no more than two thirds of a stop (p.14). How light it is around
// the skier comes from the same picture that shades the ground, kept small in memory, so nothing has to be fetched back
// from the graphics chip.

import { EXPOSURE, FOG_TOP, WIDE as MAP } from './light.js';

const FAR = 4; // meters for each number
const LONG = MAP.long / FAR;
const WIDE = MAP.wide / FAR;
const MOST = 1 / 3; // stops up or down
const QUICK = 7; // it has done 97% of the way after half a second

/** The light on the ground, one number for every few meters: 255 in the sun, 0 in the shade. */
export function smallLight(image) {
  const c = new OffscreenCanvas(LONG, WIDE).getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, ...MAP.at, MAP.long * MAP.px, MAP.wide * MAP.px, 0, 0, LONG, WIDE);
  const all = c.getImageData(0, 0, LONG, WIDE).data;
  return Uint8Array.from({ length: LONG * WIDE }, (_, i) => all[i * 4]);
}

export function makeEye(light, exposure) {
  let at = 0;

  /** 1 in the sun, 0 in the shade. */
  function sun(x, z) {
    const i = Math.round((x - MAP.x0) / FAR - 0.5);
    const j = Math.round((z - MAP.z0) / FAR - 0.5);
    return i < 0 || j < 0 || i >= LONG || j >= WIDE ? 1 : light[j * LONG + i] / 255;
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
