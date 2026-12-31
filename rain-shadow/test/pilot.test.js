// The run of the speed test (p.23): "a fast groomer, trees, a big jump and a hard stop", every time the
// same. If one of these turns red after tuning the snow, the pilot in src/perf/pilot.js needs a look:
// numbers from before and after can only be compared when both runs have everything in them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Skier, GROUND, AIR, DOWN } from '../src/sim/skier.js';
import { makePad } from '../src/sim/hands.js';
import { LIMITS, STEP, SURFACES } from '../src/sim/numbers.js';
import * as W from '../src/sim/world.js';
import { makePilot, RUN } from '../src/perf/pilot.js';

const STEPS = Math.round(RUN / STEP);

/** Skis the whole run. `watch` sees the skier after every step, `frames` says how many steps come at once. */
function ski({ watch, frames = () => 4 } = {}) {
  const s = new Skier();
  const told = [];
  s.on = (type, a, b, c) => told.push({ type, a, b, c, at: s.time, why: s.why });
  s.goTo('shack', true);
  const pilot = makePilot(s);
  const pad = makePad();
  for (let done = 0, i = 0; done < STEPS; i++) {
    const now = Math.min(STEPS - done, frames(i));
    for (let k = 0; k < now; k++) {
      pilot.step(pad);
      s.step(pad);
      if (watch) watch(s, pad);
    }
    done += now;
  }
  return { s, pilot, told, falls: told.filter((e) => e.type === 'fall').map((e) => `${e.at.toFixed(1)} s: ${e.why}`) };
}

test('it is exactly 60 seconds long', () => {
  assert.equal(RUN, 60);
  const { s, pilot } = ski();
  assert.equal(pilot.ticks, 14400);
  assert.equal(s.tick, 14400);
});

test('everything is in it, and nobody falls', (t) => {
  const trunks = W.TREES.filter((tree) => tree.x < 0 && tree.x > W.POUR.lipX);
  const near = new Set();
  let closest = Infinity;
  let turns = 0;
  let side = 0;
  let fastest = 0;
  const stop = { from: 0, at: 0, took: Infinity }; // skis across from this speed, standing this much later
  const { pilot, told, falls } = ski({
    watch(s) {
      if (s.mode === GROUND && s.p.x > W.POUR.lipX && !s.sand) {
        if (Math.abs(s.lean) > 0.35 && Math.sign(s.lean) !== side) {
          side = Math.sign(s.lean);
          turns++;
        }
        fastest = Math.max(fastest, s.speed);
        for (const tree of trunks) {
          const gap = Math.hypot(s.p.x - tree.x, s.p.z - tree.z) - tree.trunk;
          if (gap < 4) near.add(tree);
          closest = Math.min(closest, gap);
        }
      }
      if (s.mode !== GROUND || s.hard < 0.5) return;
      if (s.speed > stop.from) Object.assign(stop, { from: s.speed, at: s.time, took: Infinity });
      else if (s.speed < 0.6) stop.took = Math.min(stop.took, s.time - stop.at);
    },
  });
  const pops = told.filter((e) => e.type === 'pop');
  const lands = told.filter((e) => e.type === 'land' && e.b);
  t.diagnostic(`${turns} turns, ${Math.round(fastest * 3.6)} km/h, ${near.size} trees within 4 m, the closest ${closest.toFixed(2)} m away`);
  t.diagnostic(`a hard stop from ${Math.round(stop.from * 3.6)} km/h to nothing in ${stop.took.toFixed(1)} s`);
  t.diagnostic(`landed: ${lands.map((e) => `${e.c} (${e.b})`).join(', ')}`);

  assert.deepEqual(falls, []);
  assert.ok(turns >= 6, `only ${turns} linked turns`);
  assert.ok(fastest * 3.6 > 50, `a fast groomer, but only ${Math.round(fastest * 3.6)} km/h`);
  assert.ok(near.size >= 8, `only ${near.size} trees passed close by`);
  assert.ok(closest > 0.24 + 0.4, `${closest.toFixed(2)} m from a trunk is too close`);
  assert.ok(pops.length >= 3 && pops.every((e) => Math.abs(e.b) <= 0.05), `pops: ${pops.map((e) => e.b).join(', ')}`);
  assert.match(lands[0].c, /360|540/, 'the first jump is a spin');
  assert.ok(told.some((e) => e.type === 'grab'), 'a hand on a ski');
  assert.ok(stop.from > 10 && stop.took < 4.5, `the hard stop: from ${stop.from.toFixed(1)} m/s to nothing in ${stop.took.toFixed(1)} s`);
  assert.ok(told.some((e) => e.type === 'marker' && e.a === 1), 'a marker that keeps your speed');
  assert.ok(told.filter((e) => e.type === 'back').length >= 2, 'back to the marker, and off to the dune');
  assert.ok(told.some((e) => e.type === 'place' && e.a === 'shift'), 'Short Shift');
  assert.ok(lands.some((e) => /back flip/i.test(e.c)), 'a back flip');
  const { seen, moments, names } = pilot;
  assert.ok(seen.trees && seen.stops && seen.jumps >= 3 && seen.flips && seen.falls === 0, JSON.stringify(seen));
  assert.equal(names.length, seen.jumps);
  assert.ok(moments.trees && moments.trees < moments.landing && moments.landing < moments.sand && moments.sand < STEPS, JSON.stringify(moments));
});

