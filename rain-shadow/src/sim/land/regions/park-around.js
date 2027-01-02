// What stands around in Salt Lick Park: floodlights, signs, Wen's shed, the salt, and the box where people hold up numbers.

import { extras, spots } from '../places.js';

/** Floodlight masts between the lines: map x and z, and the way the lamps look. */
const LAMPS = [
  [1758, 3000, 200], [1690, 3040, 340], [1636, 3001, 200],
  [1742, 3139, 200], [1664, 3139, 200], [1936, 3144, 200],
  [2004, 3413, 340], [1940, 3366, 200], [1866, 3366, 200], [1792, 3366, 200],
  [1656, 3433, 200], [1594, 3470, 340], [1470, 3446, 340], [1372, 3390, 200],
  [1560, 3322, 0], [1500, 3258, 180], [1420, 3258, 180], [1340, 3258, 180], [1460, 3319, 0], [1380, 3319, 0],
  [1464, 3012, 260], [1440, 3100, 260], [1236, 3106, 180],
];

/** Key, number, name: a board a few meters on from where you arrive, `t` meters to the right of it. */
const SIGNS = [
  ['pinch', 17, 'Pinch', 11], ['shake', 18, 'Shake', 12], ['spill', 20, 'The Spill', 13], ['sink', 21, 'Deep Sink', -15],
  ['cutlery', 22, 'Cutlery', 7.5], ['bag', 23, 'The Bag', 11], ['second', 0, 'Second Helping', 14], ['grinder', 0, 'The Grinder', 11],
  ['cellar', 0, 'The Cellar', 7], ['stool', 0, 'The Step Stool', 20], ['splashback', 0, 'The Splashback', 12], ['spaghetti', 0, 'Spaghetti', 11],
];

export function build(k) {
  for (const [x, z, faces] of LAMPS) {
    k.post({ name: 'floodlight', x, z, high: 13, trunk: 0.16, tone: 'steel' });
    k.box({ x, z, faces, long: 0.5, wide: 2.6, high: 1, on: 12.6, lean: -25, tone: 'dark' });
  }
  for (const [key, number, text, t] of SIGNS) {
    const s = [...spots, ...extras].find((p) => p.key === key).start;
    const p = k.from(s.X, s.Z, s.faces, 5, t);
    k.sign({ x: p.x, z: p.z, faces: (s.faces + 180) % 360, text, number });
  }
  k.sign({ x: 2122, z: 3262, faces: 60, text: 'Salt Lick Park' });
  // Wen's shed between the small line and the medium one, and the salt that came up on the train.
  k.house({ name: 'Wen’s shed', x: 1730, z: 3090, faces: 0, long: 7, wide: 5, high: 2.8, gable: 30 });
  k.box({ x: 1722, z: 3098, faces: 300, long: 5.4, wide: 2.8, high: 1.4, on: 0.3, tone: 'dark' });
  k.box({ x: 1721, z: 3097.4, faces: 300, long: 2.2, wide: 2.4, high: 1.3, on: 1.7, tone: 'roof' });
  // Both are only drawn. What you run into are four round things in a row, as long and wide as the whole machine with its blade.
  for (const s of [-2.6, -0.85, 0.85, 2.6]) k.post({ name: 'the groomer', ...k.from(1722, 3098, 300, s), high: 3, trunk: 1.5, seen: false });
  k.lump({ name: 'the salt', x: 1740, z: 3076, wide: 5, high: 3.2, kind: 'cone', made: 'salt' });
  // The judges sit beside the lip of The Spill. They have been giving sevens since 1974.
  k.block({ name: 'the judges’ box', x: 1966, z: 3417, faces: 0, long: 5, wide: 3.4, high: 4.4, made: 'wood' });
  // A fence along the Splashback's back side, where it is a long way down.
  for (let i = 0; i < 4; i++) k.post({ name: 'fence', x: 1606 + i * 24, z: 3398 + i * 5, high: 1.2, trunk: 0.06, tone: 'wood' });
}
