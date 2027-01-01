// What skis do to the snow, as far as it can be checked without a graphics chip: how deep they go, what touches the snow,
// and that old lines are found again.

import test from 'node:test';
import assert from 'node:assert/strict';
import { SURFACES } from '../src/sim/numbers.js';
import { makeShot } from '../src/sim/shot.js';
import * as W from '../src/sim/world.js';
import { makeAgain } from '../src/view/real/snowagain.js';
import { depthOf, makeSink, snowOf } from '../src/view/real/snowdepth.js';
import { makeTouch } from '../src/view/real/snowtouch.js';

const riding = (surface, more = {}) => Object.assign(makeShot(), { mode: 0, surface: SURFACES[surface].id, loadL: 0.5, loadR: 0.5, press: 9.8, speed: 8, ...more });

test('a flat ski leaves a centimeter on the run and a hand in powder, and an edge goes deeper', () => {
  const flat = (name) => depthOf(riding(name), 1);
  assert.ok(flat('groomed') > 0.003 && flat('groomed') < 0.015, `groomed ${flat('groomed')}`);
  assert.ok(flat('ice') < flat('groomed'));
  assert.ok(flat('powder') > 0.12 && flat('powder') < 0.25, `powder ${flat('powder')}`);
  for (const name of ['groomed', 'salted', 'hardpack', 'ice', 'slab', 'powder']) {
    const edge = depthOf(riding(name, { edgeR: 0.9 }), 1);
    assert.ok(edge > flat(name) && edge < 0.4, `${name}: ${edge}`);
  }
});

test('sand, steel and air leave the snow alone', () => {
  assert.equal(snowOf(SURFACES.loose.id), null);
  assert.equal(depthOf(riding('loose'), 1), 0);
  assert.equal(depthOf(riding('powder', { mode: 1 }), 1), 0);
});

test('the skier sinks in powder within a few pictures, and not on the run', () => {
  const sink = makeSink();
  const s = riding('groomed');
  assert.equal(sink(s, 1 / 60), 0);
  s.surface = SURFACES.powder.id;
  let deep = 0;
  for (let i = 0; i < 30; i++) {
    const now = sink(s, 1 / 60);
    assert.ok(now >= deep && now - deep < 0.05, 'it goes down without a jump');
    deep = now;
  }
  assert.ok(Math.abs(deep - depthOf(s, 1)) < 0.02);
});

test('what touches the snow is handed on as sound numbers, and never more than fits', () => {
  const calls = [];
  const dig = { strength() {}, touch: (...list) => calls.push(list) };
  const touch = makeTouch(dig);
  const [x, z] = [-240, -35];
  const y = W.height(x, z);
  const point = (dx, up, dz) => ({ x: x + dx, y: y + up, z: z + dz });
  const pose = {
    feet: [-1, 1].map((side) => ({ at: point(0, 0.02, side * 0.15), ski: { a: { x: -1, y: 0, z: 0 } }, roll: 0.3 })),
    arms: [-1, 1].map((side) => ({ fist: point(0, 0.05, side * 0.5), elbow: point(0.2, 0.06, side * 0.4) })),
    cloth: { poles: [-1, 1].map((side) => ({ tip: point(0.3, 0, side * 0.6) })) },
    at: { hips: point(0, 0.2, 0), back: point(-0.3, 0.2, 0), neck: point(-0.6, 0.18, 0), head: point(-0.8, 0.15, 0) },
  };
  for (const mode of [0, 2, 1, 3]) {
    calls.length = 0;
    const s = riding('powder', { mode });
    s.v.x = -8;
    for (let i = 0; i < 3; i++) touch.press(s, 0, pose);
    assert.ok(calls.length <= 3 * 12, `${calls.length} in mode ${mode}`);
    assert.equal(calls.length > 0, mode === 0 || mode === 2);
    for (const list of calls) assert.ok(list.every(Number.isFinite), `mode ${mode}: ${list}`);
  }
});

test('old lines are found again where new ground comes in, each of them once', () => {
  const pressed = [];
  const again = makeAgain(64, (n) => pressed.push(n) > 0);
  for (let n = 0; n < 40; n++) again.add(n, n * 0.25, 1);
  const dig = { begin() {}, end() {} };
  again.look([0, 4.9, 0, 2], 40);
  for (let i = 0; i < 10; i++) again.work(dig);
  assert.deepEqual([...pressed].sort((a, b) => a - b), Array.from({ length: 20 }, (_, n) => n));
  pressed.length = 0;
  again.look([100, 120, 0, 20], 40);
  again.work(dig);
  assert.equal(pressed.length, 0);
});
