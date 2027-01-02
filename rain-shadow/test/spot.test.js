// "At about 900 degrees the landing comes into view" (p.44). The head finds it, you hear it, and whoever lets go a fifth of
// a second later has landed it: every throw there is, in both directions, on Cruise and on Session.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from './yard.js';

/** Winds up for `hold` seconds, leans, gets small, and lets go `late` seconds after the landing came into view. */
function fly({ help, hold, x = 0, y = 0, dir = 1, late }) {
  let heard = -1;
  let gone = false;
  const r = ride({
    place: 'pour', help, seconds: 9, until: (s, t, told) => told.some((e) => (e.type === 'land' && e.b) || e.type === 'fall'),
    hands(pad, s, t) {
      if (s.mode === 0 && !gone) {
        if (s.lipIn < 1 && s.lipIn > 0.012) pad.lt = pad.rt = 0.95;
        if (hold && s.lipIn < hold) pad[dir > 0 ? 'lb' : 'rb'] = 1;
        if ((x || y) && s.lipIn < 0.25) Object.assign(pad, { lx: x * dir, rx: x * dir, ly: y, ry: y });
      } else if (s.mode === 1) {
        gone = true;
        if (s.flight.ready && heard < 0 && s.airTime > 0.45) heard = t;
        if (s.airTime > 0.2 && (heard < 0 || t - heard < late)) pad.lt = pad.rt = 0.9;
        if (s.landIn < 0.2) pad.lt = pad.rt = 0.4;
      }
    },
  });
  const end = r.told.at(-1);
  return { landed: end.type === 'land', name: end.c, why: r.s.why };
}

test('let go when the head has found the snow, and every trick lands', () => {
  const names = new Set();
  for (const help of ['cruise', 'session']) for (const late of [0.05, 0.2]) for (const dir of [1, -1]) {
    for (const o of [{ hold: 0.35 }, { hold: 0.65 }, { hold: 0.9 }, { hold: 0, y: -1 }, { hold: 0, y: 1 }, { hold: 0.5, x: -0.35, y: -0.55 }, { hold: 0.9, x: -0.35, y: -0.55 }, { hold: 0.9, y: -0.8 }]) {
      const r = fly({ ...o, help, late, dir });
      assert.ok(r.landed, `${help}, ${late} s late, ${JSON.stringify(o)}: ${r.why}`);
      names.add(r.name);
    }
  }
  assert.ok(names.size >= 10, [...names].join(', '));
});
