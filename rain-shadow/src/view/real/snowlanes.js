// The lanes of jumps that have a picture of their own old tracks (art/snow_south.py). They lie as strips below the picture of
// Pour's run, in the same texture. All of them run west, along x: `z` is the middle of the lane, `x0` its upper end and `x1`
// its lower one. `col` and `row` say where the strip begins in the picture.
//
// art/snow_south.mjs reads this file as well, so there is only one list.

export const STRIP = { long: 0.55, wide: 0.075, rows: 256, picture: [2048, 512] }; // meters along and across for each point

export const LANES = [
  { name: 'lastcall', z: 500, x0: 0, x1: -400, col: 0, row: 0 },
  { name: 'flambe', z: 424, x0: 40, x1: -540, col: 739, row: 0 },
  { name: 'divider', z: 337, x0: -690, x1: -821, col: 1806, row: 0 },
  { name: 'mains', z: 360, x0: -355, x1: -775, col: 0, row: 256 },
  { name: 'starters', z: 316, x0: -640, x1: -950, col: 780, row: 256 },
  { name: 'spill', z: 150, x0: -85, x1: -385, col: 1356, row: 256 },
  { name: 'bag', z: 212, x0: -435, x1: -505, col: 1912, row: 256 },
];
