// 51. The Foreman (p.42), and what has been left lying on him: Clock In, Swing Shift, Double Shift and the salt under the
// belt that makes the Half Shift loop (p.9) come out where it should.

import { RAD } from '../../numbers.js';
import { way } from '../frames.js';
import { ease } from '../shapes.js';
import { BED, lamp, ledge, slab, trail } from './shift-sand.js';

/** Seventy years of salt that fell off the belt. */
export const SPILL = [[5123, 1775], [5152, 1880], [5174, 1985], [5178, 2045]];

export function foreman(k) {
  // Two knees in the west face, beside the straight line and not in it.
  for (const [x, z] of [[4905, 1528], [4862, 1548]]) k.lump({ name: 'a knee', x, z, faces: 268, long: 15, wide: 10, high: 2.3, kind: 'hill', made: 'loose', drawn: false });
  k.sign({ x: 5056, z: 1545, faces: 90, text: 'The Foreman', number: 51 });
  k.start('foreman', {
    x: 5052, z: 1550, faces: 262, speed: 5, end: 330,
    lines: [
      'Straight down the west face. Crouch and you touch 100 km/h.',
      'The two knees on the right of it, for a second and a half of air each.',
      'Southwest along the crest, then off it to the Lunch Table.',
      'East along the crest. It rolls, and it ends at the Picket Line.',
    ],
  });
}

/** The loop: off the top, down the face beside the belt, and over seventy years of spilled salt to the foot of it. */
export function halfShift(k) {
  ledge(k, { name: 'where the belt lets go', x: 5062, z: 1600, r: 5, top: k.sea(5062, 1600) - BED + 0.7, made: 'saltflat' });
  trail({ name: 'spilled salt', path: SPILL, half: 12, made: 'salt' });
  const faces = way(5153, 1880, 5174, 1985);
  // The left side: three salt tables, one after the other.
  for (const s of [0, 34, 68]) {
    const p = k.from(5150, 1868, faces, s, -6.5);
    slab(k, { name: 'a salt table', ...p, faces, half: 2.6, made: 'salt', draw: (pen) => pen.arc(13, 20).mark('lip').arc(0, 2).line(7).arc(-12, 9).lineToHeight(0.35).arc(0, 14) });
  }
  // The right side: two lengths of the old belt frame. They come out of the salt, so you ride straight on.
  for (const [s, long] of [[14, 20], [58, 26]]) {
    const at = (d, t = 7) => k.from(5150, 1868, faces, s + d, t);
    const a = at(0);
    const m = at(5);
    const b = at(long);
    k.rail({ name: 'the old belt frame', kind: 'flat', wide: 0.3, points: [[a.x, a.z, 0.1], [m.x, m.z, 0.45], [b.x, b.z, 0.45]] });
  }
  for (const s of [-20, 45, 110]) {
    const p = k.from(5150, 1868, faces, s, -14);
    lamp(k, p.x, p.z);
  }
  k.sign({ x: 5064, z: 1571, faces: 340, text: 'Half Shift' });
  k.extra({ key: 'halfshift', name: 'Half Shift', x: 5100, z: 1700, text: 'From the top to the foot of the belt in half a minute, the last part on spilled salt.' });
  k.start('halfshift', {
    x: 5055, z: 1556, faces: 151, speed: 5, end: 480,
    lines: [
      'Down beside the belt, not over it, and hold on. The salt carries you to its foot.',
      'The left side of the salt: three tables in a row.',
      'The right side: two lengths of the old belt frame.',
      'Step onto the belt and do it again.',
    ],
  });
}

/** A length of steel chute from the salt belt. Steel lets you go faster than sand ever does (p.49). */
export function clockIn(k) {
  const x = 5199;
  const z = 1566;
  const faces = 160;
  const end = k.from(x, z, faces, 50);
  const fall = Math.atan((k.sea(x, z) - k.sea(end.x, end.z)) / 50) / RAD;
  const chute = slab(k, {
    name: 'the chute', x, z, faces, on: 0.04, half: 2.1, wall: (d) => 0.25 + 0.9 * Math.max(0, d - 52) ** 0.5, made: (s) => (s < 53 ? 'steel' : 'rippled'),
    draw: (pen) => pen.line(50 / Math.cos(fall * RAD), -fall).mark('sand').arc(-16, 20).mark('lip'),
  });
  const lip = chute.marks.lip.s;
  // Its turned-up edges. Enough to keep you in, not enough to stop you from hopping out. They begin slowly, so you can slide
  // in from the side.
  for (const side of [-1, 1]) {
    const [a, b] = [1, 49].map((d) => k.from(x, z, faces, d, side * 1.95));
    k.sweep({ name: 'the edge of the chute', path: [[a.x, a.z], [b.x, b.z]], from: -0.3, made: 'steel', scale: (d) => Math.min(1, d / 14), section: (pen) => pen.lineToHeight(0.3, 50).line(0.1, 0).lineToHeight(0, -50) });
  }
  const [l, r] = [-2.1, 2.1].map((t) => k.from(x, z, faces, lip - 0.15, t));
  k.dye({ points: [[l.x, l.z], [r.x, r.z]], wide: 0.25 });
  k.box({ x: 5193, z: 1563, faces, long: 1.2, wide: 0.8, high: 2.1, tone: 'steel' }); // the time clock
  k.sign({ x: 5203.5, z: 1566, faces: 343, text: 'Clock In' });
  k.extra({ key: 'clockin', name: 'Clock In', x, z, text: 'Sixty meters of steel chute on a sand face, with a lip of wet sand at the end of it.' });
  const top = k.from(x, z, faces, -7);
  k.start('clockin', {
    ...top, faces, speed: 5, end: 130,
    lines: [
      'Down the steel, over the lip at 80 km/h, and almost two seconds of air above the face.',
      'Hop off the side of the steel before the lip and use the speed for one huge turn.',
      'Beside the chute on plain sand. Slower, and nothing to jump.',
      'Come along the crest from the top and drop straight in.',
    ],
  });
}

