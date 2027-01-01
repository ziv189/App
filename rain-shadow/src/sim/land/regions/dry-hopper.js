// 61. The Hopper (p.43), at the end of the belt road, and Double Time beside it: a factory with a roof like a saw.

import { drawProfile } from '../../profile.js';
import { drift, heap, narrows, road, slab, strip } from './dry-ground.js';

/**
 * `faces` is the way the belt road comes. It doesn't aim at the middle: it comes in along the wall on the left, `in` meters
 * beside the middle, and then the funnel takes you round to the right. `floor` is over the lake bed.
 */
export const HOPPER = { x: 5347, z: 3107, faces: 161, r: 12.5, in: 9, floor: 4.4 };

// From the middle outward: a flat floor, a bend, the steel, a rim to stand on, and the salt it has spilled.
const side = drawProfile(0, 0, 0).line(2.6).arc(46, 8).lineTo(HOPPER.r).mark('rim').arc(0, 1.4).line(1).lineToHeight(-HOPPER.floor + 0.5, -35).arc(0, 4).done();
export const RIM = side.marks.rim.y;
const WALL = Math.tan((46 * Math.PI) / 180);
const o = { y: 0, slope: 0 };
const fill = (y, low, high) => Math.min(high, Math.max(low, y));
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** How high the steel is where the way in touches the wall, and the way down to there from the end of the road. */
const touches = side.at(HOPPER.in, { y: 0, slope: 0 }).y;
export const DOOR = { s: -33, high: 12.5 - HOPPER.floor };
const way = drawProfile(0, touches, 0).arc(13, 70).lineToHeight(DOOR.high - 0.48).arc(5, 20).line(30).done();

/** Meters over the floor of the funnel, `s` along the way in and `t` to the right of the middle. */
function funnel(s, t) {
  const r = Math.hypot(s, t);
  // In front the rim is lower. That is where whoever is fast enough leaves.
  const low = 1 - 0.3 * smooth((s / (r || 1) - 0.1) / 0.8) * smooth(r / 6);
  let h = Math.min(side.at(Math.min(side.endS, r), o).y, RIM * low);
  if (s < 1) {
    // The way in lies flat where it leaves the road and leans with the wall where it meets it.
    const y = way.at(Math.max(0, -s), o).y;
    const out = -t - HOPPER.in;
    const lean = WALL * smooth((s + 17) / 17);
    const on = y + lean * fill(out, -2.6, 2.6);
    const off = Math.max(0, Math.abs(out) - 2.6);
    const w = smooth((1 - s) / 3);
    h += (fill(h, on - off * 0.9, on + off * 1.1) - h) * w;
  }
  return h;
}

export function build(k) {
  k.field({
    name: 'The Hopper', x: HOPPER.x, z: HOPPER.z, faces: HOPPER.faces, long: 2 * side.endS + 8, wide: 2 * side.endS, size: 0.6,
    raise: (s, t, y) => Math.max(y, HOPPER.floor - 200 + funnel(s, t)),
    made: (s, t) => (Math.hypot(s, t) < HOPPER.r + 0.9 ? 'steel' : funnel(s, t) > 0.05 - HOPPER.floor ? 'salt' : null),
  });
  outBelt(k);
  // Over the rim and down the salt you come to Main Street, already on your way to the pictures.
  road({ name: 'from the Hopper', path: [[5353, 3124], [5361, 3147], [5384, 3172], [5430, 3190], [5488, 3200]], half: narrows(14, 7, 10, 60) });
  doubleTime(k);
}

/** "Somebody has to get the last of it out." From the floor up over the lower side, for everybody who has run out of speed. */
function outBelt(k) {
  const at = (s, t = 0) => k.from(HOPPER.x, HOPPER.z, HOPPER.faces, s, t);
  const [a, b] = [at(0.8), at(13.5)];
  k.belt({ name: 'the belt out of the Hopper', from: [a.x, a.z], to: [b.x, b.z], wide: 1.5, speed: 2.2 });
  strip(k, { from: [a.x, a.z], to: [b.x, b.z], wide: 1.5, speed: 2.2 });
}

export const SAW = { x: 5231, z: 2990, faces: 262, long: 67, wide: 48, top: 12.4, teeth: 4 };

export const BRIDGE = [[5315, 2922, 25.3], [5314, 2950, 21.8], [5307, 2968, 18.6], [5295, 2979, 15.6], [5280, 2983.2, 13.4], [5265, 2985.3, 12.45]];

/** The straight way onto the roof. It lies in one line with it, so you only have to go. */
export const DOOR_TO = [[5316, 2978, 20.5], [5300, 2980.3, 17.6], [5284, 2982.5, 14.6], [5265, 2985.2, 12.45]];

function doubleTime(k) {
  // Off the belt road to the right, over a bridge of salt, and onto the first roof.
  heap({ name: 'the bridge to Double Time', path: BRIDGE, step: 3, half: 5 });
  // And a straight one from a little further down the road.
  heap({ name: 'the other bridge to Double Time', path: DOOR_TO, step: 3, half: 4.5 });
  const door = k.from(SAW.x, SAW.z, SAW.faces, -SAW.long / 2);
  const saw = slab(k, {
    name: 'Double Time', ...door, on: SAW.top - (k.sea(door.x, door.z) - 2060), faces: SAW.faces, half: SAW.wide / 2, wall: 0.05, made: 'tin', calm: 0.02,
    draw(pen) {
      pen.line(2);
      for (let i = 0; i < SAW.teeth; i++) pen.line(i ? 10.6 : 8, -7).arc(4, 24).line(0.5).mark(`tooth${i}`).drop(0.8);
      return pen.lineTo(SAW.long, -7);
    },
  });
  const end = k.from(SAW.x, SAW.z, SAW.faces, SAW.long / 2 + 0.3);
  const left = { y: 0, slope: 0 };
  saw.profile.at(SAW.long, left);
  const stands = SAW.top + left.y - 0.3;
  slab(k, { name: 'the way off Double Time', ...end, on: stands, faces: SAW.faces, half: 9, wall: 3, made: 'salt', draw: (pen) => pen.arc(-17, 10).lineToHeight(-stands + 0.4).arc(0, 12) });
  // Whoever comes down the south-west side of Pile Nine goes up the back of the factory and over its last teeth.
  const aside = (t) => k.from(SAW.x, SAW.z, SAW.faces, 16, t);
  drift(k, { ...aside(SAW.wide / 2), faces: SAW.faces - 90, half: 15, high: (t) => 6.6 - t * 0.14 });
  drift(k, { ...aside(-SAW.wide / 2), faces: SAW.faces - 90, half: 15, high: (t) => 5.6 - t * 0.145, down: true });
  road({ name: 'in front of the factory', path: [[5212, 3018], [5206, 3040], [5206, 3062]], half: 15 });
  road({ name: 'behind the factory', path: [[5186, 2996], [5164, 3002], [5150, 3020], [5152, 3040], [5166, 3050]], half: 8 });
  k.sweep({
    name: 'the bank behind the factory', path: [[5134, 2984], [5132, 3002], [5135, 3022], [5146, 3040], [5160, 3052]].map(([x, z]) => [x - 4, z + 3]), from: 0, step: 2, fade: 14, made: 'salt',
    section: (pen) => pen.arc(42, 6).lineToHeight(2.6).arc(0, 1.2).line(1).lineToHeight(0.3, -36).arc(0, 2),
  });
}
