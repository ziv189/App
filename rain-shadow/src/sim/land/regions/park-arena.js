// The Bake-Off: a stadium at the foot of Deep Sink. Out of the pipe there is one last kicker, The Cherry, and its landing
// falls right into the finish, between two stands full of people. Who wins is worked out in event.js.
//
// Nobody can steer much at 90 km/h. So from the lip to the yard of the lift nothing hard stands closer to the middle than FREE
// meters, but for the two posts of the arch.

import { kicker } from './park-jumps.js';
import { ARCH, FAR, TOP } from './park-contests.js';
import { gate, SINK } from './park-pipe.js';

/** All of it lies straight on from the pipe. */
export const ARENA = { z: SINK.z, faces: 270 };
/**
 * The Cherry stands right of the middle. Whoever comes straight down the floor of the pipe is at 80 km/h, and that is too
 * much for it: for them the way down beside it is a long round roll that throws nobody.
 */
export const CHERRY = { x: 1251, z: SINK.z - 14 };
/** Meters from the middle. */
const FENCE = ARCH.half;
const FREE = 32;
const DOWN = 36; // degrees, the landing of The Cherry

export function shape(k) {
  // A level floor for the finish and the stands, cut into the hill.
  k.level({ name: 'the floor of the Bake-Off', x: 1148, z: ARENA.z, faces: 270, long: 62, wide: 94, blend: 22, tilt: 2, lift: -7, groomed: true });
  k.line({
    name: 'under The Cherry', x: 1314, z: ARENA.z, faces: 270, half: 25, blend: 18, fit: false,
    draw: (p) => p.line(65, -5).arc(-33, 66).line(25).arc(-5, 50).line(31),
  });
}

export function build(k) {
  k.narrow({ x0: 1100, x1: 1335, z0: ARENA.z - 45, z1: ARENA.z + 45 }); // the stands, the tower and the arch
  kicker(k, { name: 'The Cherry', x: CHERRY.x, z: CHERRY.z, faces: ARENA.faces, gap: 22, lip: 25, r: 18, half: 4.5, deck: 5, land: 7, flat: 9, round: 24, down: DOWN, fade: 34, side: 3 });
  // Whoever holds his course straight through the finish and over the road finds a gap in the trees.
  k.clear({ path: [[1096, 3303], [1000, 3302], [900, 3290], [806, 3277], [740, 3270]], half: 7 });
  stands(k);
  lights(k);
  tower(k);
  arch(k);
  board(k);
  fence(k);
  gate(k, FAR);
  k.extra({ key: 'bakeoff', name: 'The Bake-Off', x: 1180, z: ARENA.z, text: 'A stadium at the foot of Deep Sink. Three runs, seven others, and judges with flour on their sleeves.' });
  k.start('bakeoff', {
    x: TOP.x + 8, z: TOP.z, faces: 270, speed: 3, end: 460,
    lines: [
      'The pipe: through the gate, six hits, The Cherry, and out under the arch.',
      'Different things on every wall. Judges have seen your 540 already.',
      'Your best of three runs counts.',
    ],
  });
  k.extra({ key: 'bigrun', name: 'The Big Run', x: FAR.x - 12, z: FAR.z, text: 'The Spill, Second Helping, the Splashback, Deep Sink and The Cherry, all in one, in front of the judges.' });
  k.start('bigrun', {
    x: FAR.x + 9, z: FAR.z, faces: 270, speed: 4, end: 1000,
    lines: [
      'Through the gate, and then five big things without a break.',
      'Safe on the jumps and wild in the pipe.',
      'Wild everywhere.',
    ],
  });
}

/** Meters from the middle to the front of a stand. North of it people come down beside the pipe, so that one stands closer. */
const front = (side) => (side < 0 ? FREE - 3 : FREE);

/** One part of a stand: a solid block whose top falls toward the finish like its rows of seats. */
function stand(k, x, side) {
  const deep = 9;
  k.block({ name: 'a stand', x, z: ARENA.z + side * (front(side) + deep / 2), faces: side > 0 ? 0 : 180, long: deep, wide: 25, high: 3.4, tilt: 27, made: 'wood' }).unseen = true; // it is a model (view/things/zones.js)
}

function stands(k) {
  for (const x of [1182, 1156]) for (const side of [-1, 1]) stand(k, x, side);
}

/** Four masts at the ends of the stands. */
function lights(k) {
  for (const [x, side] of [[1198, -1], [1140, -1], [1198, 1], [1140, 1]]) {
    const z = ARENA.z + side * (front(side) + 6);
    k.post({ name: 'light tower', x, z, high: 26, trunk: 0.45, tone: 'steel' });
    k.box({ x, z, faces: side > 0 ? 340 : 200, long: 0.8, wide: 7, high: 4, on: 23, lean: -20, tone: 'dark' });
  }
}

/** The judges sit beside the landing, where they see the pipe and the kicker. */
function tower(k) {
  k.block({ name: 'the judges’ tower', x: 1222, z: ARENA.z - front(-1) - 2.5, faces: 270, long: 5, wide: 5, high: 8, made: 'wood' }).unseen = true;
}

/** It stands over both ways down, a little to the right like The Cherry. Ten meters are free beside that one. */
function arch(k) {
  const half = 20;
  const z = ARENA.z - 4;
  for (const t of [-half, half]) k.post({ name: 'the arch', ...k.from(ARCH.x, z, 270, 0, t), high: 7, trunk: 0.5, tone: 'dark' });
  k.box({ x: ARCH.x, z, faces: 270, long: 1, wide: 2 * half + 1.6, high: 1.6, on: 6.2, tone: 'sign' });
  k.dye({ points: [[ARCH.x, z - half], [ARCH.x, z + half]], wide: 0.5 });
}

/** It looks up the hill, so that you can read your points while you are still in the air. */
function board(k) {
  const at = { x: 1133, z: ARENA.z + 33 };
  for (const t of [-6, 6]) k.post({ name: 'the big board', ...k.from(at.x, at.z, 75, 0, t), high: 13, trunk: 0.3, tone: 'steel' });
  k.box({ name: 'the big board', ...at, faces: 75, long: 0.8, wide: 15, high: 8, on: 5, tone: 'dark' });
}

/** Boards to look at. Whoever comes through them has made a mistake, but nobody has to break a leg on a fence. */
function fence(k) {
  for (const side of [-1, 1]) {
    const points = [];
    const z = ARENA.z + side * FENCE;
    for (let x = 1230; x >= 1150; x -= 8) {
      k.box({ name: 'a board of the Bake-Off', x, z, faces: 270, long: 0.1, wide: 0.1, high: 1.2, tone: 'wood' });
      points.push([x, z, 1.05]);
    }
    k.wire({ points, thick: 0.05, tone: 'wood' });
    k.wire({ points: points.map(([x]) => [x, z, 0.55]), thick: 0.05, tone: 'wood' });
  }
}
