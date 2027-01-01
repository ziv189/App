// A slope full of rails that is not on the map, for the tests and for tools/rails.mjs. It has to be loaded before the
// world is: importing it puts one more region at the end of the list, and world.js builds them all.
//
// Every lane runs down the same 10 degrees, 12 m from the next. A rail is described along its lane: `s` meters from the
// lip, and heights over the snow. Most have a small kicker before them, like in the clip.

import { regions } from '../src/sim/land/regions/index.js';

const X = 2860; // the top of it, on the forest slope south of the park where nobody builds
const Z = 3800;
const FACES = 270;
const SLOPE = 10;
export const LIP = 46; // meters from the top to every lip
const APART = 12;

/** kind, where its points are ([meters after the lip, meters to the right, height over the snow]), and what leads there. */
export const LANES = {
  flat: { rails: [{ kind: 'flat', at: [[1.2, 0, 0.45], [13.2, 0, 0.5]] }] },
  kinked: { rails: [{ kind: 'round', at: [[1.2, 0, 0.45], [5, 0, 0.45], [9, 0, 1.15], [14, 0, 0.5]] }] },
  box: { rails: [{ kind: 'box', at: [[1.2, 0, 0.45], [15, 0, 0.5]] }] },
  log: { rails: [{ kind: 'log', at: [[1.2, 0, 0.45], [13, 0, 0.6]] }] },
  wire: { rails: [{ kind: 'wire', at: [[1.2, 0, 0.45], [13, 0, 0.7]] }] },
  ledge: { rails: [{ kind: 'edge', at: [[1.2, 0, 0], [13.2, 0, 0]] }], ledge: true }, // over the top of the ledge it belongs to
  curve: { rails: [{ kind: 'round', soft: true, at: [[1.2, 0, 0.45], [6, 0.2, 0.45], [11, 1.8, 0.5], [16, 5, 0.5]] }] },
  rideon: { rails: [{ kind: 'box', at: [[0, 0, 0.14], [4, 0, 0.5], [14, 0, 0.6]] }], flat: true },
  gap: { rails: [{ kind: 'flat', at: [[1.2, 0, 0.45], [9, 0, 0.5]] }, { kind: 'flat', at: [[11.6, 0, 0.45], [20, 0, 0.5]] }] },
  twins: { rails: [{ kind: 'round', at: [[1.2, 0, 0.5], [15, 0, 0.5]] }, { kind: 'round', at: [[3, 3, 0.5], [19, 3, 0.5]] }] },
  high: { rails: [{ kind: 'flat', at: [[1.2, 0, 0.45], [12, 0, 2.2]] }] },
  long: { rails: [{ kind: 'flat', at: [[1.2, 0, 0.45], [61.2, 0, 0.6]] }] },
  // Three in a row like Cutlery: ten meters of steel, ten meters of snow, and a kicker before each.
  row: { kicks: [0, 20, 40], rails: [{ kind: 'flat', at: [[0.6, 0, 0.32], [10.6, 0, 0.5]] }, { kind: 'box', at: [[20.6, 0, 0.32], [30.6, 0, 0.5]] }, { kind: 'round', at: [[40.6, 0, 0.32], [50.6, 0, 0.5]] }] },
  // A washing line that sags onto the snow, and a little under it.
  sag: { rails: [{ kind: 'wire', soft: true, at: [[1.2, 0, 0.5], [6, 0, 0.2], [11, 0, -0.05], [16, 0, 0.2], [21, 0, 0.5]] }] },
  // A house right beside the rail, and a low step on the other side.
  alley: { rails: [{ kind: 'round', at: [[1.2, 0, 0.45], [14, 0, 0.5]] }], house: true },
};
const names = Object.keys(LANES);
const across = (name) => (names.indexOf(name) - (names.length - 1) / 2) * APART;

regions.push({
  name: 'rail yard',
  shape(k) {
    k.line({ name: 'rail yard', x: X, z: Z, faces: FACES, half: (names.length * APART) / 2 + 6, blend: 30, fit: false, draw: (p) => p.line(190, -SLOPE).line(70, -4) });
  },
  build(k) {
    for (const name of names) {
      const lane = LANES[name];
      const t = across(name);
      const on = (s, side = 0) => {
        const p = k.from(X, Z, FACES, LIP + s, t + side);
        return [p.x, p.z];
      };
      if (!lane.flat) for (const s of lane.kicks || [0]) {
        // A little kicker: two and a half meters long, its lip 30 cm over the snow and 13 degrees steeper than the hill.
        const r = 12;
        const long = r * (Math.sin((3 * Math.PI) / 180) + Math.sin((SLOPE * Math.PI) / 180));
        const [x, z] = on(s - long);
        k.ramp({ name: `${name} kicker`, x, z, faces: FACES, half: 1.6, wall: 0.25, made: 'salted', draw: (p) => p.arc(3, r).mark('lip') });
      }
      if (lane.house) {
        const [x, z] = on(8, 2.4);
        k.block({ name: 'house', x, z, faces: FACES, long: 14, wide: 3, high: 4, made: 'tin' });
        const [x1, z1] = on(8, -1.5);
        k.block({ name: 'step', x: x1, z: z1, faces: FACES, long: 10, wide: 1, high: 0.18, tilt: SLOPE, made: 'concrete' });
      }
      if (lane.ledge) {
        const [x, z] = on(7.2, 1.5);
        k.block({ name: `${name}`, x, z, faces: FACES, long: 12, wide: 3, high: 0.5, tilt: SLOPE, made: 'concrete' });
      }
      lane.rails.forEach((r, i) => {
        k.rail({ name: `${name}${i ? ` ${i + 1}` : ''}`, kind: r.kind, soft: r.soft, points: r.at.map(([s, side, high]) => [...on(s, side), high]) });
      });
    }
  },
});

/** Where a lane is: a point `s` meters after its lip and `t` to the right of it, in the game's own coordinates. */
export const spot = (name, s, t = 0) => ({ x: X - 2140 - (LIP + s), z: Z - 3240 - (across(name) + t) });
export const WAY = [-1, 0];
