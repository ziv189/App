// "Rings of ground follow the skier, fine in the middle and coarse at the edge" (p.19, p.20).
//
// Ten square nets, one inside the other, all with the same number of points. In the first one they are 25 cm apart, in
// the next 50 cm, and in the last 128 m, which reaches far past the edge of the map. A net only ever moves by two of its
// points, so every point stays exactly where it is in the world until it is not needed any more.
//
// The points are kept in squares that wrap around: what falls out on one side is written over with what comes in on the
// other. So skiing on means working out a row or a column now and then, and never the whole thing.
//
// This file only holds the numbers. look.js puts them on the screen. There, a point near the outer edge of its net moves
// over to the height, slope and color of the next coarser net, so there is no step between them and nothing pops.

import * as W from '../sim/world.js';
import { beyond } from './beyond.js';
import { SOFT_RINGS } from './soft.js';
import { even, groundTone } from './tones.js';

export const RINGS = 10;
export const FINEST = 0.25; // meters between the points of the first net
export const SIDE = 128; // points kept along each side of a net
export const CELLS = 124; // squares drawn along each side. The points just outside are there for the slopes
/**
 * From and to: these squares of a net are always covered by the next finer one, and one more around them. Two nets that only
 * touched would let the sky through in tiny dots along their edge, because the finer one has a point in the middle of every
 * side of the other.
 */
export const HOLE = [33, 91];
export const FADE = [43, 56.5]; // squares from the middle: from here to there a net turns into the next coarser one

const COUNT = SIDE * SIDE;
const WRAP = SIDE - 1;
const BLOCKS = 16; // along a side. Points lie in blocks of 8 by 8, so a new row is as few pieces to send as a new column
const PER = 4; // numbers for each point: height, slope, tone, and one to spare
const NOWHERE = 1e8;

/** Where point (i, j) of a net is kept. Look.js does the same on the graphics chip. */
export const slot = (ring, i, j) => ring * COUNT + (((i & WRAP) >> 3) << 10) + (((j & WRAP) >> 3) << 6) + ((i & 7) << 3) + (j & 7);
export const stepOf = (ring) => FINEST * 2 ** ring;

