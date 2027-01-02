// Cruise looks ahead for you (care.js). It may take a little speed off before a jump that you would fly past, and never so
// much that you come up short: whoever holds Space on the way to a lip wants to fly.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { mapX, mapZ } from '../src/sim/land/map.js';
import * as W from '../src/sim/world.js';

const LINES = { pinch: 3, shake: 1, pour: 1, spill: 2, second: 1, bag: 1, starters: 4, mains: 3, flambe: 3 };
const GOOD = ['stomped', 'clean'];

/** The jumps of a line, the first one first. */
function jumpsOf(place) {
  const at = W.PLACES[place];
  return W.pieces.filter((p) => p.kind === 'jump' && p.lip && Math.abs(p.lip.z - at.z) < 1 && p.lip.x < at.x)
    .sort((a, b) => b.lip.x - a.lip.x).slice(0, LINES[place]);
}

/** Down a line on Cruise with Space held from `far` meters before every lip. Without `looks` nobody brakes for you. */
function down(place, far, looks, limit = 'real') {
  const jumps = jumpsOf(place);
  const flights = jumps.map(() => ({ air: 0, grade: '', fell: '', lip: 0 }));
  const last = jumps.at(-1);
  let now = null;
  let before = 0;
  const r = ride({
    place, help: 'cruise', limit, seconds: 45, way: [[mapX(last.lip.x) - 400, mapZ(last.lip.z)]],
    hands(pad, s) {
      if (!looks) s.care = s.careful = 0;
      if (s.mode === 0) {
        const next = jumps.find((j) => j.lip.x < s.base.x + 0.5);
        const left = next ? s.base.x - next.lip.x : Infinity; // meters
        if (left < far && left > 0.2 && s.lipIn > 0.01) pad.lt = pad.rt = 0.85;
      } else if (s.mode === 1 && before !== 1) {
        now = flights[jumps.findIndex((j) => Math.abs(j.lip.x - s.p.x) < 2.5)] ?? null;
        if (now) now.lip = s.flight.lipSpeed;
      }
      if (before === 1 && s.mode !== 1 && now) {
        if (s.mode === 2) now.fell = s.why;
        else Object.assign(now, { air: s.last.air, grade: s.last.grade });
        now = null;
      }
      before = s.mode;
    },
    stop: (s) => s.mode === 0 && s.base.x < last.lip.x - last.gap * 2.6 - 20 && s.time - s.landedAt > 0.5,
  });
  return { flights, falls: r.events.filter((e) => e.what === 'falls').map((e) => e.more) };
}

for (const place in LINES) {
  test(`Space held on the run-in never costs you the jump: ${place}`, () => {
    for (const far of [50, 40, 30, 20, 10]) {
      const { flights, falls } = down(place, far, true);
      const free = down(place, far, false).flights;
      assert.deepEqual(falls, [], `Space from ${far} m`);
      flights.forEach((f, i) => {
        const what = `jump ${i + 1}, Space from ${far} m: ${f.air.toFixed(2)} s ${f.grade} at ${(f.lip * 3.6).toFixed(0)} km/h, without the brake ${free[i].air.toFixed(2)} s ${free[i].grade}`;
        assert.ok(GOOD.includes(f.grade), what);
        // Where going on as you are ends badly, the brake may take a little more.
        if (GOOD.includes(free[i].grade)) assert.ok(f.air > free[i].air * 0.9, what);
        else assert.ok(f.air > free[i].air * 0.8, what);
      });
    }
  });
}

test('crouched all the way down the big lines, every jump still goes as far as it should', () => {
  for (const [place, least] of [['mains', [1.8, 2.2, 2.7]], ['flambe', [2.4, 2.9, 3.1]], ['spill', [2.6, 2]]]) {
    const { flights, falls } = down(place, 999, true);
    assert.deepEqual(falls, [], place);
    flights.forEach((f, i) => assert.ok(f.air > least[i], `${place} ${i + 1}: ${f.air.toFixed(2)} s`));
  }
});

test('stronger legs get more air out of the same jumps, and Cruise lets them', () => {
  for (const place of ['spill', 'mains', 'flambe']) {
    const real = down(place, 20, true).flights;
    const pushed = down(place, 20, true, 'pushed');
    assert.deepEqual(pushed.falls, [], place);
    pushed.flights.forEach((f, i) => assert.ok(f.air > real[i].air, `${place} ${i + 1}: ${f.air.toFixed(2)} s against ${real[i].air.toFixed(2)}`));
  }
});
