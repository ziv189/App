// Things that move by themselves: you can stand on them, and they push you out of their way.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Skier } from '../src/sim/skier.js';
import { makePad } from '../src/sim/hands.js';
import { mover } from '../src/sim/land/movers.js';
import { gx, gz } from '../src/sim/land/map.js';
import * as W from '../src/sim/world.js';

// On the level yard at the foot of Button.
const cart = mover({ name: 'the test cart', path: [[1060, 3240], [1110, 3240]], long: 10, wide: 3, high: 2, takes: 10, wait: 4 });

function rider(X, Z, faces = [-1, 0]) {
  const s = new Skier();
  s.help = 'session';
  s.stand(gx(X), gz(Z), faces[0], faces[1]);
  return s;
}

describe('Things that move', () => {
  test('they go there and back again, start and stop gently, and always at the same time', () => {
    const first = [];
    for (let t = 0; t < 28; t += 0.25) first.push(cart.move(t).x);
    assert.ok(Math.abs(first[0] - gx(1060)) < 0.1);
    assert.ok(Math.abs(cart.move(12).x - gx(1110)) < 0.2);
    assert.ok(Math.abs(cart.move(27.9).x - gx(1060)) < 0.3);
    for (let i = 1; i < first.length; i++) assert.ok(Math.abs(first[i] - first[i - 1]) < 2.2, 'no jumps');
    assert.deepEqual(first, Array.from({ length: 112 }, (_, i) => cart.move(i * 0.25).x));
  });

  test('on its roof the roof holds you, whoever stands in its way is pushed out of it and knows why', () => {
    const pad = makePad();
    const on = rider(1060, 3240);
    W.clock.t = 0;
    on.stand(gx(1060), gz(3240), -1, 0);
    assert.ok(on.base.y - W.ground(gx(1060), gz(3240)) > 1.9, 'on top of it');
    for (let i = 0; i < 60; i++) on.step(pad);
    assert.equal(on.mode, 0);
    assert.ok(on.base.y - W.ground(on.base.x, on.base.z) > 1.8, 'still up there');

    const inTheWay = rider(1085, 3240, [0, 1]);
    let fell = '';
    inTheWay.on = (type) => { if (type === 'fall') fell = inTheWay.why; };
    for (let i = 0; i < 240 * 9 && !fell; i++) {
      inTheWay.step(pad);
      assert.ok(Number.isFinite(inTheWay.p.x));
      if (inTheWay.mode !== 2) assert.ok(!cart.covers(inTheWay.p.x, inTheWay.p.z) || inTheWay.p.y > cart.y + cart.high, 'never inside it');
    }
    assert.match(fell, /^Hit by the test cart, at \d+ km\/h\.$/);
  });
});