/** `covers` say where built things hide the ground (cover.js): all of them, and only those that do so from close by. */
export function makeRings(covers) {
  const whole = new Uint32Array(RINGS * COUNT * PER);
  const real = new Float32Array(whole.buffer); // the same memory, read as heights
  const plain = new Float32Array(RINGS * COUNT); // heights before anything was pushed out of sight
  const stains = new Uint32Array(RINGS * COUNT); // the tone in the middle of every square of a net
  const at = new Int32Array(RINGS * 2).fill(NOWHERE); // the first point drawn of each net, in steps of its own
  const fresh = new Uint8Array(RINGS * BLOCKS * BLOCKS); // blocks the graphics chip doesn't have yet

  const rings = { whole, real, at, made: 0, go, changed, sent, forget };

  /** Heights of the points from (i0, j0) to (i1, j1), not including the last ones. */
  function raise(ring, i0, i1, j0, j1) {
    const step = stepOf(ring);
    const far = ring > 6; // only these reach past the edge of the map
    const close = ring < SOFT_RINGS; // and only these are fine enough to show a dune or a mogul
    const cover = covers[close ? 1 : 0];
    for (let i = i0; i < i1; i++) {
      const x = i * step;
      for (let j = j0; j < j1; j++) {
        const z = j * step;
        const k = slot(ring, i, j);
        // Where the crest of Short Shift has given way the graphics chip knows better (slump.js).
        const y = far ? beyond(x, z) : W.bare(x, z, close ? -1 : 0) + W.sunk(x, z);
        plain[k] = y;
        // Deep under a built thing the ground goes down a little. Near its edge it stays, or there would be a ditch.
        real[k * PER] = cover.inside(x, z, step * 1.5 + 0.4) ? y - 0.1 - step * 0.1 : y;
      }
    }
    rings.made += (i1 - i0) * (j1 - j0);
  }

  /** What the ground is made of in the middle between point (i, j) and (i + 1, j + 1). */
  function stain(ring, i0, i1, j0, j1) {
    const step = stepOf(ring);
    for (let i = i0; i < i1; i++) {
      for (let j = j0; j < j1; j++) {
        const k = slot(ring, i, j);
        const a = plain[k];
        const b = plain[slot(ring, i + 1, j)];
        const c = plain[slot(ring, i, j + 1)];
        const d = plain[slot(ring, i + 1, j + 1)];
        stains[k] = groundTone((i + 0.5) * step, (j + 0.5) * step, (b + d - a - c) / (2 * step), (c + d - a - b) / (2 * step), step, ring < SOFT_RINGS);
      }
    }
  }

  /**
   * Slopes and tones of these points. All their neighbors have to have a height already, and the squares around them a
   * tone. A point shows what those four come to together, so the edge of a run is a soft line and never a saw.
   */
  function dress(ring, i0, i1, j0, j1) {
    const step = stepOf(ring);
    for (let i = i0; i < i1; i++) {
      for (let j = j0; j < j1; j++) {
        const k = slot(ring, i, j);
        const dx = (plain[slot(ring, i + 1, j)] - plain[slot(ring, i - 1, j)]) / (2 * step);
        const dz = (plain[slot(ring, i, j + 1)] - plain[slot(ring, i, j - 1)]) / (2 * step);
        const l = 32767 / Math.sqrt(1 + dx * dx + dz * dz);
        whole[k * PER + 1] = (Math.round(-dx * l) & 0xffff) | (Math.round(-dz * l) << 16);
        whole[k * PER + 2] = even(stains[k], stains[slot(ring, i - 1, j)], stains[slot(ring, i, j - 1)], stains[slot(ring, i - 1, j - 1)]);
        fresh[k >> 6] = 1;
      }
    }
  }

  /**
   * Move one net so that it is drawn from point (i, j) on. Only what it didn't hold before is worked out: a strip of
   * columns, and a strip of rows beside them.
   */
  function move(ring, i, j) {
    const i0 = at[ring * 2];
    const j0 = at[ring * 2 + 1];
    if (i === i0 && j === j0) return false;
    at[ring * 2] = i;
    at[ring * 2 + 1] = j;
    strips(raise, ring, i - 1, j - 1, i0 - 1, j0 - 1, CELLS + 3);
    strips(stain, ring, i - 1, j - 1, i0 - 1, j0 - 1, CELLS + 2);
    strips(dress, ring, i, j, i0, j0, CELLS + 1);
    return true;
  }

  /** Do `work` for everything in the square from (i, j) that is not in the same square from (i0, j0). */
  function strips(work, ring, i, j, i0, j0, size) {
    const di = i - i0;
    const dj = j - j0;
    if (Math.abs(di) >= size || Math.abs(dj) >= size) {
      work(ring, i, i + size, j, j + size);
      return;
    }
    if (di > 0) work(ring, i0 + size, i + size, j, j + size);
    else if (di < 0) work(ring, i, i0, j, j + size);
    const from = Math.max(i, i0);
    const to = Math.min(i, i0) + size;
    if (dj > 0) work(ring, from, to, j0 + size, j + size);
    else if (dj < 0) work(ring, from, to, j, j0);
  }

  /** Bring all nets from number `first` on to this place. True if any of them had to move. */
  function go(x, z, first = 0) {
    let moved = false;
    for (let ring = RINGS - 1; ring >= first; ring--) {
      const step = stepOf(ring);
      // Each net moves at its own moment, a little before or after the others, so that they don't all work at once.
      const late = ((ring * 0.618) % 1) * 0.3 - 0.15;
      const i = 2 * Math.round((x / step - CELLS / 2) / 2 + late);
      const j = 2 * Math.round((z / step - CELLS / 2) / 2 + late);
      moved = move(ring, i, j) || moved;
    }
    return moved;
  }

  /** Calls `tell(start, count)` for every stretch of `whole` that has changed, and returns how many there were. */
  function changed(tell) {
    let n = 0;
    for (let b = 0; b < fresh.length; b++) {
      if (!fresh[b]) continue;
      let to = b + 1;
      while (to < fresh.length && fresh[to]) to++;
      tell(b * 64 * PER, (to - b) * 64 * PER, n++);
      b = to;
    }
    return n;
  }

  function sent() {
    fresh.fill(0);
  }

  /** Start from nothing, after something was built. */
  function forget() {
    at.fill(NOWHERE);
  }

  return rings;
}
