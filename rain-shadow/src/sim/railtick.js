// When a ski goes over a kink (p.43). Nothing in the skiing depends on this: it is for ears and hands. Your two skis stand
// more than half a meter apart along the rail, so every kink comes twice.

import { rails } from './land/rails.js';
import { clamp } from './vec.js';

const LEAST = 0.07; // radians. Less than four degrees is no kink
const SKIS = [0.4, -0.22]; // meters before you and behind you where the boots stand (view/body/railposes.js)
const FULL = 2.6; // m/s that a kink throws you up or down by for the loudest tick there is

const known = new Map(); // for every rail: [meters along it, radians it bends, up is +], one after the other

function kinksOf(r) {
  const list = [];
  const steep = (i) => Math.atan2(r.y[i] - r.y[i - 1], Math.hypot(r.x[i] - r.x[i - 1], r.z[i] - r.z[i - 1]));
  for (let i = 1; i < r.count - 1; i++) {
    const bend = steep(i + 1) - steep(i);
    if (Math.abs(bend) > LEAST) list.push(r.s[i], bend);
  }
  return Float64Array.from(list);
}

/**
 * Somebody who listens to one skier: call it once a frame with the newest shot. It answers how hard a ski has just gone
 * over a kink, 0 to 1, below zero where the rail falls away.
 */
export function makeTicks() {
  for (const r of rails) if (!known.has(r)) known.set(r, kinksOf(r)); // now, so that nothing is made while you ski
  let on = null;
  let was = 0;
  return (s) => {
    const rail = s.mode === 3 ? s.rail : null;
    const at = s.railAt;
    const before = was;
    was = at;
    if (rail !== on) {
      on = rail;
      return 0;
    }
    if (rail === null || at === before) return 0;
    const kinks = known.get(rail);
    if (kinks === undefined) return 0;
    const way = at > before ? 1 : -1;
    for (let i = 0; i < kinks.length; i += 2) {
      for (let j = 0; j < 2; j++) {
        const far = (kinks[i] - way * SKIS[j] - before) * way; // meters that this ski had still to go a frame ago
        if (far > 0 && far <= (at - before) * way) return clamp((kinks[i + 1] * way * s.speed) / FULL, -1, 1);
      }
    }
    return 0;
  };
}
