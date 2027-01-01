// 57. Zebra Crossing (p.42, p.52): small dunes below the pass, where the wind sorts snow and sand into stripes. Snow is
// fast, sand is slow, and every sand stripe starts right behind the top of a roll, so you can fly over it.

import { slab } from './shift-sand.js';

const SAND = 6;
const SNOW = 9;
const LEAD = 30; // meters of plain snow above the first stripe, to get going
const STEP = SAND + SNOW;
const STRIPES = 12;
const LONG = LEAD + STRIPES * STEP + SNOW;
const HALF = 30;
const MIDDLE = { x: 4300, z: 880 };

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** How high the rolls are: none on the left, for your first time, and more the further right you go. */
const high = (t) => 0.1 + 1.15 * smooth((t + 22) / 36);

export function zebra(k) {
  const start = k.from(MIDDLE.x, MIDDLE.z, 90, -LONG / 2);
  k.field({
    name: 'Zebra Crossing', ...MIDDLE, faces: 90, long: LONG, wide: 2 * HALF, size: 0.9,
    raise(s, t, y) {
      const on = s + LONG / 2 - LEAD; // meters from the first stripe
      const wave = 0.5 + 0.5 * Math.cos(((on - SNOW + 0.8) / STEP) * Math.PI * 2);
      const edge = smooth((HALF - Math.abs(t)) / 8) * smooth((on + 4) / 8) * smooth((LONG - LEAD - on) / 10);
      return y + high(t) * wave * edge;
    },
    made(s, t) {
      const on = s + LONG / 2 - LEAD + 1.2 * Math.sin(t / 9); // the stripes wander a little
      return on < 0 || on % STEP < SNOW ? 'groomed' : 'loose';
    },
  });
  // The kerb at the far side: one last lip, over plain sand.
  const kerb = k.from(MIDDLE.x, MIDDLE.z, 90, LONG / 2 - 6, 9);
  slab(k, { name: 'the kerb', ...kerb, faces: 90, half: 5, made: 'groomed', draw: (p) => p.line(0.5, -14).arc(9, 15).mark('lip') });
  // Four striped poles, one at each corner.
  for (const s of [-LONG / 2 + LEAD - 4, LONG / 2 + 2]) for (const t of [-HALF - 2, HALF + 2]) {
    const p = k.from(MIDDLE.x, MIDDLE.z, 90, s, t);
    k.post({ name: 'a crossing pole', ...p, high: 3, trunk: 0.08, tone: 'dark' });
    k.box({ ...p, long: 0.5, wide: 0.5, high: 0.5, on: 3, tone: 'snow' });
  }
  k.sign({ ...k.from(MIDDLE.x, MIDDLE.z, 90, -LONG / 2 + 10, -14), faces: 270, text: 'Zebra Crossing', number: 57 });
  k.start('zebra', {
    x: start.x + 3, z: MIDDLE.z, faces: 90, speed: 10, end: 215,
    lines: [
      'Hop every sand stripe off the roll in front of it. Twelve without losing speed is the local test.',
      'The left side is nearly flat. Fast, slow, fast, slow: get your weight back before each one.',
      'The right side has the biggest rolls. Every second landing is a take-off.',
      'The kerb at the end, on the right: one last lip.',
    ],
  });
}
