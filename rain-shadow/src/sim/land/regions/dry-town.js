// What is left of the town: nine buildings, the track, a few lamps, and things to play with along Main Street. And where
// you arrive at each place of this region, with a board beside it.

import { curve } from '../frames.js';
import { DRY_HOLLIS } from '../map.js';
import { SCREEN, BANK } from './dry-cinema.js';
import { lamp, slab, spot } from './dry-ground.js';
import { HOPPER } from './dry-hopper.js';
import { HAUL, PILE, SOUTH } from './dry-pile.js';
import { PANS, RUNIN } from './dry-west.js';
import { LINE } from './dry-yard.js';

const HIGH = [5, 3.2, 4, 6, 0, 8, 3.5, 4.5, 6]; // the fifth one is Double Time
const GABLE = [18, 0, 22, 0, 0, 14, 20, 0, 16];

function town(k) {
  DRY_HOLLIS.forEach(([x, z, long, wide, turn], i) => {
    if (HIGH[i]) k.block({ name: 'a house in Dry Hollis', x, z, faces: 90 + turn, long, wide, high: HIGH[i], gable: GABLE[i], made: 'tin' });
  });
  // The track, from the mouth of the tunnel to the platform.
  const rail = (off) => Array.from({ length: 16 }, (_, i) => [4400 + i * 39, 2760 + i * 5.33 + off, 0.06]);
  for (const off of [-0.72, 0.72]) k.wire({ points: rail(off), thick: 0.07 });
  k.block({ name: 'the platform', x: 4918, z: 2826, faces: 98, long: 46, wide: 4, high: 0.9, made: 'concrete' });

  // The loading dock: up a ramp, along its edge, and off.
  slab(k, { name: 'the ramp to the dock', x: 5008, z: 2951, faces: 90, half: 1.9, wall: 0.3, made: 'concrete', draw: (pen) => pen.arc(10, 8).lineToHeight(0.88).arc(0, 6).line(1) });
  k.block({ name: 'the loading dock', x: 5028, z: 2951, faces: 90, long: 24, wide: 3.8, high: 0.95, made: 'concrete' });
  k.rail({ name: 'the edge of the dock', kind: 'edge', points: [[5016.2, 2949.15, 0.04], [5039.8, 2949.15, 0.04]] });
  // A truck scale, and two pieces of conveyor that somebody has put to better use.
  slab(k, { name: 'the truck scale', x: 5394, z: 3155, faces: 92, half: 2.6, wall: 0.3, made: 'steel', draw: (pen) => pen.arc(7, 9).lineToHeight(0.5).arc(0, 9).line(8).arc(-7, 9).lineToHeight(0.04) });
  k.rail({ name: 'the short belt', kind: 'box', points: [[5224, 3068.5, 0.12], [5230, 3071, 0.55], [5236, 3073.5, 0.55], [5241, 3075.6, 0.25]] });
  k.rail({ name: 'a sleeper', kind: 'log', points: [[4954, 2936, 0.12], [4957, 2935.8, 0.3], [4966, 2935.3, 0.35]] });
  k.rail({ name: 'the long belt', kind: 'box', points: [[4690, 3005.5, 0.12], [4696, 3005.3, 0.5], [4708, 3004.9, 0.5], [4714, 3004.7, 1], [4720, 3004.5, 0.35]] });
  for (const [x, z] of [[4846, 2906], [5100, 2955], [5160, 3030], [5318, 3118], [5470, 3170], [4344, 3036], [4530, 2376], [5500, 3340], [5636, 3352]]) lamp(k, x, z);
  // Poles along the Flat, so that you can see how big it is.
  for (let z = 2260; z <= 2860; z += 100) for (const x of [5748, 5852]) {
    k.post({ name: 'a kite pole', x, z, high: 5, trunk: 0.05, tone: 'wood' });
    k.box({ x: x + 0.5, z, faces: 90, long: 0.9, wide: 0.05, high: 0.5, on: 4.4, tone: 'pink' });
  }
}

/** `way` is how you come, `side` how many meters to the right of it the board stands. It looks at you. */
function arrive(k, number, key, name, { x, z, faces }, speed, end, side, lines, ahead = 9) {
  k.start(key, { x, z, faces, speed, end, lines });
  const p = k.from(x, z, faces, ahead, side);
  k.sign({ x: p.x, z: p.z, faces: faces + 180, text: name, number });
}

