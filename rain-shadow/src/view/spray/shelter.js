// Puffs stand in each other's light. That is what makes a wall of snow gold at its rim and violet in its middle. For every
// new puff this looks once, at its birth, which of the others will be between it and the sun a moment from now.

import { FREE, TOWARD_SUN } from './light.js';

const MANY = 72; // the last ones. Older ones have thinned out
const WIDE = 6; // where it will be, how far it reaches, how much snow it is, when it was born
const SOON = 0.25; // seconds
const OLD = 0.9;
const LEAST = 0.4; // light finds its way around, and snow swallows none of it

export function makeShelter() {
  const list = new Float64Array(MANY * WIDE);
  let next = 0;
  return {
    /** How much of the sun is left for a puff that flies from p with v, 0 to 1. After that it stands in the way of others. */
    enter(p, v, drag, falls, reach, snow, now) {
      const far = (1 - Math.exp(-drag * SOON)) / drag;
      const x = p.x + v.x * far;
      const y = p.y + v.y * far - falls * SOON;
      const z = p.z + v.z * far;
      let sum = 0;
      for (let o = 0; o < list.length; o += WIDE) {
        if (now - list[o + 5] > OLD || list[o + 4] === 0) continue;
        const a = list[o] - x;
        const b = list[o + 1] - y;
        const c = list[o + 2] - z;
        const ahead = a * TOWARD_SUN.x + b * TOWARD_SUN.y + c * TOWARD_SUN.z;
        if (ahead <= 0) continue;
        const beside = (a * a + b * b + c * c - ahead * ahead) / (list[o + 3] * list[o + 3]);
        if (beside < 1) sum += list[o + 4] * (1 - beside);
      }
      const o = next * WIDE;
      next = (next + 1) % MANY;
      list[o] = x;
      list[o + 1] = y;
      list[o + 2] = z;
      list[o + 3] = reach;
      list[o + 4] = snow;
      list[o + 5] = now;
      return LEAST + (1 - LEAST) * Math.exp(-FREE * sum);
    },

    clear() {
      list.fill(0);
    },
  };
}
