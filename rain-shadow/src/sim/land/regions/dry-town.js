// What is left of the town: nine buildings, the track, a few lamps, and things to play with along Main Street. And where
// you arrive at each place of this region, with a board beside it.

import { curve } from '../frames.js';
import { DRY_HOLLIS } from '../map.js';
import { SCREEN, BANK } from './dry-cinema.js';
import { drift, lamp, narrows, road, slab, spot } from './dry-ground.js';
import { HOPPER } from './dry-hopper.js';
import { HAUL, PILE } from './dry-pile.js';
import { PANS, STEP } from './dry-west.js';
import { LINE } from './dry-yard.js';

const HIGH = [5, 3.2, 4, 6, 0, 4.6, 3.5, 4.5, 6]; // the fifth one is Double Time, the sixth the warehouse
const GABLE = [18, 0, 22, 0, 0, 0, 20, 0, 16];

function town(k) {
  DRY_HOLLIS.forEach(([x, z, long, wide, turn], i) => {
    if (HIGH[i]) k.block({ name: 'a house in Dry Hollis', x, z, faces: 90 + turn, long, wide, high: HIGH[i], gable: GABLE[i], made: 'tin' });
  });
  // The gully from Pile Nine ends at the warehouse. So does the wind, and everything it carries.
  const [x, z, , deep] = DRY_HOLLIS[5];
  drift(k, { x, z: z - deep / 2, faces: 180, high: HIGH[5], half: 13 });
  drift(k, { x, z: z + deep / 2, faces: 180, high: HIGH[5], half: 13, down: true });
  road({ name: 'behind the warehouse', path: [[5385, 3034], [5386, 3070], [5384, 3110], [5396, 3148], [5430, 3168]], half: narrows(13, 7, 10, 60) });
  // The platform beside the track of the Nine Minute (lifts-train.js).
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
    k.box({ x, z: z + 0.5, faces: 180, long: 0.9, wide: 0.05, high: 0.5, on: 4.4, tone: 'pink' }); // the wind comes from the north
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
  const haul = curve(HAUL, 5);

  arrive(k, 58, 'skim', 'Skim', STEP, 9, 190, 10, [
    'Off the last step of Overtime, over the water at 50, and off the far side of the dam.',
    'Keep a little left on the water: the old siding begins on the far shore and goes down the dam.',
    'Keep right, and the wooden dock throws you over the edge.',
    'Lay one long turn on it. Below 45 km/h it stops being a road.',
  ], 5);
  arrive(k, 59, 'pile', 'Pile Nine', { x: PILE.x, z: PILE.z - 1, faces: 8 }, 3, 150, 9, [
    'Straight down the north face, over the cut. Two airs before the bottom.',
    'Further right there are two cuts, one behind the other.',
    'South-east, down the gully between the two roads, and over the roof of the warehouse.',
    'South-west is the factory. The wind has piled salt against both sides of it.',
    'Or take a road: west to the Gantry, south to the Hopper, and the haul road goes round.',
  ], 6);
  arrive(k, 60, 'gantry', 'The Gantry', line(-28, 0), 7, 75, 7, [
    'Ride straight on and you are on it: 38 m of steel, the longest rail there is.',
    'Off its end onto the salt, up the loading ramp and onto the first wagon.',
    'Let go of a crouch anywhere on it and you are off.',
    'Beside it the same slope is made of salt.',
  ], 16);
  arrive(k, 62, 'stock', 'Rolling Stock', line(39, 0), 15, 250, -12, [
    'Roof to roof, eleven times. Your speed is enough if you leave it alone.',
    'The track on the right is still in use. Take the other ramp, and ride along on top.',
    'Every third roof has an edge to slide, left and right in turn.',
    'Down on the left there is a quiet way past. The turntable brings you back into town.',
  ], 10);
  arrive(k, 61, 'hopper', 'The Hopper', { ...k.from(HOPPER.x, HOPPER.z, HOPPER.faces, -58, -HOPPER.in), faces: HOPPER.faces }, 8, 95, 8, [
    'Lean right and the steel takes you round. Two laps, if you come in fast.',
    'Do nothing, and you go up the wall and out over the low side.',
    'Out of speed? The belt in the middle still runs. Stand on it.',
    'From the low side it is all downhill to the pictures.',
  ], 18);
  const film = k.from(SCREEN.x, SCREEN.z, SCREEN.faces, BANK - 1);
  arrive(k, 63, 'drivein', 'The Drive-in', { ...film, faces: SCREEN.faces + 180 }, 4, 112, 14, [
    'Down the aisle and up the screen. Somebody has touched the top.',
    'Left: three low rows where the cars stood, each one a small jump.',
    'Right: over the projection booth.',
    'Back and forth between the bank and the screen, like a pipe with a film in it.',
    'The way out is at the right end of the screen.',
  ], 6);
  arrive(k, 64, 'flat', 'The Flat', { x: 5805, z: 2174, faces: 180 }, 4, 760, 11, [
    'Stand up and you are the sail: two rolls, the seam, the doorstep, the saucer, 650 m without a push.',
    'Crouch and the wind lets go of you.',
    'Lay one turn from pole to pole. There is a lot of nothing in between.',
    'At the far end it bends to the right, and the wind takes you on to the pictures.',
  ], 5);

  k.extra({ key: 'paygrades', name: 'Pay Grades', x: 4430, z: 3010, text: 'Twelve rows of salt pans. Everybody starts at the top and works down.' });
  arrive(k, 0, 'paygrades', 'Pay Grades', { x: 4337, z: PANS.z, faces: 90 }, 8, 190, -26, [
    'Straight down the middle row: twelve steps, half a second each.',
    'Pop at every rim, and half of the way down you touch nothing.',
    'Cross from row to row, they never step down together.',
    'Boards between the rows, if you would rather slide.',
  ], 18);
  k.extra({ key: 'boiler', name: 'The Boiler', x: 4538, z: 3010, text: 'It made steam until 1971. Cut open, it makes a half pipe 30 m long.' });
  arrive(k, 0, 'boiler', 'The Boiler', { x: 4499, z: 3010, faces: 90 }, 9, 62, 9, [
    'Straight through the middle, and over the pile behind it.',
    'Up one wall and out over its edge, if you go in fast.',
    'Along its back on either side, with a drop at the end.',
    'Out of it the road runs into town by itself.',
  ], 14);
  k.extra({ key: 'doubletime', name: 'Double Time', x: 5231, z: 2990, text: 'A factory roof with four teeth. Nobody has clocked out of it slowly.' });
  arrive(k, 0, 'doubletime', 'Double Time', { x: 5318, z: 2977.7, faces: 262 }, 7, 165, 8, [
    'Over the bridge and down the saw: four roofs, four airs.',
    'Use all of it, the roof is 48 m wide.',
    'Off either side there is a drift to come down on.',
    'The bank behind the factory turns you round to Main Street.',
  ], 9);
  k.extra({ key: 'haul', name: 'The Long Haul', x: 5393, z: 2888, text: 'Half way round Pile Nine and 300 m further. Loaders did it in first gear.' });
  arrive(k, 0, 'haul', 'The Long Haul', spot(haul, 88), 7, 420, 9, [
    'Stay on the road. It falls five degrees and never stops.',
    'Leave it anywhere on the left: a face as high as you still are, and a road at its foot.',
    'Leave it on the right and drop into the gully.',
    'The washboards in the last part want to be jumped two at a time.',
  ], 16);
}