export function build(k) {
  town(k);
  const line = (s, t, turn = 0) => ({ ...k.from(LINE.x, LINE.z, LINE.faces, s, t), faces: LINE.faces + turn });
  const south = curve(SOUTH, 5);
  const haul = curve(HAUL, 5);

  arrive(k, 58, 'skim', 'Skim', spot(curve(RUNIN, 5), 8), 9, 280, 9, [
    'Let the sand run-in go and keep left: 28 m of pink water, and the dam.',
    'Down the whole length of it, 90 m. Arrive with more than you need.',
    'Come from Overtime instead and hit it at 70.',
    'The wooden dock throws you over the dam. The old siding can be slid.',
  ]);
  arrive(k, 59, 'pile', 'Pile Nine', { x: PILE.x, z: PILE.z - 1, faces: 8 }, 3, 90, 9, [
    'Straight down the north face, over the cut. Two airs before the bottom.',
    'Further right there are two cuts, one behind the other.',
    'The gully between the two roads goes on for 150 m.',
    'Or take a road: west to the Gantry, south to the Hopper, and the haul road goes round.',
  ], 6);
  arrive(k, 60, 'gantry', 'The Gantry', line(-28, 0), 7, 75, 7, [
    'Ride on, turn sideways, 38 m of steel.',
    'Off the end and onto the first wagon without touching salt.',
    'Beside it the same slope is made of salt.',
  ], 16);
  arrive(k, 62, 'stock', 'Rolling Stock', line(22, 3.4, -4), 12, 250, -11, [
    'Roof to roof, eleven times. Your speed is enough if you leave it alone.',
    'Every third roof has an edge to slide, left and right in turn.',
    'Pop hard and skip a wagon.',
    'Down between the rails and the salt there is a quiet way past. The turntable brings you back.',
  ], 24);
  arrive(k, 61, 'hopper', 'The Hopper', { ...k.from(HOPPER.x, HOPPER.z, HOPPER.faces, -50), faces: HOPPER.faces }, 9, 66, 8, [
    'Over the back, across the floor, out of the spout.',
    'Lean to one side in the funnel and it takes you round.',
    'Come in fast and leave over the rim.',
  ], 18);
  const film = k.from(SCREEN.x, SCREEN.z, SCREEN.faces, BANK - 1);
  arrive(k, 63, 'drivein', 'The Drive-in', { ...film, faces: SCREEN.faces + 180 }, 4, 112, 14, [
    'Down the aisle and up the screen. Somebody has touched the top.',
    'Left: four rows where the cars stood, each one a small jump.',
    'Right: over the projection booth.',
    'Along the screen and off the end, where the wind has piled salt.',
  ], 6);
  arrive(k, 64, 'flat', 'The Flat', { x: 5805, z: 2174, faces: 180 }, 4, 560, 11, [
    'Two rolls, the seam, the doorstep, the saucer. There is a lot of nothing in between.',
    'Lay one turn from pole to pole.',
    'Ride the rim of the saucer all the way round.',
    'Be here with a kite, one day.',
  ], 5);

  k.extra({ key: 'paygrades', name: 'Pay Grades', x: 4430, z: 3010, text: 'Twelve rows of salt pans. Everybody starts at the top and works down.' });
  arrive(k, 0, 'paygrades', 'Pay Grades', { x: 4337, z: PANS.z, faces: 90 }, 8, 190, -26, [
    'Straight down the middle row: twelve steps, half a second each.',
    'With more speed, two at a time.',
    'Cross from row to row, they never step down together.',
    'Boards between the rows, if you would rather slide.',
  ], 18);
  k.extra({ key: 'boiler', name: 'The Boiler', x: 4538, z: 3010, text: 'It made steam until 1971. Cut open, it makes a half pipe 30 m long.' });
  arrive(k, 0, 'boiler', 'The Boiler', { x: 4499, z: 3010, faces: 90 }, 9, 62, 9, [
    'Three hits, if you go in fast.',
    'Straight through the middle with your hands on both sides.',
    'Along its back on either side, with a drop at the end.',
  ], 14);
  k.extra({ key: 'doubletime', name: 'Double Time', x: 5231, z: 2990, text: 'A factory roof with four teeth. Nobody has clocked out of it slowly.' });
  arrive(k, 0, 'doubletime', 'Double Time', spot(south, 158), 10, 165, 8, [
    'Over the bridge and down the saw: four roofs, four airs.',
    'Pop the second and pass over the third.',
    'Use all of it, the roof is 48 m wide.',
    'The bank behind the factory turns you round to Main Street.',
  ], 14);
  k.extra({ key: 'haul', name: 'The Long Haul', x: 5393, z: 2888, text: 'Half way round Pile Nine and 300 m further. Loaders did it in first gear.' });
  arrive(k, 0, 'haul', 'The Long Haul', spot(haul, 3), 4, 420, 9, [
    'Stay on the road. It falls five degrees and never stops.',
    'Leave it anywhere on the left: a face as high as you still are.',
    'Leave it on the right and drop into the gully.',
    'The washboards in the last part want to be jumped two at a time.',
  ], 20);
}
