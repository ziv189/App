// "Let it fix itself" (p.22): the picture gets smaller when frames run late, and only then.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { makePace } from '../src/perf/pace.js';
import { over, round, under } from './coach.js';

/**
 * Skis for a while on a made-up machine. A picture costs `fixed` + the rest times its size in pixels, in ms.
 * The browser keeps one picture in the pipe, so a chip that is a little too slow gives a mix of frames.
 */
function machine({ cost, fixed = 2.5, hz = 60, seconds = 60, busy = () => 1 }) {
  let scale = 1;
  const tried = [];
  const pace = makePace((s) => tried.push((scale = s)));
  const beat = 1000 / hz;
  const late = [];
  let t = 0;
  let free = 0;
  while (t < seconds * 1000) {
    free = Math.max(free, t) + (fixed + (cost - fixed) * scale * scale) * busy(t / 1000);
    const next = Math.max(t + beat, Math.ceil((free - beat - 1e-6) / beat) * beat);
    pace(next - t);
    late.push([t, next - t]);
    t = next;
  }
  const end = late.filter(([at]) => at > (seconds - 8) * 1000).map(([, ms]) => ms);
  return { scale, tried, fps: 1000 / (end.reduce((a, b) => a + b, 0) / end.length) };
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
});
