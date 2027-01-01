// 56. Lunch Table (p.42, p.47): a dune with a flat top where the crew builds water jumps. The speed comes off the
// Foreman's south arm behind it. Wet salt set hard overnight, so it slides like snow: three run-ins, three kickers, and
// the steep side of the dune to land on.

import { lamp, shoulder, slab, trail } from './shift-sand.js';

const TOP = 37; // the height of the table over the lake bed
const KNUCKLE = 4784; // where it ends and the steep side begins
/** name, map z, gap, lip angle, half width, where the salt of its run-in begins */
export const LANES = [
  ['Soup', 1754, 8, 20, 2.2, 4867],
  ['Main Course', 1772, 15, 28, 3, 4872],
  ['Seconds', 1792, 22, 29, 3.4, 4919],
];

export function lunch(k) {
  trail({ name: 'the table', fall: 0.65, path: [[4892, 1770, TOP + 6], [KNUCKLE, 1770, TOP + 4]], half: 36, toe: 8, made: 'loose' });
  // At the foot of the arm all of it is salt, so you still have time to change your mind about what you take.
  trail({ name: 'the yard', path: [[4874, 1766], [4838, 1766]], half: 36, made: 'salt' });
  for (const [name, z, gap, lip, half, from] of LANES) {
    // The salt goes on behind the kicker. Whoever comes up short slides to the edge on it, instead of standing in the sand.
    trail({ name: `${name}, run-in`, path: [[from, z], [KNUCKLE - 1, z]], half: half + 0.8, made: 'salt' });
    const r = gap * 0.727;
    const at = KNUCKLE + gap - 1; // the lip
    const long = r * Math.sin((lip * Math.PI) / 180);
    slab(k, { name, x: at + long, z, faces: 270, half, wall: shoulder(r), made: 'salt', draw: (p) => p.arc(lip, r).mark('lip') });
    k.dye({ points: [[at + 0.15, z - half], [at + 0.15, z + half]], wide: 0.2 });
    k.dye({ points: [[KNUCKLE, z - half - 2], [KNUCKLE, z + half + 2]], wide: 0.25, strong: 0.7 });
  }
  // What it is called after: three real ones, pushed together, each a hand lower than the one before. The first has a
  // plank leaning on it that you ride straight onto.
  const z = 1738.5;
  trail({ name: 'past the benches', path: [[4848, z], [KNUCKLE + 4, z]], half: 2.4, made: 'salt' });
  [[4836, 0.56], [4827.6, 0.44], [4819.2, 0.32]].forEach(([x, high], i) => {
    const top = k.sea(x, z) + high;
    const points = [[x, z, top], [x - 8, z, top - 0.05]];
    if (i === 0) points.unshift([x + 4, z, k.sea(x + 4, z) + 0.08]);
    k.rail({ name: 'a lunch table', kind: 'box', wide: 0.9, made: 'wood', points, sea: true });
    for (const side of [-0.9, 0.9]) k.box({ x: x - 4, z: z + side, faces: 270, long: 8, wide: 0.3, high: 0.3, tone: 'wood' });
  });
  k.box({ x: 4816, z: 1763, faces: 270, long: 1.6, wide: 1.1, high: 1.3, tone: 'steel' }); // the water tank
  lamp(k, 4812, 1763);
  lamp(k, 4812, 1782);
  k.sign({ x: 4936, z: 1783, faces: 90, text: 'Lunch Table', number: 56 });
  k.start('lunch', {
    x: 4893, z: 1774, faces: 270, speed: 13.5, end: 170, gate: [4951, 1772],
    lines: [
      'Main Course: 15 m over the edge of the table, just under two seconds.',
      'Soup, on the right: 8 m, for the first flip of the day.',
      'Seconds, on the left: 22 m, and the longest run-in. Start it from the crest.',
      'The three real tables, far right. Slide them end to end.',
    ],
  });
}
