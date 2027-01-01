// Freezer Burn: five cracks in the ice across the south slope, each wider than the one before. The far side always lies
// lower than the near one. How fast you have to be for each is set by how far it is and how deep you may fall:
// about 6, 9, 11, 13 and 16 m/s. Nobody has to. Half of every crack is full of blown snow that leads down to the far side,
// so whoever comes up short still lands on a slope. And further right the same cracks get smaller and smaller, until there
// is nothing left of them.

import { drawProfile } from '../../profile.js';
import { RAD } from '../../numbers.js';
import { ease } from '../shapes.js';

const X = 2629;
const Z = 1474;
const FACES = 322;
const CRACKS = [
  // meters down the slope to its edge, how steep the ice is above it, how wide it is and how much lower the far side lies
  { at: 12, ice: 18, wide: 3, down: 2 },
  { at: 32, ice: 17.5, wide: 5, down: 3.2 },
  { at: 55, ice: 16, wide: 8, down: 5.2 },
  { at: 82, ice: 14, wide: 11, down: 7 },
  { at: 112, ice: 12, wide: 15, down: 9.2 },
];
const WALL = 0.5; // the part of its depth that is a wall. The rest is snow
const LEFT = [-10, 20]; // it is as high as it gets up to here, and gone so many meters further
const RIGHT = [7, 38];
const LONG = 150;

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** How much of the ice is left this far to the right of the middle, 0 to 1. */
const most = (t) => (t < 0 ? 1 - smooth((LEFT[0] - t) / LEFT[1]) : 1 - smooth((t - RIGHT[0]) / RIGHT[1]));

function draw(pen) {
  let s = 0;
  for (const { at, ice, wide, down } of CRACKS) {
    pen.lineTo(at, -ice);
    pen.drop(down * WALL).lineTo(at + wide, -Math.atan((down * (1 - WALL)) / wide) / RAD);
    s = at + wide;
  }
  return pen.lineTo(s + 11, -20).lineTo(LONG, -26).done();
}

export function build(k) {
  const at = (s, t = 0) => k.from(X, Z, FACES, s, t);
  const line = draw(drawProfile(0, k.sea(X, Z) - 2260, 0));
  const o = { y: 0, slope: 0 };
  const cut = CRACKS.map((c) => c.at - LONG / 2);
  k.field({
    name: 'Freezer Burn', ...at(LONG / 2, 8), faces: FACES, long: LONG, wide: 76, size: 1.5, cuts: cut,
    // Blown snow lies where you land, bare ice where you leave.
    made: (s, t) => (most(t + 8) > 0.45 && CRACKS.some((c) => s + LONG / 2 > c.at - 5 && s + LONG / 2 <= c.at) ? 'ice' : 'powder'),
    raise(s, t, y) {
      const a = s + LONG / 2;
      line.at(a, o);
      return y + ease(o.y - y, 0.3) * most(t + 8) * smooth(a / 9) * smooth((LONG - a) / 12);
    },
  });
  // A line where you leave, and a thin one where the far side begins.
  for (const c of CRACKS) for (const [s, wide] of [[c.at - 0.4, 0.2], [c.at + c.wide, 0.1]]) {
    const points = [];
    for (let t = LEFT[0] - 7; t <= RIGHT[0] + 20; t += 3) points.push([at(s, t).x, at(s, t).z]);
    k.dye({ points, wide });
  }
  const mid = at(60);
  k.extra({ key: 'burn', name: 'Freezer Burn', x: Math.round(mid.x), z: Math.round(mid.z), text: 'Five cracks in the ice: 3, 5, 8, 11 and 15 m.' });
  const p = at(-20);
  k.start('burn', {
    x: p.x, z: p.z, faces: FACES, speed: 4, end: 135,
    lines: ['Straight on. Each crack is wider than the last, and each time you are faster.', 'Further right the same cracks are smaller, and at the far right they are gone.', 'Too slow? The cracks are half full of snow, and it leads you out.', 'Across all five, from the right to the left, one after the other.'],
  });
}
