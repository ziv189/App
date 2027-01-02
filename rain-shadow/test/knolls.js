// Rails that end on top of a knoll, with a landing behind them, for the tests: the ground of Potluck in the forest south of
// the park, where nobody builds. Import it before anything that loads the world.

import { regions } from '../src/sim/land/regions/index.js';

export const X = 2860;
export const Z = 3800;
const FACES = 270;
const ROWS = 4;
const crest = []; // meters from the top to where the ground begins to fall away

/** name, kind, how far from the crest it begins, how far to the right, and its points [meters, height]. */
const STEEL = [
  { name: 'pin', row: 0, t: -12, s: -9, kind: 'round', wide: 0.5, soft: true, points: [[0, 0.05], [3, 0.3], [6, 0.98], [9, 1.49], [11, 1.7], [13, 1.35], [16, 0.65], [19, 0.3], [24, 0.3]] },
  { name: 'box', row: 0, t: 0, s: -7.5, kind: 'box', wide: 0.45, points: [[0, 0.05], [1, 0.3], [7.5, 0.65]] },
  { name: 'rail', row: 0, t: 12, s: -7.5, kind: 'flat', points: [[0, 0.05], [1, 0.3], [7.5, 0.65]] },
  { name: 'bin', row: 0, t: 22, s: -0.4, kind: 'box', wide: 1.2, points: [[0, 0.62], [2, 0.95]] },
];

regions.push({
  name: 'knolls',
  shape(k) {
    const d = k.line({
      name: 'knolls', x: X, z: Z, faces: FACES, half: 30, blend: 30, fit: false,
      draw(p) {
        p.line(24, -9);
        for (let i = 0; i < ROWS; i++) p.arc(6, 16).line(7).mark(`crest${i}`).arc(-22, 9).line(9).arc(0, 14).line(14);
        return p.line(60, -4);
      },
    });
    for (let i = 0; i < ROWS; i++) crest.push(d.marks[`crest${i}`].s);
  },
  build(k) {
    for (const r of STEEL) {
      const points = r.points.map(([s, high]) => {
        const p = k.from(X, Z, FACES, crest[r.row] + r.s + s, r.t);
        return [p.x, p.z, high];
      });
      k.rail({ name: r.name, kind: r.kind, wide: r.wide, soft: r.soft, points });
    }
  },
});

/** The map point `s` meters from a crest and `t` to the right, and the way down. */
export const spot = (row, s, t = 0) => [X - crest[row] - s, Z - t];
export const DOWN_HILL = FACES;
export { crest };
