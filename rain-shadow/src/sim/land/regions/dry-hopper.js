// 61. The Hopper (p.43), at the end of the belt road, and Double Time beside it: a factory with a roof like a saw.

import { drawProfile } from '../../profile.js';
import { heap, road, slab } from './dry-ground.js';

// `faces` is the way the belt comes in and the spout goes out.
export const HOPPER = { x: 5347, z: 3106, faces: 160, r: 8, floor: 6.2 };

// From the middle outward: a small flat floor, a bend, the steel, a rim to stand on, and the salt it has spilled.
const side = drawProfile(0, 0, 0).line(1.6).arc(45, 4).lineTo(HOPPER.r).mark('rim').arc(0, 0.5).line(0.5).lineToHeight(-HOPPER.floor + 0.5, -36).arc(0, 3).done();
export const RIM = side.marks.rim.y;
// Along the middle: the belt tips over the back of the funnel, and the spout lets go of you on the other side.
const belt = drawProfile(-31, 6.2, -7).lineTo(-14.4).arc(-27, 22).lineToHeight(0.99).arc(0, 9).done();
const spout = drawProfile(0, 0, 0).line(2.5).arc(-15, 16).lineToHeight(-HOPPER.floor + 0.35).arc(0, 10).done();
const o = { y: 0, slope: 0 };
const fill = (y, low, high) => Math.min(high, Math.max(low, y));

/** Meters over the floor of the funnel, `s` along the way through it and `t` to the right. */
function funnel(s, t) {
  const r = Math.hypot(s, t);
  // Lower where the spout is, so that you can also leave over the rim without much air.
  let h = Math.min(side.at(Math.min(side.endS, r), o).y, RIM * (1 - 0.4 * Math.max(0, s / (r || 1))));
  const w = Math.abs(t);
  if (s < 0) {
    const y = belt.at(s, o).y;
    h = fill(h, y - Math.max(0, w - 2.3) * 0.9, y + Math.max(0, w - 2.1) * 1.1);
  } else {
    const y = spout.at(Math.min(s, spout.endS), o).y;
    h = fill(h, y - Math.max(0, w - 2.1) * 0.9, y + Math.max(0, w - 1.7));
  }
  return h;
}

export function build(k) {
  k.field({
    name: 'The Hopper', ...HOPPER, long: 62, wide: 2 * side.endS, size: 0.6,
    raise: (s, t, y) => Math.max(y, HOPPER.floor - 200 + funnel(s, t)),
    made: (s, t) => (Math.hypot(s, t) < HOPPER.r + 0.6 || (Math.abs(t) < 2.1 && s < spout.endS) ? 'steel' : funnel(s, t) > 0.05 - HOPPER.floor ? 'salt' : null),
  });
  doubleTime(k);
}

export const SAW = { x: 5231, z: 2990, faces: 262, long: 67, wide: 48, top: 12.4, teeth: 4 };

export const BRIDGE = [[5315, 2922, 25.3], [5314, 2950, 21.8], [5307, 2968, 18.6], [5295, 2979, 15.6], [5280, 2983.2, 13.4], [5265, 2985.3, 12.45]];

function doubleTime(k) {
  // Off the belt road to the right, over a bridge of salt, and onto the first roof.
  heap({ name: 'the bridge to Double Time', path: BRIDGE, step: 3, half: 5 });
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
  road({ name: 'behind the factory', path: [[5186, 2996], [5164, 3002], [5150, 3020], [5152, 3040], [5166, 3050]], half: 8 });
  k.sweep({
    name: 'the bank behind the factory', path: [[5134, 2984], [5132, 3002], [5135, 3022], [5146, 3040], [5160, 3052]].map(([x, z]) => [x - 4, z + 3]), from: 0, step: 2, fade: 14, made: 'salt',
    section: (pen) => pen.arc(42, 6).lineToHeight(2.6).arc(0, 1.2).line(1).lineToHeight(0.3, -36).arc(0, 2),
  });
}
