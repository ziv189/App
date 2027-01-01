// 46. Lost Sock and 47. Darning Needle (p.41): one chute nobody can find and one nobody can turn in.

import { curve } from '../frames.js';
import { lipOn, spot, steps, strew } from './sock-ground.js';
import { foot, wall } from './sock-pair.js';

// -------------------------------------------------------------------------------------- Darning Needle

const NEEDLE = [[3335, 1541], [3420, 1541], [3500, 1541], [3590, 1541], [3680, 1543]];
// A funnel, the eye of the needle, and out. It is so short that you leave it with about 100 km/h.
const eye = steps([[92, 12], [158, 2.2], [166, 2.2], [184, 6]]);

// ------------------------------------------------------------------------------------------- Lost Sock

export const LOST = [[3176, 2586], [3206, 2590], [3236, 2609], [3262, 2628], [3310, 2640], [3390, 2642], [3470, 2644], [3540, 2652]];

export function shape(k) {
  k.run({ name: 'Darning Needle', path: NEEDLE, half: 9, blend: 20, calm: 40, groomed: false });
  k.run({ name: 'Lost Sock', path: LOST.slice(0, 5), half: 7, blend: 16, calm: 30, groomed: false });
  k.run({ name: 'the wide part of Lost Sock', path: LOST.slice(4), half: 32, blend: 26, calm: 40, groomed: false });
}

export function build(k) {
  const n = curve(NEEDLE, 5);
  strew({ name: 'Darning Needle', path: NEEDLE.slice(0, 4), half: 14, made: 'slab' });
  for (const side of [-1, 1]) {
    const path = foot(n, eye, side, 92, 184);
    // The wall on the left begins level with the snow, so you can ride up on it. It ends 6 m above it.
    const from = (s, l) => (side < 0 ? s / l : 1 - s / l);
    wall(k, {
      name: side < 0 ? 'the left side of the needle' : 'the right side of the needle', path, high: 6, steep: 70, r: 0.9, fade: 0, top: side < 0 ? 4.5 : 1.8, rough: 0,
      scale: (s, l) => steps([[0, 0], [side < 0 ? 0.42 : 0.12, 1], [0.93, 1], [1, 0]])(from(s, l)),
    });
  }
  strew({ name: 'deep snow under the thimble', path: [[3578, 1554], [3650, 1554]], half: 16, made: 'powder' });
  const thimble = spot(n, 232, 11);
  lipOn(k, 'the thimble', thimble, { half: 5, made: 'slab', to: -25, r: 34 });

  // Two curtains of rock, one behind the other. From the ridge they look like one. The way in leads between them.
  strew({ name: 'Lost Sock', path: LOST, half: 46, made: (s, t) => (Math.abs(t) < 16 || s > 110 ? 'powder' : null) });
  wall(k, { name: 'the lower curtain', path: [[3240, 2530], [3246, 2555], [3251, 2582], [3254, 2609]], high: 12, steep: 74, r: 2, fade: 9 });
  wall(k, { name: 'the upper curtain', path: [[3222, 2613], [3218, 2640], [3212, 2668], [3206, 2694]], high: 12, steep: 74, r: 2, fade: 9 });
  // Nobody has been here, so the snow lies in big soft folds.
  const l = curve(LOST, 5);
  [[190, -12, 24, 2.4], [248, 15, 22, 2.8], [300, -14, 24, 2.2]].forEach(([s, t, wide, high], i) => k.lump({ name: `fold ${i + 1}`, ...spot(l, s, t), wide, long: 10, high, kind: 'hill', made: 'powder' }));
  lipOn(k, 'the cuff', spot(l, 222, -33), { half: 5, made: 'powder', to: -18, r: 30 });
}
