// Shoelace, a place of our own: a ledge that runs down across two open chutes and cuts through three ribs of rock, turns
// round in a bank and comes back below itself. In every chute a piece of it has slid away, and that is what you jump.

import { curve } from '../frames.js';
import { lay, lipOn, spot, strew } from './sock-ground.js';
import { foot, wall } from './sock-pair.js';

// Map points with the height of the ledge over the sea.
const PATH = [
  [3182, 2872, 2668], [3186, 2945, 2644], [3190, 3020, 2622], [3205, 3135, 2588], [3196, 3238, 2561], [3190, 3318, 2542], // down across
  [3199, 3348, 2534], [3222, 3362, 2525], [3247, 3350, 2516], [3270, 3318, 2508], // the bank
  [3322, 3238, 2487], [3384, 3135, 2464], [3422, 3062, 2448], [3462, 3030, 2428], [3505, 3018, 2402], // and back
];
const lace = curve(PATH, 5);

const at = (X, Z) => {
  let best = 0;
  const p = (i) => spot(lace, lace.s[i]);
  for (let i = 1; i < lace.count; i++) if (Math.hypot(p(i).x - X, p(i).z - Z) < Math.hypot(p(best).x - X, p(best).z - Z)) best = i;
  return lace.s[best];
};

/** Where the ledge is gone: the lip in meters along it, how steeply you leave, and how long the hole is. */
const GAPS = [[at(3193, 3040), -3, 24], [at(3197, 3222), -2, 22], [at(3325, 3233), 3, 19], [at(3398, 3108), 4, 19]];
export const LIPS = GAPS.map(([s]) => s);

function high(s) {
  const u = Math.min(lace.count - 1.001, Math.max(0, s / lace.step));
  const i = Math.floor(u);
  let y = lace.rest[i][0] + (lace.rest[i + 1][0] - lace.rest[i][0]) * (u - i);
  // Not a hole you can't leave: whoever rolls in slowly rolls out again, and deep snow lies in it.
  for (const [lip, , long] of GAPS) {
    const d = (s - lip - 1 - long / 2) / (long / 2);
    if (Math.abs(d) < 1) y -= 1.15 * (1 + Math.cos(d * Math.PI));
  }
  return y;
}

export { lace };

export function shape() {
  lay({ name: 'Shoelace', path: PATH.map(([x, z]) => [x, z]), half: 5.5, blend: 12, high, bank: 0.5, ends: 20 });
}

export function build(k) {
  strew({ name: 'Shoelace', path: PATH.map(([x, z]) => [x, z]), half: 13, made: (s, t) => (GAPS.some(([lip, , long]) => s > lip && s < lip + long + 9) ? 'powder' : Math.abs(t) < 6.5 ? 'slab' : null) });
  GAPS.forEach(([s, to], i) => lipOn(k, `eyelet ${i + 1}`, spot(lace, s - 9.5), { half: 3.4, made: 'slab', to, r: 30, soft: 1.6, back: -45 }));
  const turn = [at(3190, 3318), at(3270, 3318)];
  wall(k, {
    name: 'the bow', path: foot(lace, () => 9, 1, turn[0] - 8, turn[1] + 6), high: 4, steep: 58, r: 6, fade: 16, rough: 0, top: 1.5, made: () => 'slab',
  });
  k.rail({ name: 'the aglet', kind: 'round', points: [[0, 0.12], [5, 0.5], [15, 0.6]].map(([d, h]) => { const p = spot(lace, LIPS[1] + 50 + d, -2.6); return [p.x, p.z, h]; }) });
}
