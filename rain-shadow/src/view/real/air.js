// The air of the evening: crystals that float through the light, snow that drifts along the ground in a gust, and now and
// then a branch that lets go of its snow. Gentle, because the evening is calm.

import { makeRandom } from '../../sim/random.js';
import * as W from '../../sim/world.js';
import { makeCrystals } from './air-crystals.js';
import { makeDrift } from './air-drift.js';
import { makeLens } from './air-lens.js';
import { makeVeil } from './air-veil.js';
import { wind } from './wind.js';

const LETS_GO = 20; // seconds, about, until the next branch does
const NEAR = 14; // meters. Closer than that it would look as if you had done it
const FAR = 62;

export function makeWeather(scene, spray) {
  const random = makeRandom(77);
  const crystals = makeCrystals(scene, random);
  const lens = makeLens(scene, random);
  const blow = { x: 0, y: 0, z: 0 };
  let drifts = []; // what only shows itself in a gust
  let wait = LETS_GO * 0.4;

  /** A spruce somewhere in the picture, and the snow on one of its branches. Looks at one patch of forest, once. */
  function letGo(camera) {
    const e = camera.matrixWorld.elements;
    const turn = (random() - 0.5) * 0.9;
    const far = NEAR + (FAR - NEAR) * random();
    const l = Math.hypot(e[8], e[10]) || 1;
    const x = camera.position.x - ((e[8] * Math.cos(turn) - e[10] * Math.sin(turn)) / l) * far;
    const z = camera.position.z - ((e[10] * Math.cos(turn) + e[8] * Math.sin(turn)) / l) * far;
    const list = W.trees(Math.floor(x / W.WOODS), Math.floor(z / W.WOODS));
    let best = -1;
    let least = 12 * 12;
    for (let k = 0; k < list.length; k += 5) {
      const d = (list[k] - x) ** 2 + (list[k + 2] - z) ** 2;
      if (d < least) {
        least = d;
        best = k;
      }
    }
    if (best < 0) return false;
    const [tx, ty, tz, tall] = [list[best], list[best + 1], list[best + 2], list[best + 3]];
    // On the side you can see, more or less.
    spray.letGo(tx, ty + tall * (0.45 + 0.3 * random()), tz, 0.5 + 0.5 * random(), Math.atan2(camera.position.z - tz, camera.position.x - tx) + (random() - 0.5) * 2);
    weather.letsGo?.(tx, ty, tz);
    return true;
  }

  /** Is there a gust anywhere you could see it? Looks at 40 spots in wider and wider circles. */
  function gusty(p) {
    for (let i = 0; i < 40; i++) {
      const r = 135 * Math.sqrt((i + 0.5) / 40);
      if (wind.at(p.x + Math.cos(i * 2.4) * r, p.z + Math.sin(i * 2.4) * r, blow) > 0.02) return true;
    }
    return false;
  }

  const weather = {
    /** Called with the place of a tree that lets go by itself, so that the forest can move its branches. */
    letsGo: null,
    /** No loose snow along the ground and no crystals, to save time. */
    still: false,

    async load() {
      drifts = await Promise.all([makeDrift(scene), makeVeil(scene)]);
    },

    tell(type, a) {
      lens.tell(type, a);
    },

    update(s, dt, camera) {
      const gust = gusty(camera.position);
      for (let i = 0; i < drifts.length; i++) drifts[i].visible = gust && !weather.still;
      wind.at(camera.position.x, camera.position.z, blow);
      crystals.mesh.visible = !weather.still;
      crystals.update(dt, blow, s.v);
      lens.update(s, dt);
      // Snow lies on the trees on this side of the mountain only.
      wait -= dt;
      if (wait < 0 && dt > 0) wait = !s.sand && letGo(camera) ? LETS_GO * (0.6 + 0.8 * random()) : 1;
    },

    clear() {
      lens.clear();
      wait = LETS_GO * 0.4;
    },
  };
  return weather;
}
