// A run in Salt Lick Park and on the face above it never stops: wherever you ski, the next two things to play with are at
// most a few seconds away (tools/between.mjs counts them).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findThings, look, WAYS } from '../tools/between.mjs';

// The jumps of these follow each other fast, and nobody wants anything in their landings. So they may have a longer gap.
const BIG = ['the long table, Flambé', 'the dumbwaiter, Main Course', 'past Second Helping, The Bag, The Grinder', 'Pour, Deep Sink'];

test('two things within four seconds for most of every way, and never long without any', () => {
  const things = findThings();
  for (const name in WAYS) {
    const q = look(name, things);
    if (name !== 'Last Call, Potluck') assert.deepEqual(q.falls.map((e) => `${e.X}, ${e.Z}: ${e.more}`), [], name); // who doesn't crouch comes up short there
    assert.ok(q.two > 0.55, `${name}: only ${(q.two * 100).toFixed(0)}% of the time`);
    assert.ok(q.next < 2.5, `${name}: the next one is ${q.next.toFixed(1)} s away`);
    assert.ok(q.none.seconds < (BIG.includes(name) ? 6 : 4.5), `${name}: nothing at all for ${q.none.seconds.toFixed(1)} s before ${q.none.X}, ${q.none.Z}`);
  }
});
