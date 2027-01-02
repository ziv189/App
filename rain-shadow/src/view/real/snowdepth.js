// How far skis, hands and bodies go into the snow, in meters. It depends on how hard the snow is, on how much weight is on
// the ski, on its edge, and in powder on the speed: a fast ski floats up.

import { SURFACE_BY_ID, SURFACES } from '../../sim/numbers.js';
import { ramp } from '../../sim/vec.js';

/**
 * `flat`: how deep a flat ski with your weight on it goes. `edge`: how much deeper its edge goes when it stands up.
 * `hit`: and how much deeper a hard landing. `aside`: how much of the snow is pushed away and not pressed together.
 * `holds`, `stands`: the steepest slope of loose snow and the steepest wall, as tangents.
 */
const SNOW = {
  groomed: { flat: 0.006, edge: 0.03, hit: 0.03, aside: 0.8, holds: 0.95, stands: 8 },
  salted: { flat: 0.005, edge: 0.024, hit: 0.025, aside: 0.8, holds: 0.95, stands: 8 },
  hardpack: { flat: 0.012, edge: 0.026, hit: 0.03, aside: 0.8, holds: 0.95, stands: 8 },
  ice: { flat: 0.001, edge: 0.007, hit: 0.01, aside: 0.9, holds: 0.9, stands: 20 },
  sugar: { flat: 0.035, edge: 0.05, hit: 0.06, aside: 0.7, holds: 0.9, stands: 4 },
  slab: { flat: 0.05, edge: 0.06, hit: 0.07, aside: 0.5, holds: 0.9, stands: 4 },
  powder: { flat: 0.17, edge: 0.11, hit: 0.12, aside: 0.45, holds: 0.7, stands: 1.5 },
};
/** By the number of the surface, or null for everything that isn't snow. */
const BY_ID = SURFACE_BY_ID.map((surface) => {
  const name = Object.keys(SURFACES).find((key) => SURFACES[key] === surface);
  return SNOW[name] ?? null;
});

export const snowOf = (id) => BY_ID[id];

/** How deep the edge of this ski goes: `side` is -1 for the left one and 1 for the right one, `hit` 0 to 1 after a landing. */
export function depthOf(s, side, hit = 0) {
  const snow = BY_ID[s.surface];
  if (snow === null || s.mode !== 0) return 0;
  const load = Math.min(2.2, (((side < 0 ? s.loadL : s.loadR) * s.press) / 4.9)); // 1 is standing still
  if (load < 0.06) return 0;
  const edge = Math.abs(Math.sin(side < 0 ? s.edgeL : s.edgeR));
  const floats = 1 - 0.42 * ramp(s.speed, 3, 16) * ramp(snow.flat, 0.02, 0.15);
  return (snow.flat + snow.edge * edge) * Math.sqrt(load) * floats + snow.hit * hit;
}

/**
 * How deep the skier as a whole sits in the snow, in meters. Body.js has to draw them that much lower, or the skis hang over
 * their own grooves. Answers a function to call once for every picture: snow gives way within a tenth of a second.
 */
export function makeSink() {
  let now = 0;
  let cuts = -1;
  return (s, dt) => {
    const snow = BY_ID[s.surface];
    const deep = snow === null || snow.flat < 0.02 ? 0 : s.mode === 0 ? 0.5 * (depthOf(s, -1) + depthOf(s, 1)) : s.mode === 2 ? snow.flat * 0.8 : 0;
    now = s.cuts === cuts ? now + (deep - now) * (1 - Math.exp(-dt / (s.mode === 1 ? 0.04 : 0.09))) : deep;
    cuts = s.cuts;
    return now;
  };
}