test('it comes out the same twice, to the last bit', () => {
  const write = () => {
    const all = new Float64Array(STEPS * 8);
    let i = 0;
    const { pilot, s } = ski({
      watch(k) {
        all.set([k.p.x, k.p.y, k.p.z, k.v.x, k.v.y, k.v.z, k.q.x, k.q.w], i);
        i += 8;
      },
    });
    return { all, print: pilot.print, end: JSON.stringify(s) };
  };
  const one = write();
  const two = write();
  assert.deepEqual(new Uint8Array(two.all.buffer), new Uint8Array(one.all.buffer));
  assert.equal(two.print, one.print);
  assert.equal(two.end, one.end);
  assert.match(one.print, /^[0-9a-f]{8}$/);
});

test('it is the same at any frame rate', () => {
  const pattern = (hz, wobble = 0) => {
    // The way play.js cuts time into steps.
    let left = 0;
    let n = 0;
    return () => {
      n++;
      left += Math.min(0.1, (1 + wobble * Math.sin(n * 1.7)) / hz);
      const steps = Math.floor(left / STEP);
      left -= steps * STEP;
      return steps;
    };
  };
  const { print } = ski().pilot;
  for (const [name, frames] of [
    ['30 Hz', pattern(30)], ['60 Hz', pattern(60)], ['60 Hz, uneven', pattern(60, 0.6)], ['75 Hz', pattern(75)], ['120 Hz', pattern(120)],
    ['144 Hz', pattern(144)], ['500 Hz', pattern(500)], ['hiccups', (i) => (i % 50 === 0 ? 24 : 2)], ['one step at a time', () => 1],
  ]) assert.equal(ski({ frames }).pilot.print, print, name);
});

test('it survives a little tuning', (t) => {
  const change = (things, key, by) => {
    const was = things.map((thing) => thing[key]);
    for (const thing of things) thing[key] *= by;
    return () => things.forEach((thing, i) => { thing[key] = was[i]; });
  };
  const all = Object.values(SURFACES);
  const snow = all.filter((x) => x.kind === 'snow');
  const sand = all.filter((x) => x.kind === 'sand');
  const limits = Object.values(LIMITS);
  for (const [name, things, key, by] of [
    ['less friction on snow', snow, 'friction', 0.8], ['more friction on snow', snow, 'friction', 1.25],
    ['less grip', snow, 'grip', 0.85], ['more grip', snow, 'grip', 1.15],
    ['less friction on sand', sand, 'friction', 0.95], ['more friction on sand', sand, 'friction', 1.05],
    ['weaker pops', limits, 'pop', 0.8], ['stronger pops', limits, 'pop', 1.3],
    ['slower spins', limits, 'spin', 0.9], ['faster spins', limits, 'spin', 1.15], ['harder landings', all, 'absorbs', 0.85],
  ]) {
    const undo = change(things, key, by);
    try {
      const { falls, pilot } = ski();
      t.diagnostic(`${name}: ${pilot.names.join(', ')}`);
      assert.deepEqual(falls, [], name);
      assert.ok(pilot.seen.trees && pilot.seen.stops && pilot.seen.jumps >= 3 && pilot.seen.flips, `${name}: ${JSON.stringify(pilot.seen)}`);
    } finally {
      undo();
    }
  }
});

test('it goes on after a fall', () => {
  const s = new Skier();
  s.goTo('shack', true);
  const pilot = makePilot(s);
  const pad = makePad();
  let pushed = false;
  for (let i = 0; i < STEPS; i++) {
    pilot.step(pad);
    if (!pushed && s.mode === AIR && s.airTime > 0.8) {
      s.fall('bail');
      pushed = true;
    }
    s.step(pad);
  }
  assert.equal(pilot.seen.falls, 1);
  assert.notEqual(s.mode, DOWN);
  assert.ok(pilot.seen.jumps >= 2 && pilot.seen.stops === 1, JSON.stringify(pilot.seen));
});
