// Everything in Salt Lick Park that is made of snow and is not a jump: banked turns, the Splashback, the steps, the hip
// and The Cellar.

import { RAD } from '../../numbers.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export const CELLAR = { x: 1236, z: 3130, faces: 270 };
export const STOOL = { x: 1492, z: 3422, faces: 270 };

export function shape(k) {
  k.level({ name: 'under The Cellar', ...CELLAR, long: 50, wide: 42, blend: 18, tilt: 5, lift: 0.5, groomed: true });
  k.line({ name: 'under the steps', ...STOOL, half: 17, blend: 18, draw: (p) => p.line(76, -18) });
}

export function build(k) {
  berms(k);
  splashback(k);
  funnel(k);
  steps(k);
  hip(k);
  cellar(k);
}

/** A bank on the outside of a turn. Walk along `path` with the wall on your right. */
function wall(k, name, path, { r = 5, steep = 60, top = 1.6, fade = 9 } = {}) {
  return k.sweep({ name, path, step: 1, fade, from: 0, section: (p) => p.arc(steep, r).mark('top').arc(0, 0.8).line(top).lineToHeight(0, -38) });
}

function berms(k) {
  wall(k, 'the first noodle', [[1584, 3020], [1572, 3032], [1563, 3054], [1557, 3076]]);
  wall(k, 'the second noodle', [[1506, 3078], [1512, 3098], [1526, 3110], [1544, 3112], [1560, 3104], [1570, 3090]], { r: 6 });
  wall(k, 'the third noodle', [[1510, 2990], [1505, 2968], [1490, 2951], [1466, 2947], [1447, 2953], [1439, 2968]], { r: 6 });
  k.extra({ key: 'spaghetti', name: 'Spaghetti', x: 1540, z: 3060, text: 'Three banked turns, thrown at the hill to see if they stick.' });
  k.start('spaghetti', {
    x: 1626, z: 3020, faces: 270, speed: 8, end: 300, lines: [
      'Stay high on all three walls and never brake.',
      'Cut low, and pop out over the top of the next one.',
      'Backward, if you have said goodbye to everybody.',
    ],
  });
  // Whoever comes out of the pipe at full speed is turned onto the road, and not into the forest.
  wall(k, 'the doormat', [[1029, 3190], [1027, 3226], [1034, 3254], [1056, 3274], [1086, 3280]], { r: 7, steep: 62, top: 2, fade: 14 });
  // Behind the Ladle the lift is not far. This one brings you around the corner.
  wall(k, 'the crook of the Ladle', [[1350, 3186], [1368, 3188.5], [1386, 3187], [1400, 3181], [1410, 3172]], { r: 5, steep: 50, top: 0.4, fade: 7 });
  wall(k, 'the turn to Pour', [[1846, 3292], [1855, 3326], [1867, 3354], [1879, 3369]], { r: 7, steep: 45 });
}

/** The wall behind the sink: 90 m long, and you can ride it like the side of a pipe. */
function splashback(k) {
  k.sweep({
    name: 'the Splashback', step: 1, fade: 14, from: 0,
    path: [[1552, 3329], [1568, 3344], [1592, 3365], [1622, 3386], [1658, 3401], [1696, 3406]],
    section: (p) => p.arc(72, 6.2).lineToHeight(5.4).mark('top').line(3, 0).lineToHeight(0, -36),
  });
  k.extra({ key: 'splashback', name: 'The Splashback', x: 1625, z: 3380, text: 'The wall behind the sink, 90 m long and over 5 m high. Write something on it.' });
  k.start('splashback', {
    x: 1752, z: 3389, faces: 270, speed: 10, end: 190, lines: [
      'Up the wall, a slow turn at the top, and down again.',
      'Along the whole wall with one hand on it.',
      'Out over the rim and back in.',
      'Past it, straight into Deep Sink.',
    ],
  });
}

/**
 * Before the pipe its walls grow out of the snow, and behind it they sink back into it. Otherwise you would ski into
 * their cut ends, or fall off them. Same shape as Deep Sink.
 */
function funnel(k) {
  const bend = 6.2 * (1 - Math.cos(80 * RAD));
  const out = 3.6 + 6.2 * Math.sin(80 * RAD) + (6.7 - bend) / Math.tan(80 * RAD) + 4 + 6.7 / Math.tan(38 * RAD);
  const end = (name, from, to, more, scale) => k.sweep({
    name, path: [[from, 3300], [to, 3300]], step: 1, from: -out, scale, more,
    inside: (marks, t) => t > marks.left.s && t < marks.right.s, // skis should know that it is the same pipe
    section: (p) => p.lineToHeight(6.7, 38).line(4, 0).mark('left').lineToHeight(bend, -80).arc(0, 6.2).line(7.2).arc(80, 6.2).lineToHeight(6.7).mark('right').line(4, 0).lineToHeight(0, -38),
  });
  end('the way into Deep Sink', 1533, 1515, [0, 180], (s, long) => smooth(s / long));
  end('the way out of Deep Sink', 1335, 1309, [198, -26], (s, long) => smooth(1 - s / long));
}

