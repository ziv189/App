// 52. Payday, 53. Quitting Time (p.42), and Graveyard Shift on the big dune that has no name on the map.

export function payday(k) {
  // The pay window: a plank floor that sticks out over the face. Roll off the end of it and you fall past the crest.
  const z = 985;
  const top = k.sea(4710, z) + 0.9;
  k.block({ name: 'the pay window', x: 4713, z, faces: 270, long: 20, wide: 4.4, top, tilt: 3, made: 'wood' });
  for (const side of [-1.9, 1.9]) for (const x of [4704.5, 4711]) k.box({ x, z: z + side, faces: 270, long: 0.3, wide: 0.3, high: top - k.sea(x, z + side) - 0.05, tone: 'wood' });
  k.dye({ points: [[4703.15, z - 2], [4703.15, z + 2]], wide: 0.25 });
  // Far down and off to the left, one soft hump for whoever still has speed to spend.
  k.lump({ name: 'the bonus', x: 4618, z: 1052, faces: 270, long: 16, wide: 11, high: 2.4, kind: 'hill', made: 'loose', drawn: false });
  k.sign({ x: 4718, z: 1027, faces: 90, text: 'Payday', number: 52 });
  k.start('payday', {
    x: 4715, z: 1017, faces: 270, speed: 5, end: 220,
    lines: [
      'Straight off the sharp crest and down 120 m of clean sand.',
      'The pay window, on the right: off the end of the planks and past the crest.',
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
  k.sign({ x: 5430, z: 1034, faces: 60, text: 'Quitting Time', number: 53 });
  k.start('quitting', {
    x: 5428, z: 1040, faces: 240, speed: 5, end: 230,
    lines: [
      'Across the steep face to the left, slowly, over the three waves. Hold the note.',
      'Straight down. 110 m, and it hums the whole way.',
      'To the right instead: one long turn into the empty half of the face.',
      'Home along the crest. It runs all the way to the Picket Line.',
    ],
  });
}

/** What the unnamed dune has swallowed of the old works. Everything hangs on the steep face, one thing under the other. */
export function graveyard(k) {
  const face = (x, z) => k.sea(x, z);
  /** Something flat that comes out of the sand at its upper end and sticks out over the face at the other. */
  const roof = (name, upper, z, long, wide, tilt, made) => {
    const top = face(upper, z) - 0.12 - Math.tan((tilt * Math.PI) / 180) * (long / 2);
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
    const z = 531 + i * 2.4;
    const x = 4903 - (i % 2) * 5;
    k.rail({ name: 'a pipe', kind: 'round', wide: 0.35, points: [[x, z, 0.12], [x - 9, z, 0.5], [x - 20 - i, z, 0.9]], legs: false });
  }
  k.rail({ name: 'the crane', kind: 'flat', wide: 0.5, points: [[4868, 545, 0.15], [4856, 543.5, 0.9], [4842, 541.7, 1.5], [4831, 540.3, 1.5]] });
  for (const d of [8, 16, 24, 32]) k.box({ x: 4868 - d, z: 545 - d * 0.127, faces: 263, long: 0.3, wide: 1.1, high: 0.5 + d * 0.022, tone: 'steel' });
  k.box({ x: 4871, z: 550.5, faces: 263, long: 3, wide: 2.4, high: 2.2, lean: 12, tone: 'steel' }); // its cabin
  k.box({ x: 4924, z: 575, faces: 250, long: 1, wide: 1, high: 9, lean: 14, tone: 'dark' }); // the chimney
  k.sign({ x: 4926, z: 553, faces: 90, text: 'Graveyard Shift' });
  k.extra({ key: 'graveyard', name: 'Graveyard Shift', x: 4890, z: 563, text: 'The dune that swallowed the old works. Its roofs, pipes and a crane still stick out.' });
  k.start('graveyard', {
    x: 4925, z: 562, faces: 270, speed: 5, end: 170,
    lines: [
      'Down the middle: three wagon roofs, each a drop of two or three meters.',
      'Left: the lid of the water tower, then the roof that fell off it.',
      'Right: one of the four pipes, then the boom of the crane.',
      'Mix them. Everything is close enough to change your mind.',
    ],
  });
}
