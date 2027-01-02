// Deep Sink, the giant pipe, and Finger Bowl, the small one beside its foot where you learn what to do in the big one.
//
// The big one is 220 m long, 22 m from edge to edge, and its walls are 7 m high. You come into it three ways: from Shake,
// from Pour, and around the corner from Second Helping. And there is a start on the hill above it, for competitions
// (event.js), from where you arrive in it with all the speed it can use.

import { RAD } from '../../numbers.js';
import { smooth, wall } from './bits.js';
import { TOP } from './park-contests.js';

/** Both pipes run straight west. `x0` is where the walls are whole, `x1` where they end. */
export const SINK = { x0: 1542, x1: 1322, z: 3288, floor: 8.4, r: 6.6, high: 7, steep: 80, deck: 4, grow: 17, sink: 28 };
export const BOWL = { x0: 1296, x1: 1206, z: 3365, floor: 6.2, r: 3.8, high: 3.5, steep: 70, deck: 2.5, grow: 14, sink: 16 };

const FALLS = 19; // degrees, the floor of the big one

/** Once before the ways are made, so that they know how high the pipe begins, and `again` after them, because it has to be exact. */
export function shape(k, again = false) {
  // A shelf beside the way from Pour, cut into the hill, and a steep way down from it.
  k.level({ name: 'the top of the tap', x: TOP.x + 4, z: TOP.z, faces: 270, long: 15, wide: 13, blend: 13, tilt: 5, lift: again ? 0 : -5.5, groomed: true });
  k.line({ name: 'the way in from the top', x: TOP.x - 3, z: TOP.z, faces: 270, half: 5.5, blend: 6, draw: (p) => p.line(2, -8).arc(-21, 14).line(31) });
  // The floor has to fall evenly, or nobody gets six hits out of it. Up where the ways come together only the floor itself is
  // drawn, so that the hill beside it can lead you in.
  const END = 1299;
  const floor = (name, x, half, blend) => k.line({ name, x, z: SINK.z, faces: 270, half, blend, draw: (p) => p.line((x - END) / Math.cos((FALLS * Math.PI) / 180), -FALLS) });
  floor('the floor of Deep Sink', SINK.x0 + SINK.grow, 13, 12);
  floor('under Deep Sink', SINK.x0 - 2, 27, 14);
  if (!again) return;
  k.run({ name: 'the way to Finger Bowl', path: [[1438, 3402], [1400, 3392], [1360, 3376], [1326, 3366], [1306, 3365]], half: 9, blend: 14, calm: 30 });
  k.line({ name: 'under Finger Bowl', x: 1312, z: BOWL.z, faces: 270, half: 15, blend: 14, draw: (p) => p.line(126, -11) });
}

/**
 * Before a pipe its walls grow out of the snow, and behind it they sink back into it. Otherwise you would ski into their
 * cut ends, or fall off them.
 */
function pipe(k, name, o) {
  const bend = o.r * (1 - Math.cos(o.steep * RAD));
  const wall = o.r * Math.sin(o.steep * RAD) + (o.high - bend) / Math.tan(o.steep * RAD);
  const out = o.floor / 2 + wall + o.deck + o.high / Math.tan(38 * RAD);
  const long = o.x0 - o.x1;
  const end = (what, from, to, more, scale) => k.sweep({
    name: what, path: [[from, o.z], [to, o.z]], step: 1, from: -out, scale, more,
    inside: (marks, t) => t > marks.left.s && t < marks.right.s, // skis should know that it is the same pipe
    section: (p) => p.lineToHeight(o.high, 38).line(o.deck, 0).mark('left').lineToHeight(bend, -o.steep).arc(0, o.r).line(o.floor)
      .arc(o.steep, o.r).lineToHeight(o.high).mark('right').line(o.deck, 0).lineToHeight(0, -38),
  });
  end(`the way into ${name}`, o.x0 + o.grow, o.x0, [0, long], (s, l) => smooth(s / l));
  k.pipe({ name, path: [[o.x0, o.z], [o.x1, o.z]], floor: o.floor, r: o.r, high: o.high, steep: o.steep, deck: o.deck, more: [o.grow, 0] });
  end(`the way out of ${name}`, o.x1, o.x1 - o.sink, [long + o.grow, -o.sink], (s, l) => smooth(1 - s / l));
}

export function build(k) {
  pipe(k, 'Deep Sink', SINK);
  pipe(k, 'Finger Bowl', BOWL);
  k.start('sink', {
    x: 1556, z: SINK.z, faces: 270, speed: 12, end: 234, // its walls already rise on both sides, so even a stick held from the first moment stays inside
    lines: [
      'Wall to wall, six hits, and every one a bit higher.',
      'Crouch in the bend, stand up on the wall, let go at the edge. That is where the height comes from.',
      'A 540 on one wall and a 720 on the other.',
      'Turn up the hill instead of down it: that is an alley-oop.',
      'Straight down the floor, if you only want to look.',
    ],
  });
  k.extra({ key: 'fingerbowl', name: 'Finger Bowl', x: 1250, z: BOWL.z, text: 'A small pipe to learn in, 90 m long, with walls of 3.5 m.' });
  k.start('fingerbowl', {
    x: 1306, z: BOWL.z, faces: 270, speed: 7, end: 105,
    lines: [
      'Hold the stick to one side until you are over the edge, then to the other. That is all of it.',
      'Up one wall, half a turn, down again.',
      'Seven small airs, and then the big one next door.',
    ],
  });
  // From Pour people come at 80 km/h. This bank turns them into the pipe.
  wall(k, 'the spout', [[1600, 3231], [1585, 3234], [1571, 3242], [1561, 3254], [1557, 3265]], { r: 6, steep: 58, top: 1.6, fade: 13 });
  gate(k, TOP);
  tap(k);
}

/** The giant tap over the start: whoever sees it from anywhere on the mountain knows where the sink is. One foot, beside the shelf. */
function tap(k) {
  const at = { x: TOP.x + 9, z: TOP.z + 13 };
  const over = { x: at.x, faces: 270 };
  k.post({ name: 'the giant tap', ...at, high: 14, trunk: 0.9, tone: 'steel' });
  k.box({ ...over, z: TOP.z + 6.5, long: 1.5, wide: 15, high: 1.5, on: 12.6, tone: 'steel' });
  k.box({ ...over, z: TOP.z, long: 1.5, wide: 1.5, high: 3, on: 9.6, tone: 'steel' });
  k.box({ ...over, z: at.z, long: 0.9, wide: 5.5, high: 0.9, on: 15, tone: 'dark' });
}

/** Two posts with a beam, to ski through: here a competition begins. */
export function gate(k, { x, z, faces, half }) {
  for (const t of [-half, half]) k.post({ name: 'gate', ...k.from(x, z, faces, 0, t), high: 3.4, trunk: 0.12, tone: 'dark' });
  k.box({ x, z, faces, long: 0.5, wide: 2 * half + 0.8, high: 0.7, on: 3.2, tone: 'sign' });
  const [a, b] = [-half, half].map((t) => k.from(x, z, faces, 0, t));
  k.dye({ points: [[a.x, a.z], [b.x, b.z]], wide: 0.3 });
}
