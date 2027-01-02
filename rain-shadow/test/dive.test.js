// The dive into the eye, when flow begins: only at a calm moment, never for long, and nobody loses a run by it.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LONG, lub, makeWhen, pulse, SHORT } from '../src/view/flow/when.js';
import { stepOf } from '../src/audio/points.js';

const DT = 1 / 60;
const snow = { mode: 0, lipIn: Infinity, shaky: 0, pivot: 0, speed: 15, airTime: 0, landIn: 0, hand: 0, v: { y: -1 } };
const free = () => true;

/** Runs until it says something, or for so many seconds. Answers what and when. */
function until(when, s, seconds = 20, clear = free) {
  for (let t = 0; t < seconds; t += DT) {
    const said = when.next(DT, s, clear);
    if (said) return [said, t];
  }
  return ['', seconds];
}

describe('The moment for the dive', () => {
  test('a quarter of a second after a landing with nothing ahead', () => {
    const when = makeWhen();
    assert.deepEqual(until(when, snow, 3), ['', 3], 'nobody has asked for it');
    when.next(DT, { ...snow, mode: 1, airTime: 0.5, landIn: 0.1 }, free);
    when.wish();
    const [said, t] = until(when, snow);
    assert.equal(said, 'dive');
    assert.ok(t > 0.2 && t < 0.3, `after ${t} s`);
  });

  test('not in front of a lip, a tree, on a rail or while you wobble, and then flow begins without it', () => {
    for (const [what, s, clear] of [['a lip', { ...snow, lipIn: 0.9 }, free], ['a tree', snow, () => false], ['a rail', { ...snow, mode: 3 }, free], ['wobbling', { ...snow, shaky: 0.8 }, free], ['lying there', { ...snow, mode: 2 }, free]]) {
      const when = makeWhen();
      when.wish();
      const [said, t] = until(when, s, 20, clear);
      assert.equal(said, 'late', what);
      assert.ok(t > 5 && t < 8, `${what}: ${t} s`);
    }
  });

  test('at the top of a long jump, with time left to land it', () => {
    const at = (vy, landIn, airTime = 1) => ({ ...snow, mode: 1, airTime, landIn, v: { y: vy } });
    const says = (s) => { const when = makeWhen(); when.wish(); return when.next(DT, s, free); };
    assert.equal(says(at(0.5, 1.2)), 'dive');
    assert.equal(says(at(6, 1.8)), '', 'still going up');
    assert.equal(says(at(-9, 0.5)), '', 'nearly down');
    assert.equal(says(at(0, 0.4, 0.4)), '', 'a short one');
  });
});

describe('The time in there', () => {
  /** One dive from beginning to end: seconds of yours, and seconds of the mountain. */
  function dive(when, skipAt = Infinity) {
    when.wish();
    for (let i = 0; i < 60 && when.t < 0; i++) when.next(DT, snow, free);
    let mine = 0;
    let mountain = 0;
    while (when.t >= 0 && mine < 9) {
      const rate = when.rate(snow, 0);
      assert.ok(rate > 0 && rate <= 1, 'it never stops altogether, or the cloth would forget where it was');
      mine += DT;
      mountain += DT * rate;
      if (mine > skipAt && when.skip()) skipAt = Infinity;
      when.next(DT, snow, free);
    }
    return { mine, mountain };
  }

  test('long the first time, short after that, and hardly a moment on the mountain', () => {
    const when = makeWhen();
    const one = dive(when);
    assert.ok(Math.abs(one.mine - LONG.free) < 0.05 && LONG.end <= 2.4);
    assert.ok(one.mountain < 0.5, `${one.mountain.toFixed(2)} s of the mountain`);
    const two = dive(when);
    assert.ok(Math.abs(two.mine - SHORT.free) < 0.05 && SHORT.end <= 1.15);
    assert.ok(two.mountain < 0.5);
    when.fresh();
    assert.ok(dive(when).mine > 2.5, 'and a new run begins with the long one');
  });

  test('a key gets you out at once', () => {
    const { mine } = dive(makeWhen(), 0.5);
    assert.ok(mine < 0.5 + LONG.free - LONG.out + 0.1, `${mine.toFixed(2)} s`);
    assert.ok(dive(makeWhen(), 0.3).mine > 0.5 + LONG.free - LONG.out - 0.05, 'but not the one you were pressing anyway');
    const when = makeWhen();
    assert.equal(when.skip(), false, 'and is an ordinary key when there is no dive');
  });

  test('only the top of a long jump is slow, and only in flow', () => {
    const when = makeWhen();
    const top = { ...snow, mode: 1, airTime: 1.2, landIn: 1.2, v: { y: 0 } };
    assert.equal(when.rate(top, 0), 1);
    assert.ok(when.rate(top, 1) < 0.6 && when.rate(top, 1) >= 0.5);
    assert.ok(when.rate({ ...top, v: { y: -9 } }, 1) > 0.99);
    assert.ok(when.rate({ ...top, airTime: 0.4, landIn: 0.5 }, 1) > 0.99, 'not on a small one');
    assert.equal(when.rate(snow, 1), 1);
  });
});

test('the heart beats when it always did', () => {
  for (const [shots, first] of [[LONG, 1.55], [SHORT, 0.3]]) {
    const beat = (t) => pulse(t - lub(shots));
    assert.ok(Math.abs(lub(shots) - first) < 1e-9);
    assert.equal(beat(first - 0.01), 0);
    assert.ok(beat(first + 0.06) > 0.999);
    assert.ok(beat(first + 0.26) < 0.2 && Math.abs(beat(first + 0.33) - 0.62) < 1e-9, 'and once more, softer');
  }
});

test('the floor of the music waits for the dive', () => {
  const combo = { on: true, times: 6 };
  assert.equal(stepOf({ combo, flow: { on: true, waits: true } }), 4);
  assert.equal(stepOf({ combo, flow: { on: true, waits: false } }), 5);
});
