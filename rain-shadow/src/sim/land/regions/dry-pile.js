// 59. Pile Nine (p.43): a 45 m cone of white salt, and the three ways the loaders left on it. West along the top of the
// long heap to the Gantry, south over the belt road to the Hopper, and the haul road, which winds down round the cone and
// goes on all the way to the Drive-in. Everywhere else it is a face.

import { heap, humps, road, smooth } from './dry-ground.js';

export const PILE = { x: 5280, z: 2760, high: 45, r: 70 };
const TILT = PILE.high / PILE.r;
const SHELF = 0.36; // how the cuts go out, for every meter

/** A point seen from the top: compass way, meters out, meters over the lake bed. */
const out = (way, r, h) => [PILE.x + r * Math.sin((way * Math.PI) / 180), PILE.z - r * Math.cos((way * Math.PI) / 180), h];

// It keeps close to the top on its way round, so whoever comes straight down crosses it slowly and with a lot of face left.
export const HAUL = [out(285, 6, 44), out(320, 11, 41.4), out(355, 15.5, 39.6), out(30, 19.5, 38.3), out(65, 24, 37), out(97, 32, 35.4),
  [5340, 2793, 32.6], [5362, 2838, 28.2], [5393, 2888, 22.8], [5426, 2938, 16.8], [5446, 2990, 11.2], [5455, 3050, 5.2], [5458, 3115, 0]];
export const WEST = [out(246, 6, 44), out(243, 26, 39.2), [5228, 2802, 38.4], [5196, 2836, 37.6], [5171, 2864, 37], [5152, 2874.5, 36.7], [5136, 2876.5, 36.4]];
export const SOUTH = [out(165, 6, 44), [5292, 2792, 37.4], [5306, 2850, 32], [5315, 2920, 25.6], [5314, 2990, 19.6], [5318, 3018, 17.3], [5324.8, 3045, 15], [5331.6, 3063.7, 13.5], [5337.4, 3079.7, 12.2]];

export let haul, west, south;

export function build(k) {
  // Room to stand on top, and a soft foot: nobody wants a corner down there at 90 km/h.
  heap({ name: 'Pile Nine', path: [out(0, 1, PILE.high), out(180, 1, PILE.high)], half: 4, step: 1, fall: TILT, toe: 9 });
  k.field({ name: 'spilled salt', x: PILE.x + 20, z: PILE.z - 20, faces: 0, long: 210, wide: 210, raise: (s, t, y) => y, made: (s, t) => (Math.hypot(s, t) < 88 + 9 * Math.sin(Math.atan2(t, s) * 5) + 5 * Math.sin(Math.atan2(t, s) * 11) ? 'salt' : null) });
  west = heap({ name: 'the long heap', path: WEST, half: 4.5 });
  south = heap({ name: 'the belt road', path: SOUTH, half: 4 });
  haul = heap({ name: 'the haul road', path: HAUL, half: 4, fall: 0.8, lean: (s) => -0.12 * smooth(s / 15) * smooth((95 - s) / 30) });
  cuts(k);
  // Loaders leave washboards wherever they brake.
  road({ name: 'the long heap', path: WEST, half: 4.5, rolls: humps([[88, 0.45, 13], [101, 0.45, 13], [114, 0.45, 13]]) });
  road({ name: 'the belt road', path: SOUTH, half: 4, rolls: humps([[110, 0.5, 16], [126, 0.5, 16], [226, 0.5, 18]]) });
  road({ name: 'the haul road', path: HAUL, half: 4, rolls: humps([[170, 0.6, 20], [190, 0.6, 20], [285, 0.7, 24], [309, 0.7, 24], [333, 0.7, 24]]) });
}

/**
 * Banks that the loaders cut into the far side: each one goes out at 20 degrees, where the pile falls at 33, and ends in
 * a wall of its own height. They begin and end at nothing, so you can come into one from the side as well.
 */

function cuts(k) {
  const list = [
    { r: 35, way: 8, wide: 36, long: 7 },
    { r: 46, way: 42, wide: 40, long: 7 },
  ];
  k.field({
    name: 'the cuts', x: PILE.x, z: PILE.z, faces: 0, long: 2 * PILE.r, wide: 2 * PILE.r, made: null,
    raise(s, t, y) {
      const r = Math.hypot(s, t);
      if (r < 20 || r > PILE.r) return y;
      const way = (Math.atan2(t, s) * 180) / Math.PI;
      for (const c of list) {
        const on = r - (c.r - c.long);
        if (on < 0 || on > c.long + 3) continue;
        const w = smooth((c.wide / 2 - Math.abs(way - c.way)) / 9);
        if (w <= 0) continue;
        const high = c.long * (TILT - SHELF);
        const up = on < c.long ? on * (TILT - SHELF) * smooth(on / 2.5) : Math.max(0, high - (on - c.long) * 3);
        return y + up * w;
      }
      return y;
    },
  });
}
