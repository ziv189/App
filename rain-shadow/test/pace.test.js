// "Let it fix itself" (p.22): the picture gets smaller when frames run late, and only then.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DOWN, makePace } from '../src/perf/pace.js';
import { over, round, under } from './coach.js';

/**
 * Skis for a while on a made-up machine. A picture costs `fixed` + the rest times its size in pixels, in ms.
 * `left` is what is left of that when something is taken away. The browser keeps one picture in the pipe, so a chip that is a little too slow gives a mix of frames.
 */
function machine({ cost, fixed = 2.5, hz = 60, seconds = 60, busy = () => 1, left = [1, 1, 1, 1] }) {
  let scale = 1;
  let level = 0;
  const tried = [];
  const calmed = [];
  const pace = makePace((s) => tried.push((scale = s)), (l) => calmed.push((level = l)));
  const beat = 1000 / hz;
  const late = [];
  let t = 0;
  let free = 0;
  while (t < seconds * 1000) {
    free = Math.max(free, t) + (fixed + (cost - fixed) * scale * scale) * busy(t / 1000) * left[level];
    const next = Math.max(t + beat, Math.ceil((free - beat - 1e-6) / beat) * beat);
    pace(next - t);
    late.push([t, next - t]);
    t = next;
  }
  const end = late.filter(([at]) => at > (seconds - 8) * 1000).map(([, ms]) => ms);
  return { scale, level, tried, calmed, fps: 1000 / (end.reduce((a, b) => a + b, 0) / end.length) };
}

describe('Pace', () => {
  test('p.22 a machine that keeps up is left alone', () => {
    assert.deepEqual(machine({ cost: 12 }).tried, []);
    assert.deepEqual(machine({ cost: 12, hz: 120 }).tried, []);
  });

  test('p.22 and p.73 one that is too slow, by a little or a lot, gets to 60 a second', (t) => {
    for (const cost of [18, 19, 21, 24, 26, 30, 36, 45]) {
      const { scale, fps } = machine({ cost });
      t.diagnostic(`${cost} ms at full size: ends at ${round(scale)} with ${round(fps, 0)} frames a second`);
      over(fps, 56.5, `frames a second with ${cost} ms a picture`);
      over(scale, 0.5, 'size');
    }
  });

  test('held at 30 by the browser: smaller does not help, so the picture goes back to full size', () => {
    const { scale, tried } = machine({ cost: 6, hz: 30 });
    assert.equal(scale, 1);
    under(tried.length, 5, 'sizes tried');
  });

  test('one hiccup every few seconds changes nothing', () => {
    let next = 0;
    const { tried } = machine({ cost: 6, seconds: 120, busy: (s) => (s > next && (next = s + 7) ? 25 : 1) });
    assert.deepEqual(tried, []);
  });

  test('something else on the computer keeps getting in the way: smaller does not help, so the picture stays big', () => {
    for (const every of [10, 15]) {
      let n = 0;
      const { scale } = machine({ cost: 6, seconds: 300, busy: (s) => (s % every > every - 2 && ++n % 6 === 0 ? 5 : 1) });
      assert.equal(scale, 1, `two rough seconds in every ${every}`);
    }
  });

  test('ten bad seconds are not for ever', () => {
    const { scale, fps } = machine({ cost: 12, seconds: 200, busy: (s) => (s > 5 && s < 15 ? 2.5 : 1) });
    assert.equal(scale, 1);
    over(fps, 59, 'frames a second');
  });

  test('taking things away comes before a picture so small that you see it', () => {
    const sizes = DOWN.map(([size]) => size);
    const levels = DOWN.map(([, level]) => level);
    for (let i = 1; i < DOWN.length; i++) {
      assert.ok(sizes[i] <= sizes[i - 1] && levels[i] >= levels[i - 1], `step ${i} goes down`);
      assert.ok(sizes[i] < sizes[i - 1] !== levels[i] > levels[i - 1], `step ${i} changes one thing`);
    }
    assert.deepEqual([sizes[0], levels[0], sizes.at(-1), levels.at(-1)], [1, 0, 0.5, 3]);
    assert.ok(sizes[levels.indexOf(2)] > 0.7, 'the second step comes while the picture is still good');
  });

  test('a machine that is slow with everything ends up with fewer things and a larger picture', () => {
    const left = [1, 0.92, 0.82, 0.72];
    const plain = machine({ cost: 30 });
    const calm = machine({ cost: 30, left });
    over(calm.fps, 56.5, 'frames a second');
    over(calm.scale, plain.scale, 'size');
  });

  test('a machine that size does nothing for gets fewer things at full size', () => {
    const { scale, level, fps } = machine({ cost: 24, fixed: 23.8, left: [1, 0.98, 0.8, 0.62] });
    assert.deepEqual([scale, level], [1, 3]);
    over(fps, 56.5, 'frames a second');
  });

  test('if neither helps, everything comes back', () => {
    const { scale, level, calmed } = machine({ cost: 6, hz: 30 });
    assert.deepEqual([scale, level], [1, 0]);
    assert.deepEqual(calmed, [1, 3, 0]);
  });

  test('and when there is time again, all of it comes back', () => {
    const { scale, level, fps } = machine({ cost: 12, seconds: 400, left: [1, 0.95, 0.9, 0.8], busy: (s) => (s > 5 && s < 25 ? 3 : 1) });
    assert.deepEqual([scale, level], [1, 0]);
    over(fps, 59, 'frames a second');
  });
});