/** A gully the wind winds down the north face. Sand has no grip at all (p.50), so the banks are what you turn against. */
export const SWING = Array.from({ length: 29 }, (_, i) => {
  const r = 20 + i * 9.2;
  const t = 6.5 * Math.sin(((r - 20) / 94) * Math.PI * 2) * Math.min(1, i / 4);
  const a = 352 * RAD;
  return [5050 + Math.sin(a) * r + Math.cos(a) * t, 1550 - Math.cos(a) * r + Math.sin(a) * t];
});

export function swingShift(k) {
  // Banks as steep as sand can stand, with round tops: ride up one too fast and you roll over it, out onto the open face.
  k.sweep({
    name: 'Swing Shift', path: SWING, step: 3, fade: 26, made: 'loose', from: -16.4,
    section: (p) => p.arc(27, 7).line(3.1).arc(-35, 3.6).line(1.2).arc(0, 8.4).line(2).arc(35, 8.4).line(1.2).arc(-27, 3.6).line(3.1).arc(0, 7),
  });
  k.sign({ x: 5060, z: 1537, faces: 172, text: 'Swing Shift' });
  k.extra({ key: 'swingshift', name: 'Swing Shift', x: 5035, z: 1440, text: 'A winding gully of sand, 260 m long, with a bank at every bend.' });
  k.start('swingshift', {
    x: 5049, z: 1543, faces: 352, speed: 5, end: 290,
    lines: [
      'Stay low and lean into every bank. Six bends.',
      'Ride high and slash the top of every bank.',
      'Cut across from bank to bank and hop the corners.',
      'Out over the last bank and down the open face.',
    ],
  });
}

/** Two dunes at the foot of the north face, close enough to jump from one crest to the other. */
export function doubleShift(k) {
  const faces = 22;
  const middle = k.from(5050, 1550, faces, 240);
  const from = BED - 2260;
  k.field({
    name: 'two dunes back to back', ...middle, faces, long: 180, wide: 130,
    raise(s, t, y) {
      const on = s + 240 - 222 - t * t * 0.004; // meters past the first crest, which bends away at both ends
      const lower = t * t * 0.0065;
      const first = from + 54 - lower - (on < 0 ? -on * 0.12 : on * 0.65);
      const second = from + 45 - lower * 1.15 - (on < 12 ? (12 - on) * 0.06 : (on - 12) * 0.65);
      const one = y + ease(first - y, 14);
      return one + ease(second - one, 2);
    },
    // The wind has packed the back of the first one.
    made: (s, t) => (Math.abs(t) < 9 && s > -46 && s + 18 - t * t * 0.004 < 0 ? 'saltflat' : null),
  });
  const [a, b] = [-7, 7].map((t) => k.from(5050, 1550, faces, 221.8 + t * t * 0.004, t));
  k.dye({ points: [[a.x, a.z], [b.x, b.z]], wide: 0.25 });
  const s = k.from(5050, 1550, faces, 120, 9);
  k.sign({ ...s, faces: faces + 180, text: 'Double Shift' });
  const p = k.from(5050, 1550, faces, 222);
  k.extra({ key: 'doubleshift', name: 'Double Shift', ...p, text: 'Two dunes back to back. 12 m from crest to crest, over the hollow between them.' });
  const go = k.from(5050, 1550, faces, 130);
  const gate = k.from(5050, 1550, faces, 60);
  k.start('doubleshift', {
    ...go, faces, speed: 17, end: 130, gate: [gate.x, gate.z],
    lines: [
      'Crest to crest, 12 m, and down the far side.',
      'Left or right of the middle, where both crests are lower and closer to the sand.',
      'Too slow for the gap? Land on the flat back of the second dune and roll off its front.',
    ],
  });
}
