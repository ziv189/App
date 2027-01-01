// 60. The Gantry and 62. Rolling Stock (p.43) stand on one straight line, because of trick 14: off the conveyor and onto
// a wagon (p.56). The long heap from Pile Nine ends at the gantry, and where the gantry lets go of you the hump of the
// rail yard begins. Gravity sorted the wagons here, so the track falls, and every roof is a little lower than the last.
//
// "On the hour they get shunted, so sometimes they are moving" (p.43). On the track beside them it is always that hour.

import { drawProfile } from '../../profile.js';
import { layTrack, longOf, runTrain } from '../trains.js';
import { BED, heap, humps, road, slab, smooth } from './dry-ground.js';

export const LINE = { x: 5122, z: 2878, faces: 264 }; // the top of the gantry, and the way west
/** `on` is how many meters before the bend its frame begins, and `top` how high the bend is over the lake bed. */
export const GANTRY = { long: 38, angle: 18, on: 3.4, top: 36.1 };
export const WAGONS = { count: 11, first: 82, long: 12, gap: 3, high: 3.2, wide: 4, fall: 1.23, tilt: 3.5 };
/** The track beside them, `t` meters to the right, where three wagons and an engine go to and fro. It ends at `foot`. */
export const SHUNT = { t: 5.9, foot: 252, cars: ['wagon', 'wagon', 'wagon', 'engine'], gap: 1.8, top: 3 };

const WAY = WAGONS.long + WAGONS.gap;
const LAST = WAGONS.first + WAGONS.count * WAY - WAGONS.gap;

// The hump drawn from the side, in meters over the lake bed. At the gantry it falls away under it, runs along below it,
// gets steeper where the gantry ends, and then carries the track.
const hump = drawProfile(-16, 36.3, -1).lineTo(-3).arc(-25, 8).lineTo(7).arc(-18, 20).lineTo(33).arc(-27, 20).lineToHeight(18.2).arc(-3.5, 32).lineTo(WAGONS.first - 3).mark('track')
  .lineTo(LAST - 2, (-Math.atan(WAGONS.fall / WAY) * 180) / Math.PI).arc(-9, 20).lineToHeight(0.5).arc(0, 20).done();
const o = { y: 0, slope: 0 };
export const humpAt = (s) => hump.at(s, o).y;

/** The top of wagon `i`, `s` meters past its front end, in meters over the lake bed. */
export const roofAt = (i, s) => board - WAGONS.fall * i - Math.tan((WAGONS.tilt * Math.PI) / 180) * s;
let board = 0;

export function build(k) {
  const at = (s, t = 0) => k.from(LINE.x, LINE.z, LINE.faces, s, t);
  const end = hump.endS;
  const pair = (a, b) => [a, b].map((s) => { const p = at(s); return [p.x, p.z]; });
  heap({
    name: 'the hump', path: pair(-16, end), step: 2, high: (s) => humpAt(s - 16),
    half: (s) => 4.5 + 4.5 * smooth((s - 16) / 20),
  });

  // The gantry. Its frame begins just over the salt, so you ride onto it without a hop. Then it bends down, 38 m of it.
  const steep = (GANTRY.angle * Math.PI) / 180;
  const a = at(-GANTRY.on);
  const b = at(0);
  const c = at(GANTRY.long * Math.cos(steep));
  const low = GANTRY.top - GANTRY.long * Math.sin(steep);
  k.rail({ name: 'The Gantry', kind: 'box', wide: 1.2, made: 'steel', sea: true, points: [[a.x, a.z, BED + humpAt(-GANTRY.on) + 0.12], [b.x, b.z, BED + GANTRY.top], [c.x, c.z, BED + low]] });
  for (const s of [12, 23, 33]) {
    for (const t of [-0.75, 0.75]) {
      const p = at(s, t);
      k.box({ x: p.x, z: p.z, faces: LINE.faces, long: 0.3, wide: 0.3, high: GANTRY.top - Math.tan(steep) * s - humpAt(s) - 0.1, tone: 'steel' });
    }
  }

  // Up onto the first roof, round on top, so that nobody gets thrown across it. And the same again for the track beside it.
  const loading = (name, t, half) => slab(k, { name, ...at(58, t), faces: LINE.faces, half, wall: 0.5, made: 'salt', draw: (pen) => pen.arc(15, 24).line(0.6).arc(-3, 36).mark('top').line(0.4) });
  const ramp = loading('the loading ramp', 0, 2.6);
  shunting(k, at, loading);
  board = ramp.y + ramp.marks.top.y + 2260 - BED - 0.12;
  WAGONS.first = 58 + ramp.long + 1.2;
  layTrack(k, { name: 'the hump', path: pair(WAGONS.first, LAST + 14) });
  for (let i = 0; i < WAGONS.count; i++) {
    const s = WAGONS.first + i * WAY + WAGONS.long / 2;
    k.block({ name: `wagon ${i + 1}`, ...at(s), faces: LINE.faces, long: WAGONS.long, wide: WAGONS.wide, top: BED + roofAt(i, WAGONS.long / 2), tilt: WAGONS.tilt, made: 'tin' });
    // Every third one has an edge worth sliding, left and right in turn.
    if (i % 3 !== 1) continue;
    const t = (i % 2 ? 1 : -1) * (WAGONS.wide / 2 - 0.05);
    const [p, q] = [at(s - 5.9, t), at(s + 5.9, t)];
    k.rail({ name: 'the roof edge', kind: 'edge', sea: true, points: [[p.x, p.z, BED + roofAt(i, 0.1) + 0.04], [q.x, q.z, BED + roofAt(i, 11.9) + 0.04]] });
  }
  const off = at(WAGONS.first + WAGONS.count * WAY - WAGONS.gap + 2.5);
  const last = roofAt(WAGONS.count - 1, WAGONS.long) - 0.9 - (k.sea(off.x, off.z) - BED);
  slab(k, { name: 'the way down', ...off, on: last, faces: LINE.faces, half: 3.2, wall: 1.6, made: 'salt', draw: (pen) => pen.arc(-15, 12).lineToHeight(-last + 0.3).arc(-4, 20).line(3) });
  turn(k, at);
  street(k, at);
}

