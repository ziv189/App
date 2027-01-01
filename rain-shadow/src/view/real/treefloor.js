// The edge of a forest is never a row of trunks on a clean floor. Young spruces look out of the snow, there are stumps and
// boulders under their caps, a log somebody never fetched, dead twigs, and around every trunk the hollow the wind leaves.
//
// Where they stand follows from the trees (woods.js) and a few rules: close to a trunk, never on a run, and small or deep in
// the snow, because the skiing knows nothing of them. A square of the forest is set out the first time somebody gets near
// it. All lists are as long as they will ever be from the start.

import { groomed } from '../../sim/land/mountain.js';
import { makeSample, sample, standsAt } from '../../sim/world.js';
import { diceAt } from '../woods.js';

/** The same order as in art/rocks.py. */
const YOUNG = 0;
const YOUNGER = 1;
const STUMP = 2;
const LOG = 3;
const ROCK = 4;
const SLAB = 5;
const TWIGS = 6;
export const WELL = 7;
const KINDS = 8;
/** And one more that is drawn: the drifts of snow behind everything that comes before the twigs. */
export const DRIFT = 8;
export const THINGS = 9;
/** Up to how many meters each of them is seen. */
export const SEEN = [64, 46, 50, 60, 60, 60, 30, 38, 44];

const PER = 8; // numbers for each: place, size, turn, what, and how the ground falls
const MOST = 4; // for every tree at most, counting its hollow
export const PLACES = 420; // in one picture

const _g = makeSample();

export function makeFloor(woods) {
  const list = new Float32Array(woods.count * MOST * PER);
  const many = new Uint16Array(woods.squares); // things in each square. They lie where its trees lie in the other list, times MOST
  const done = new Uint8Array(woods.squares);

  const floor = {
    slots: new Float32Array(PLACES * PER),
    from: new Uint16Array(THINGS),
    many: new Uint16Array(THINGS),
    used: 0,
    update,
    /** Set out what is near this place, before anybody looks at it. */
    prepare: (x, z, reach) => woods.squaresNear(x, z, reach, setOut),
  };
  const counts = new Uint16Array(KINDS);
  const picked = new Uint32Array(PLACES);

  function setOut(q) {
    if (done[q]) return;
    done[q] = 1;
    const t = woods.trees;
    const first = woods.first[q];
    const end = woods.first[q + 1];
    const start = first * MOST * PER;
    let n = 0;

    /** One thing beside tree `k`, if it may be there. `keep` is how far it stays from other trunks. */
    const put = (k, what, size, far, turn, lie, keep) => {
      const x = t[k * 4] + Math.cos(turn) * far;
      const z = t[k * 4 + 2] + Math.sin(turn) * far;
      if (what !== WELL) {
        if (groomed(x, z) > -2) return;
        for (let i = first; i < end; i++) if (i !== k && Math.abs(t[i * 4] - x) < keep && Math.abs(t[i * 4 + 2] - z) < keep) return;
        if (standsAt(x, z)) return;
      }
      sample(x, z, _g);
      if (_g.surface.kind === 'water' || _g.ny < 0.7) return;
      const o = start + n++ * PER;
      list[o] = x;
      list[o + 1] = _g.y;
      list[o + 2] = z;
      list[o + 3] = size;
      list[o + 4] = lie;
      list[o + 5] = what;
      list[o + 6] = -_g.nx / _g.ny;
      list[o + 7] = -_g.nz / _g.ny;
    };

    for (let k = first; k < end; k++) {
      const x = t[k * 4];
      const z = t[k * 4 + 2];
      const tall = t[k * 4 + 3];
      const dice = (i) => diceAt(x, z, 20 + i);
      // At the edge of a wood there is light, so that is where the young ones grow.
      let close = 0;
      for (let i = first; i < end; i++) if (Math.abs(t[i * 4] - x) < 7 && Math.abs(t[i * 4 + 2] - z) < 7) close++;
      const edge = close < 6;
      put(k, WELL, 0.72 + tall * 0.03, 0, 0, dice(0) * 6.283, 0);
      if (dice(1) < (edge ? 0.7 : 0.3)) put(k, dice(2) < 0.45 ? YOUNG : YOUNGER, 0.7 + 0.6 * dice(3), 1.1 + 1.9 * dice(4), dice(5) * 6.283, dice(6) * 6.283, 0.7);
      if (edge && dice(7) < 0.55) put(k, YOUNGER, 0.6 + 0.8 * dice(8), 1.3 + 2.4 * dice(9), dice(10) * 6.283, dice(11) * 6.283, 0.7);
      const d = dice(12);
      if (d < 0.05) put(k, STUMP, 0.75 + 0.45 * dice(13), 1.3 + 0.9 * dice(14), dice(15) * 6.283, dice(16) * 6.283, 1);
      else if (d < 0.16) put(k, d < 0.11 ? ROCK : SLAB, 0.6 + 0.55 * dice(13), 1.1 + 0.5 * dice(14), dice(15) * 6.283, dice(16) * 6.283, 1);
      else if (d < 0.19) put(k, LOG, 0.85 + 0.3 * dice(13), 1.2 + 0.5 * dice(14), dice(15) * 6.283, dice(15) * 6.283 + 1.57 + 0.5 * dice(16), 0.6);
      else if (d < 0.5) put(k, TWIGS, 0.7 + 0.6 * dice(13), 0.7 + 2.2 * dice(14), dice(15) * 6.283, dice(16) * 6.283, 0.3);
    }
    many[q] = n;
  }

  let found = 0;
  let eyeX = 0;
  let eyeY = 0;
  let eyeZ = 0;
  let sides = null;

  function pick(q) {
    if (!done[q]) setOut(q);
    const start = woods.first[q] * MOST * PER;
    for (let i = 0; i < many[q]; i++) {
      const o = start + i * PER;
      const what = list[o + 5];
      const far = Math.hypot(list[o] - eyeX, list[o + 1] - eyeY, list[o + 2] - eyeZ);
      if (far > SEEN[what] || found === PLACES) continue;
      const r = list[o + 3] * (what === LOG ? 2.6 : what === WELL ? 1.9 : 1.3);
      let seen = true;
      for (let s = 0; s < 4 && seen; s++) {
        const { normal, constant } = sides[s];
        seen = normal.x * list[o] + normal.y * list[o + 1] + normal.z * list[o + 2] + constant > -r;
      }
      if (!seen) continue;
      picked[found++] = o;
      counts[what]++;
    }
  }

  function update(eye, planes) {
    counts.fill(0);
    found = 0;
    eyeX = eye.x;
    eyeY = eye.y;
    eyeZ = eye.z;
    sides = planes;
    woods.squaresNear(eye.x, eye.z, 64, pick);
    let slot = 0;
    for (let k = 0; k < KINDS; k++) {
      floor.from[k] = slot;
      floor.many[k] = 0;
      slot += counts[k];
    }
    floor.from[DRIFT] = 0;
    floor.many[DRIFT] = floor.from[TWIGS];
    floor.used = found;
    for (let i = 0; i < found; i++) {
      const o = picked[i];
      const what = list[o + 5];
      const to = (floor.from[what] + floor.many[what]++) * PER;
      for (let c = 0; c < PER; c++) floor.slots[to + c] = list[o + c];
    }
  }

  return floor;
}
