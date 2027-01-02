// The park as people ski it who have never been there: they roll up the Splashback, pass close beside a kicker, come up
// short on the biggest jump, and come straight from the lift.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pieces } from '../src/sim/world.js';
import { mapX, mapZ } from '../src/sim/land/map.js';
import { ride } from '../tools/try.mjs';

const fell = (r) => r.events.filter((e) => e.what === 'falls').map((e) => `${e.X}, ${e.Z}: ${e.more}`);
const both = (fn) => { for (const help of ['cruise', 'session']) for (const rush of [0, 1]) fn(help, rush, `${help}${rush ? ' in flow' : ''}`); };
const flow = (rush) => (pad, s) => { if (rush) s.rush = 1; };

test('whoever rolls up the Splashback comes down on his skis, at every end of it', () => {
  both((help, rush, name) => {
    for (const aside of [-3, 0, 3]) for (const pop of [false, true]) {
      const r = ride({ from: [1752, 3389 + aside, 270, 10], help, pop, hands: flow(rush), seconds: 14, stop: (s) => s.mode === 1 && s.flight.wall && s.airTime > 9 });
      assert.ok(!fell(r).some((w) => /tails|side of the Splashback/.test(w)), `${name}, ${aside} m aside${pop ? ', popped' : ''}: ${fell(r)}`);
    }
  });
});

test('close beside a kicker nobody runs into the corner of its deck', () => {
  for (const p of pieces.filter((q) => /^(Pinch|Main Course|The Roast|Starters|the Main|the Fish|the Soup)/.test(q.name) && q.lip)) {
    for (const side of [-1, 1]) for (const more of [0.8, 1.6]) {
      const t = side * (p.halfAt(p.lip.s) + more);
      const faces = ((Math.atan2(p.frame.fx, -p.frame.fz) * 180) / Math.PI + 360) % 360;
      const [x, z] = [p.lip.x - p.frame.fx * 14 - p.frame.fz * t, p.lip.z - p.frame.fz * 14 + p.frame.fx * t];
      const r = ride({ from: [mapX(x), mapZ(z), faces, 15], help: 'cruise', seconds: 3 });
      assert.ok(!fell(r).some((w) => w.includes('into the side')), `${p.name}, ${t.toFixed(1)} m to the right: ${fell(r)}`);
    }
  }
});

test('came up short on Last Call: you get up behind its lip and ski on', () => {
  let falls = 0;
  let slow = 0;
  const r = ride({ place: 'lastcall', help: 'session', tour: true, seconds: 50, hands(pad, s) { if (s.why && s.mode === 0 && s.going <= 0) slow = s.speed < 2 ? slow + 1 / 240 : 0; }, stop: (s) => mapX(s.p.x) < 1780 });
  for (const e of r.events) if (e.what === 'falls') falls++;
  assert.equal(falls, 1, fell(r).join('; '));
  assert.ok(slow < 2 && r.seconds < 49, `${slow.toFixed(1)} s standing, ${r.seconds.toFixed(0)} s in all`);
});

test('from the lift straight down to Pour you land on the soft part', () => {
  for (const help of ['cruise', 'session']) {
    const r = ride({ place: 'shack', help, seconds: 40, stop: (s) => mapX(s.p.x) < 1740 });
    assert.ok(!fell(r).some((w) => w.includes('past')), `${help}: ${fell(r)}`);
  }
});
