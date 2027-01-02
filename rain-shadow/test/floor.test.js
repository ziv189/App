// What is hard and lies in the forest: boulders, stumps, logs, and the groomer that Wen left in the park. The skiing knows
// them without drawing anything.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { EACH, LOG } from '../src/sim/land/floor.js';
import { gx, gz } from '../src/sim/land/map.js';
import { groomed } from '../src/sim/land/mountain.js';
import { makePad } from '../src/sim/hands.js';
import { Skier } from '../src/sim/skier.js';
import { height, lying, standsAt, treeAt } from '../src/sim/world.js';

const all = [];
for (let i = -18; i < 4; i++) for (let j = -40; j < 6; j++) {
  const list = lying(i, j);
  for (let o = 0; o < list.length; o += EACH) all.push(Array.from(list.subarray(o, o + EACH)));
}

/** Straight on without help, and what came of it. */
function into(x, z, fx, fz, speed, seconds = 1.6) {
  const s = new Skier();
  s.help = 'session';
  let why = '';
  s.on = (type) => { if (type === 'fall') why ||= s.why; };
  s.stand(x, z, fx, fz);
  s.roll(fx * speed, 0, fz * speed);
  const pad = makePad();
  for (let i = 0; i < seconds * 240; i++) s.step(pad);
  return why;
}

describe('What lies in the forest', () => {
  test('stands on the snow, never on a run, and is the same every time', () => {
    assert.ok(all.length > 800, `${all.length} things`);
    for (const [x, y, z, , , what, , , high, , hx, hz] of all) {
      assert.ok(Math.abs(height(x, z) - y) < 0.01);
      assert.ok(high > 0.2 && high < 0.65, `${high} m high`);
      for (const k of what === LOG ? [-1, 0, 1] : [0]) {
        assert.ok(groomed(x + hx * k, z + hz * k) <= -2);
        assert.ok(!standsAt(x + hx * k, z + hz * k));
      }
    }
    assert.equal(lying(-5, 3), lying(-5, 3));
  });

  test('can be hit, and says what it was', () => {
    const seen = {};
    let tried = 0;
    for (const [x, , z, , , , , , high] of all) {
      if (high < 0.25 || tried === 60) continue;
      const a = x * 7 + z;
      const [fx, fz] = [Math.cos(a), Math.sin(a)];
      let free = true;
      for (let k = 1.6; k < 6.5; k += 0.4) free &&= !treeAt(x - fx * k, z - fz * k, 0.4);
      if (!free) continue;
      tried++;
      const why = into(x - fx * 6, z - fz * 6, fx, fz, 6).split(',')[0];
      seen[why] = (seen[why] || 0) + 1;
    }
    assert.ok((seen.Boulder || 0) + (seen.Stump || 0) + (seen['Fallen log'] || 0) > tried * 0.6, JSON.stringify(seen));
  });

  test('the groomer is as solid as it looks', () => {
    assert.match(into(gx(1722), gz(3088), 0, 1, 7), /^Groomer, at \d+ km\/h\.$/);
    assert.match(into(gx(1736), gz(3098), -1, 0, 7), /^Groomer/);
    assert.equal(treeAt(gx(1722), gz(3093), 0.24), null);
  });
});