const TREAD = 8;
const RISER = 2.6;
/** Five steps down. Each tread is nearly flat, so how many you clear is up to you. */
function steps(k) {
  const one = TREAD + RISER;
  const high = 1.5;
  k.field({
    name: 'the Step Stool', ...k.from(STOOL.x, STOOL.z, 270, 8 + (5 * one) / 2, -8), faces: 270, long: 5 * one, wide: 13, made: 'groomed', size: 0.9, sideCuts: [-6.2, 6.2],
    raise(s, t, y) {
      const at = (s + 2.5 * one) % one;
      const up = at < TREAD ? (at / TREAD) * high : high * (1 - (at - TREAD) / RISER);
      return y + up * (1 - smooth((Math.abs(t) - 6.1) / 0.4));
    },
  });
  k.extra({ key: 'stool', name: 'The Step Stool', ...k.from(STOOL.x, STOOL.z, 270, 30, -8), text: 'Five steps down the cellar stairs. Take them one at a time, or do not take them at all.' });
  k.start('stool', {
    ...k.from(STOOL.x, STOOL.z, 270, -8, -8), faces: 270, speed: 6, end: 82, lines: [
      'One step at a time, like an adult.',
      'Two at a time, like a child.',
      'Past them on the right, over the side hits.',
    ],
  });
}

/** A kicker with its landing on the side. Leave it a little to the left, and the hill turns you down the run. */
function hip(k) {
  const long = 5.6;
  const high = 1.3;
  k.field({
    name: 'the hip', ...k.from(2016, 3134, 281, 8), faces: 281, long: 28, wide: 26, made: 'groomed', size: 0.8, cuts: [-8],
    raise(u, t, y) {
      const s = u + 8; // the lip is at 0
      if (s < -long) return y;
      if (s <= 0) return y + high * ((s + long) / long) ** 2 * (1 - smooth((Math.abs(t) - 3) / 0.4));
      const top = (high - 0.15) * (1 - smooth((s - 8) / 13));
      const side = t < -2.5 ? (-2.5 - t) * 0.42 : t > 3 ? (t - 3) * 4 : 0;
      return y + Math.max(0, top - side);
    },
  });
}

/** How high the spine is, `off` meters in from its foot: a bend up to 40 degrees, and then over a round top. */
function spine(off) {
  const top = 0.8; // meters that the top takes
  const bend = Math.min(off, 3 - top);
  const over = Math.max(0, off - bend);
  return 3.4 - Math.sqrt(3.4 * 3.4 - bend * bend) + 0.85 * over * (1 - over / (2 * top));
}

/** A skate pool for skis: round walls, a spine down the middle, and a low rim at the bottom to ride out over. */
function cellar(k) {
  const half = 8; // of the straight part
  const wide = 15; // from the middle to the rim
  const r = 4.4;
  const steep = 66;
  const run = r * Math.sin(steep * RAD);
  const rim = r * (1 - Math.cos(steep * RAD));
  const wallAt = (u) => (u <= 0 ? 0 : u < run ? r - Math.sqrt(r * r - u * u) : rim);
  k.field({
    name: 'The Cellar', x: CELLAR.x, z: CELLAR.z, faces: 270, long: 58, wide: 42, made: 'groomed', size: 0.7,
    raise(s, t, y) {
      const d = Math.hypot(Math.max(0, Math.abs(s) - half), t);
      // Low in the middle of both ends: one is the way in, the other the way out. Wide enough to miss the spine.
      const open = Math.abs(s) > half ? 1 - 0.9 * smooth((14.5 - Math.abs(t)) / 5.5) : 1;
      let up = wallAt(d - (wide - run)) * open;
      if (d > wide + 2) up = Math.max(0, up - (d - wide - 2) * 0.62);
      // The spine: two round sides that meet in a round top on the middle line, and long noses at both ends.
      const off = 3 - Math.abs(t);
      if (off > 0) up = Math.max(up, spine(off) * smooth((11 - Math.abs(s - 1)) / 7));
      return y + up;
    },
  });
  k.extra({ key: 'cellar', name: 'The Cellar', x: CELLAR.x, z: CELLAR.z, text: 'A round bowl for salt and potatoes. Somebody left the door open.' });
  k.start('cellar', {
    x: 1276, z: 3136, faces: 270, speed: 5, end: 70, lines: [
      'In over the low rim, around the wall, out at the bottom.',
      'From one side of the spine to the other.',
      'Over the whole spine from end to end.',
      'Around and around until somebody calls you for dinner.',
    ],
  });
}