/**
 * Three wagons and an engine on the track beside them. They go down the hump and up again all day, slower than you walk
 * downhill, so you can jump over from the standing roofs, ride along on theirs, and jump back further down.
 */
function shunting(k, at, loading) {
  const ramp = loading('the other loading ramp', SHUNT.t, 2);
  const foot = at(SHUNT.foot, SHUNT.t);
  const head = at(58 + ramp.long + 0.8, SHUNT.t);
  const track = layTrack(k, { name: 'the shunting track', path: [[foot.x, foot.z], [head.x, head.z]] });
  const from = longOf(SHUNT.cars, SHUNT.gap) + 1;
  const to = track.length - 0.4;
  const takes = (to - from) / SHUNT.top + 8;
  runTrain({ name: 'a wagon being shunted', track, cars: SHUNT.cars, gap: SHUNT.gap, from, to, top: SHUNT.top, wait: 9, start: takes + 6 });
}

const TURN = { s: 272, r: 20 }; // where it begins, and how tight the way through it is

/** The track ends at a wall of salt that takes you round and sends you back into town. */
function turn(k, at) {
  const path = [];
  for (let a = -12; a <= 186; a += 11) {
    const p = at(TURN.s + (TURN.r + 2) * Math.sin((a * Math.PI) / 180), -TURN.r + (TURN.r + 2) * Math.cos((a * Math.PI) / 180));
    path.push([p.x, p.z]);
  }
  k.sweep({
    name: 'the turntable', path, from: 0, step: 1.5, fade: 16, made: 'salt',
    section: (pen) => pen.arc(50, 7).lineToHeight(4).arc(0, 1.2).line(1).lineToHeight(0.4, -36).arc(0, 2),
  });
}

/** Main Street, from the turntable past the loading dock to the far side of town. */
export const STREET = [[4858, 2946], [4900, 2943], [4970, 2939], [5040, 2938], [5096, 2943], [5130, 2960], [5142, 2990], [5146, 3022], [5166, 3050], [5210, 3066], [5265, 3090], [5300, 3114], [5322, 3138], [5356, 3152], [5402, 3156], [5455, 3160], [5497, 3205], [5528, 3272], [5544, 3330]];

function street(k, at) {
  const way = [at(240), at(262), at(282, -6), at(291, -20), at(282, -34)].map((p) => [p.x, p.z]);
  road({ name: 'the end of the track', path: way, half: 8 });
  road({ name: 'Main Street', path: STREET, half: 7, rolls: humps([[34, 0.5], [48, 0.5], [62, 0.5], [306, 0.55], [320, 0.55], [470, 0.6, 16], [486, 0.6, 16], [622, 0.5], [636, 0.5]]) });
}
