// 2. The Front (p.35): the resort. Two chairs, groomed runs, kids in numbered bibs.

import { buildBoard, shapeBoard } from './front-board.js';
import { buildTumble, shapeTumble } from './front-tumble.js';
import { buildPair } from './front-pair.js';
import { buildSpin, shapeSpin } from './front-spin.js';
import { buildShirt } from './front-shirt.js';
import { buildWringer } from './front-wringer.js';
import { buildBetween } from './front-between.js';
import { buildLost } from './front-lost.js';
import { shapeFold, shapeRuns } from './front-runs.js';

export const name = 'front';
export const made = {};

export function shape(k) {
  made.runs = shapeRuns(k);
  shapeSpin(k, made);
  made.fold = shapeFold(k);
  shapeTumble(k, made);
  shapeBoard(k, made);
}

export function build(k) {
  buildBoard(k, made);
  buildSpin(k, made);
  buildPair(k, made.pair);
  buildTumble(k, made);
  buildLost(k);
  buildShirt(k, made);
  buildWringer(k);
  buildBetween(k, made);
}
