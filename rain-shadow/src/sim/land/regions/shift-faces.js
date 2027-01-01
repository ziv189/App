// 52. Payday, 53. Quitting Time (p.42), and Graveyard Shift on the big dune that has no name on the map. All three begin
// on the hard way behind the crest (shift-dunes.js): roll along it as far as you like, then over the edge.

import { slab } from './shift-sand.js';

export function payday(k) {
  // The pay window: a plank floor that leaves the way along the crest and sticks out over the face. Roll off the end of
  // it and you fall past the crest.
  const at = (d, t = 0) => k.from(4714.6, 1049, 232, d, t);
  slab(k, { name: 'the pay window', ...at(0), faces: 232, on: -0.1, half: 2.3, wall: 0.6, calm: 0.06, made: 'wood', draw: (pen) => pen.line(2.5, 4).arc(-4, 12).line(12.5).mark('end') });
  const end = [at(15.4, -2.1), at(15.4, 2.1)];
  k.dye({ points: end.map((q) => [q.x, q.z]), wide: 0.25 });
  // Far down and off to the left, one soft hump for whoever still has speed to spend.
  k.lump({ name: 'the bonus', x: 4618, z: 1052, faces: 270, long: 16, wide: 11, high: 2.4, kind: 'hill', made: 'loose', drawn: false });
  k.sign({ x: 4720.5, z: 1006, faces: 20, text: 'Payday', number: 52 });
  k.start('payday', {
    x: 4716, z: 1012, faces: 240, speed: 5, end: 220,
    lines: [
      'Right over the sharp crest and down 120 m of clean sand.',
      'The pay window, 40 m along: off the end of the planks and past the crest.',
      'South along the crest as long as you like, then drop in.',
      'The bonus: a soft hump low down on the left. Arrive fast.',
    ],
  });
}

export function quitting(k) {
  // Three soft waves on the way across, just enough to feel the knees.
  for (const d of [62, 112, 162]) {
    const p = k.from(5420, 1040, 222, d);
    k.lump({ name: 'a wave', x: p.x, z: p.z, faces: 222, long: 9, wide: 12, high: 1.3, kind: 'hill', made: 'loose', drawn: false });
  }
  k.sign({ x: 5433.5, z: 1036, faces: 20, text: 'Quitting Time', number: 53 });
  k.start('quitting', {
    x: 5429, z: 1041, faces: 235, speed: 5, end: 230,
    lines: [
      'Across the steep face to the left, slowly, over the three waves. Hold the note.',
      'Straight down. 110 m, and it hums the whole way.',
      'To the right instead: one long turn into the empty half of the face.',
      'Home along the crest. It runs all the way to the Picket Line.',
    ],
  });
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const STEEP = Math.tan((33 * Math.PI) / 180); // the face it all hangs on

/**
 * Sand that has blown against both sides of a roof, as high as the roof and sloping away from it, and a little past its end.
 * So you can come onto it from the side and leave it there, and the only edge is the one you jump off. `sticks` is how much
 * further the roof stands out of the face with every meter.
 */
function bank(k, upper, z, long, wide, sticks) {
  const more = 7;
  const most = 0.6 + 2 * sticks * long;
  k.field({
    name: 'sand against it', x: upper - (long + more) / 2, z, faces: 270, long: long + more, wide: wide + 2 * most,
    raise(u, t, y) {
      const s = u + (long + more) / 2;
      const high = sticks * Math.min(s, long) * (1 - smooth((s - long) / more)) - 0.04;
      const off = Math.abs(t) - wide / 2;
      const clear = s > long ? smooth((off + 0.7) / 0.9) : 1; // where you come down
      return y + Math.max(0, high) * clear * (1 - smooth(off / (0.6 + 2 * high)));
    },
  });
}

/** What the unnamed dune has swallowed of the old works. Everything hangs on the steep face, one thing under the other. */
export function graveyard(k) {
  const face = (x, z) => k.sea(x, z);
  /** Something flat that comes out of the sand at its upper end and sticks out over the face at the other. */
  const roof = (name, upper, z, long, wide, tilt, made) => {
    const fall = Math.tan((tilt * Math.PI) / 180);
    const top = face(upper, z) - 0.12 - fall * (long / 2);
    bank(k, upper, z, long, wide, STEEP - fall);
    k.block({ name, x: upper - long / 2, z, faces: 270, long, wide, top, tilt, made });
    k.dye({ points: [[upper - long + 0.15, z - wide / 2], [upper - long + 0.15, z + wide / 2]], wide: 0.25 });
  };
  // The middle: three salt wagons, nose out.
  roof('a buried wagon', 4907, 562, 12, 3.4, 25, 'tin');
  roof('a buried wagon', 4871, 566, 12, 3.4, 25, 'tin');
  roof('a buried wagon', 4831, 561, 12, 3.4, 25, 'tin');
  // The left: the lid of the water tower, wide as a room, and the cone of its roof lying further down.
  roof('the water tower', 4888, 589, 9, 9, 16, 'tin');
  roof('the lid of the tower', 4846, 592, 8, 7, 24, 'steel');
  // The right: four pipes side by side, then the boom of the crane.
  for (let i = 0; i < 4; i++) {
    const z = 530 + i * 2.6;
    const x = 4904 - (i % 2) * 4;
    k.rail({ name: 'a pipe', kind: 'round', wide: 0.35, points: [[x, z, 0.1], [x - 11, z, 0.24], [x - 20 + i * 1.5, z, 0.4]], legs: false });
  }
  k.rail({ name: 'the crane', kind: 'flat', wide: 0.5, points: [[4866, 544.7, 0.1], [4854, 543.2, 0.2], [4844, 541.9, 0.27], [4831, 540.3, 1]] });
  for (const d of [26, 30, 34]) k.box({ x: 4868 - d, z: 545 - d * 0.127, faces: 263, long: 0.3, wide: 1.1, high: 0.1 + (d - 24) * 0.07, tone: 'steel' });
  k.box({ x: 4871, z: 550.5, faces: 263, long: 3, wide: 2.4, high: 2.2, lean: 12, tone: 'steel' }); // its cabin
  k.box({ x: 4924, z: 575, faces: 250, long: 1, wide: 1, high: 9, lean: 14, tone: 'dark' }); // the chimney
  k.sign({ x: 4926, z: 553, faces: 90, text: 'Graveyard Shift' });
  k.extra({ key: 'graveyard', name: 'Graveyard Shift', x: 4890, z: 563, text: 'The dune that swallowed the old works. Its roofs, pipes and a crane still stick out.' });
  k.start('graveyard', {
    x: 4925.5, z: 562, faces: 270, speed: 5, end: 170,
    lines: [
      'Down the middle: three wagon roofs, each a drop of two or three meters.',
      'Left: the lid of the water tower, then the roof that fell off it.',
      'Right: one of the four pipes, then the boom of the crane.',
      'Mix them. Everything is close enough to change your mind.',
    ],
  });
}
