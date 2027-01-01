// The quiet side: The Scoop, Leftovers (35) and Ice Tray (33).

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export function build(k) {
  scoop(k);
  leftovers(k);
  tray(k);
}

function scoop(k) {
  const X = 3060;
  const Z = 908;
  const R = 23;
  // Once around with the middle on the left, so that the wall is on the right.
  const ring = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return [X + R * Math.cos(a), Z - R * Math.sin(a)];
  });
  const around = 2 * Math.PI * R;
  // Open where you drop in from the north, and where you leave to the west.
  const open = (s, at, half) => {
    const d = Math.abs(((s / around - at + 1.5) % 1) - 0.5) * around;
    return smooth((d - half) / 9);
  };
  k.sweep({
    name: 'The Scoop', path: ring, closed: true, step: 1.5, from: 0, made: 'powder',
    section: (p) => p.arc(68, 5.2).lineToHeight(4.4).line(1.6, 0).lineToHeight(0, -30),
    scale: (s) => open(s, 0.23, 4) * open(s, 0.53, 4.5) * (0.82 + 0.18 * Math.cos((2 * Math.PI * s) / around - 1.6)),
  });
  // Soft inside, because some people come in over the rim.
  k.field({ name: 'The Scoop', x: X, z: Z, faces: 0, long: 48, wide: 48, made: (s, t) => (Math.hypot(s, t) < R ? 'powder' : null), raise: (s, t, y) => y });
  // The rock that made it.
  k.lump({ name: 'the rock in The Scoop', x: X + 1, z: Z, faces: 262, wide: 5, long: 6, high: 6.5, kind: 'pillow', made: 'rock' });
  k.lump({ name: 'snow behind the rock', x: X - 7, z: Z + 1, faces: 262, wide: 4, long: 7, high: 2.2, made: 'slab' });
  k.extra({
    key: 'scoop', name: 'The Scoop', x: X, z: Z, text: 'A hollow the wind has carved around a rock, 46 m across, with walls you can ride.',
  });
  k.start('scoop', {
    x: 3072, z: 842, faces: 192, speed: 8, end: 95,
    lines: ['In from the north, once around the rock, out at the bottom.', 'Up the wall and back down, as often as your speed lasts.', 'Out over the rim on the right and you have found Leftovers.', 'The snow behind the rock is a small jump back into the bowl.'],
  });
}

function leftovers(k) {
  // The rib of rock that hides it from the rest of the bowl. Snow reaches up its sides.
  k.ridge({
    name: 'the rib', left: 54, right: 54, round: 1.2, toe: 3, step: 4, made: (s, t) => (Math.abs(t) < 5 ? 'rock' : 'powder'),
    path: [[2972, 950, 0], [2940, 951, 10], [2900, 967, 15], [2860, 994, 16], [2812, 1009, 15], [2770, 1024, 12], [2738, 1036, 0]],
  });
  // Three small drops straight across the floor. They end before the sides do.
  k.cliff({ name: 'first leftover', path: [[2907, 920], [2918, 946]], drop: 1.6, back: 16, fade: 5, step: 2 });
  k.cliff({ name: 'second leftover', path: [[2849, 949], [2865, 973]], drop: 2.4, back: 18, fade: 5, step: 2 });
  k.cliff({ name: 'third leftover', path: [[2794, 972], [2804, 998]], drop: 2, back: 18, fade: 5, step: 2 });
  k.start('leftovers', {
    x: 2996, z: 921, faces: 270, speed: 4, end: 250,
    lines: ['Down the middle: three drops, 1.6 to 2.4 m, none of them in a hurry.', 'Both sides curve up. Turn on them and the drops go past beside you.', 'The left side is the rib. Ride up it, but not over it.', 'At the end Ice Tray lies on your left. Straight on is the way to Brain Freeze.'],
  });
}

const ROWS = 6;
const COLS = 5;
const LONG = 5.8; // from one block to the next below it
const WIDE = 6.4; // and to the one beside it
const SOFT = 7; // meters at both sides over which the blocks get lower and lower

function tray(k) {
  const X = 2694;
  const Z = 1060;
  const faces = 240;
  // The water froze in rows, and not one of them is quite straight.
  const wave = (t) => 0.55 * Math.sin(t * 0.33 + 1) + 0.3 * Math.sin(t * 0.81);
  const wide = COLS * WIDE;
  k.field({
    name: 'Ice Tray', x: X, z: Z, faces, long: ROWS * LONG, wide, size: 0.5, made: 'powder',
    // Snow has filled up behind every block, so there is nothing to run into: each one rises out of the hill, lies level
    // on top, and ends in a drop of 2 m onto the next. Hopping keeps your speed as it is. Between two blocks side by side
    // there is only a shallow dent, because people cross here from every direction.
    raise(s, t, y) {
      const at = s + wave(t) * smooth((ROWS * LONG / 2 - Math.abs(s)) / 3);
      const i = Math.min(ROWS - 1, Math.max(0, Math.floor(at / LONG + ROWS / 2)));
      const u = at - (i - ROWS / 2) * LONG;
      const v = Math.abs(t - (Math.min(COLS - 1, Math.floor(t / WIDE + COLS / 2)) - COLS / 2 + 0.5) * WIDE);
      const rise = smooth(u / 5) * 0.35 + Math.min(1, u / 5) * 0.65;
      const dent = 0.3 * (1 - smooth((WIDE / 2 - v) / 1.6));
      const side = smooth((wide / 2 - Math.abs(t)) / SOFT);
      return y + Math.max(0, (1.75 - 0.05 * i) * side - dent * side) * rise * smooth((LONG - 0.5 - u) / 0.5);
    },
  });
  // A line on every edge, so that you can count them from above.
  for (let i = 1; i <= ROWS; i++) {
    const points = [];
    for (let t = -wide / 2 + SOFT - 2; t <= wide / 2 - SOFT + 2; t += 1.5) {
      const s = (i - ROWS / 2) * LONG - 1.05;
      const p = k.from(X, Z, faces, s - wave(t) * smooth((ROWS * LONG / 2 - Math.abs(s)) / 3), t);
      points.push([p.x, p.z]);
    }
    k.dye({ points, wide: 0.1 });
  }
  const p = k.from(X, Z, faces, -36);
  k.start('icetray', {
    x: p.x, z: p.z, faces, speed: 4, end: 58,
    lines: ['Six blocks down. Hop from each to the next, 2 m at a time.', 'Faster: every second one.', 'Out to the left or the right they get lower and lower, down to nothing.', 'Diagonal is hardest. You land across the hill.'],
  });
}
