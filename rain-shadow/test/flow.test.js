// Flow everywhere (rush.js): not only off a kicker but out of the pipe, off steel and off the rolls of the open face, and
// nobody who lands without it falls with it. The kickers themselves are in care.test.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { mapZ } from '../src/sim/land/map.js';

/** The same rider with and without it. Answers the seconds of every flight, and who fell. */
function rides(o, hands = null) {
  return [0, 1].map((rush) => {
    const airs = [];
    let side = 1;
    let was = 0;
    const r = ride({
      help: 'session', pop: true, ...o,
      hands(pad, s) {
        s.rush = rush;
        if (was === 1 && s.mode !== 1 && s.last.air > 0.6) airs.push(s.last.air);
        was = s.mode;
        side = hands?.(pad, s, side) ?? side;
      },
    });
    return { airs, falls: r.events.filter((e) => e.what === 'falls').map((e) => `${e.more} at ${e.X}, ${e.Z}`) };
  });
}
const more = ([plain, flow], least, what) => {
  assert.deepEqual(flow.falls, plain.falls, what);
  assert.ok(flow.airs[0] > plain.airs[0] * least, `the first flight, ${what}: ${plain.airs.map((a) => a.toFixed(2))} and in flow ${flow.airs.map((a) => a.toFixed(2))}`);
};

test('the pipe throws you higher, and you come back into it', () => {
  more(rides({ place: 'sink', pop: false, seconds: 14 }, (pad, s, side) => {
    if (s.mode === 0) pad.lx = pad.rx = 0.5 * side;
    else if (s.mode === 1 && s.landIn < 0.2) pad.lt = pad.rt = 0.4;
    return s.mode === 1 ? -Math.sign(mapZ(s.p.z) - 3300) || side : side;
  }), 1.08, 'Deep Sink');
});

test('off the rolls of the open face you fly further, and it still lands', () => {
  const way = (list) => list.split(' ').map((p) => p.split(',').map(Number));
  more(rides({ place: 'crust', way: way('2900,3100 2792,3086 2740,3088 2655,3088'), seconds: 30 }), 1.2, 'Crust');
  more(rides({ place: 'kindling', way: way('2075,2826 2020,2846 1965,2872 1910,2902 1860,2938 1815,2976'), seconds: 30 }), 1.2, 'Kindling');
});

test('off steel you pop higher', () => {
  more(rides({ place: 'cutlery', help: 'feet', seconds: 24 }), 1.15, 'Cutlery');
});
