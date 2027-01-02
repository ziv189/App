// Presses and butters: both sticks the same way is a press, and a bumper let go in it is a butter.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from './yard.js';

const FLAT = { at: [1525, 3800], speed: 13, seconds: 3.5 };
const over = (a, b, what) => assert.ok(a > b, `${what}: ${a}, and it should be over ${b}`);
const under = (a, b, what) => assert.ok(a < b, `${what}: ${a}, and it should be under ${b}`);

test('both sticks back is a tail press, both forward a nose press, and neither brakes', () => {
  const end = (hands, help = 'cruise') => {
    let most = 0;
    const r = ride({ ...FLAT, help, hands, watch: (s) => { if (Math.abs(s.pressing) > Math.abs(most)) most = s.pressing; } });
    return { most, speed: r.s.speed, heard: r.told.map((e) => e.type) };
  };
  const glides = end(() => {});
  for (const help of ['cruise', 'session', 'feet']) for (const y of [1, -1]) {
    const r = end((pad, s, t) => { if (t > 0.3 && t < 2.3) pad.ly = pad.ry = y; }, help);
    assert.equal(r.most, y, `${help}: how far up on that end`);
    over(r.speed, glides.speed - 0.8, `${help}: speed at the end`);
  }
  for (const pad of [{ ly: -1 }, { ly: 1 }, { ry: -1 }, { ly: -1, ry: -1, lt: 1, rt: 1 }, { ly: 1, ry: -1 }]) {
    assert.equal(end((p, s, t) => { if (t > 0.3) Object.assign(p, pad); }).most, 0, `no press from ${JSON.stringify(pad)}`);
  }
});

test('you can steer in it, and after four and a half seconds the legs have had enough', () => {
  let long = 0;
  let round = 0;
  const r = ride({ ...FLAT, seconds: 7, help: 'cruise', hands: (pad, s, t) => { if (t > 0.3) { pad.ly = pad.lx = -0.707; pad.ry = -1; } }, watch: (s) => { long = Math.max(long, s.pressed); round = Math.max(round, Math.atan2(s.v.z, -s.v.x)); } });
  over(round, 1, 'radians turned to the left, going west');
  over(long, 4.4, 'seconds');
  under(long, 4.6, 'seconds');
  under(r.s.speed, 8.4, 'and from then on the sticks still held slow you down, m/s');
});

test('sticks still held from the air are no press', () => {
  let most = 0;
  let flew = false;
  ride({
    ...FLAT, hands: (pad, s, t) => { flew ||= s.mode === 1; if (t > 0.3 && t < 0.7) pad.lt = pad.rt = 0.9; if (flew) pad.ly = pad.ry = -1; },
    watch: (s, t) => { if (s.mode === 0 && t > 1) most = Math.max(most, s.pressed); },
  });
  assert.ok(flew);
  assert.equal(most, 0);
});

test('a short wind-up in a press is half a turn on the snow, a full one a whole turn off it', () => {
  for (const y of [1, -1]) {
    const half = ride({ ...FLAT, help: 'cruise', hands: (pad, s, t) => { if (t > 0.3 && t < 3) pad.ly = pad.ry = y; if (t > 0.8 && t < 1.15) pad.lb = 1; } });
    assert.deepEqual(half.told.map((e) => e.type), ['pivot']);
    assert.equal(half.s.switched, true);
    for (const help of ['cruise', 'session', 'feet']) {
      const whole = ride({ ...FLAT, help, hands: (pad, s, t) => { if (t > 0.3 && t < 2) pad.ly = pad.ry = y; if (t > 0.6 && t < 1.35) pad.rb = 1; } });
      const [down] = whole.heard('land').filter((e) => e.b);
      assert.equal(down?.c, `${y > 0 ? 'Nose' : 'Tail'} butter right 360`);
      over(down.air, 0.55, 'seconds in the air');
      assert.equal(whole.heard('fall').length, 0);
      assert.equal(whole.s.switched, false);
    }
  }
});
