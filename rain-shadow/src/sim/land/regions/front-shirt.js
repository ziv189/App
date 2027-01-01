// Pressed Shirt, Collar and Cuffs down both edges of it, and The Fold.

import { hit, on } from './front-tools.js';

/** Meters along the run, the side (-1 left, 1 right), degrees over the slope, and how round. Small ones first. */
const CUFFS = [
  [585, 1, 10, 56], [655, -1, 11, 50], [725, 1, 10, 58], [795, -1, 11, 52],
  [1262, 1, 10, 54], [1328, -1, 11, 52], [1394, 1, 12, 52], [1460, -1, 11, 52], [1526, 1, 13, 56],
  [1592, -1, 12, 52], [1658, 1, 14, 60], [1724, -1, 12, 52], [1790, 1, 14, 60], [1856, -1, 11, 56],
];

export function buildShirt(k, { runs: { shirt }, fold }) {
  CUFFS.forEach(([s, side, up, r], i) => hit(k, shirt, s, side * 12.5, { name: `Cuff ${i + 1}`, up, r, half: 2.8, wall: 1.8, turn: 11 }));

  const top = on(shirt, 6, 0);
  const sign = on(shirt, 30, 20);
  k.sign({ x: sign.x, z: sign.z, faces: 90, number: 9, text: 'Pressed Shirt' });
  k.start('shirt', {
    x: top.x, z: top.z, faces: top.faces, speed: 5, end: 2040,
    lines: [
      'Carve it flat out, top to bottom, 2.1 kilometers.',
      'The same again, backward.',
      'Three pitches: one at the top, one before The Fold, one after it.',
      'The middle is smooth all the way. Everything else is on the edges.',
    ],
  });

  const c = on(shirt, 530, -2);
  const sign2 = on(shirt, 560, 19);
  k.sign({ x: sign2.x, z: sign2.z, faces: 90, number: 10, text: 'Collar and Cuffs' });
  k.start('collar', {
    x: c.x, z: c.z, faces: c.faces, speed: 9, end: 1380,
    lines: [
      'Right, left, right, left: fourteen side hits. Link them all.',
      'Only the right ones, and carve the whole run in between.',
      'The collar is the first four. Then comes The Fold, then ten cuffs.',
      'Small ones first. The last right one is nearly two meters high.',
    ],
  });

  const edge = fold.marks.knuckle.s + 4;
  const at = (s, t) => k.from(2165, 2015, 256.5, s, t);
  const [a, b] = [at(edge, -18), at(edge, 18)];
  k.dye({ points: [[a.x, a.z], [b.x, b.z]], wide: 0.25 });
  const sign3 = at(edge - 60, 25);
  k.sign({ x: sign3.x, z: sign3.z, faces: 77, number: 14, text: 'The Fold' });
  const p = at(edge - 62, 0);
  k.start('fold', {
    x: p.x, z: p.z, faces: 256.5, speed: 11, end: 190,
    lines: [
      'Roll onto your tips before the edge and butter off it.',
      'Spin slowly, stay low, and let the hill fall away under you.',
      'Lean over on the edge and drag a hand.',
      'Flat out from above it is 30 meters of air. The landing is long enough.',
    ],
  });
}
