// The Woodshed, First Bite and what stands around Last Call: everybody gets down, the secret ways can be found and count
// three times once, and the hip is big for those who pop and small for those who do not.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { makeRandom } from '../src/sim/random.js';
import { makeScore } from '../src/sim/score.js';
import { makeSecrets, ways } from '../src/sim/secrets.js';
import * as W from '../src/sim/world.js';
import { hidden } from '../src/sim/land/places.js';
import { gx, mapX, mapZ } from '../src/sim/land/map.js';
import { made } from '../src/sim/land/regions/park-woodshed.js';

const flights = (r, from = 0) => r.events.filter((e) => e.what === 'lands').map((e) => Number(e.more.match(/([\d.]+) s in the air/)[1])).filter((t) => t > from);
const falls = (r) => r.events.filter((e) => e.what === 'falls').map((e) => `${e.X}, ${e.Z}: ${e.more}`);

/** Somebody who wanders between the edges of a way, up to `wide` meters from its middle. */
function down(key, { help = 'session', pop = false, wide = 0, dice = 5, speed = 7, hands = null, more = null }) {
  const run = made[key];
  const random = makeRandom(dice);
  let t = 0;
  let goal = 0;
  const way = [];
  for (let s = 8; s < run.length; s += 6) {
    if (random() < 0.15) goal = (random() * 2 - 1) * wide;
    t += Math.max(-0.9, Math.min(0.9, goal - t));
    const p = run.point(s, t);
    way.push([mapX(p.x), mapZ(p.z)]);
  }
  const p = run.point(2);
  const end = run.point(run.length);
  let there = false;
  const r = ride({
    from: [mapX(p.x), mapZ(p.z), (Math.atan2(p.fx, -p.fz) * 180) / Math.PI, speed], way, help, pop, seconds: 120, hands,
    stop(s) { more?.(s); return (there = Math.hypot(s.p.x - end.x, s.p.z - end.z) < 14); },
  });
  return { ...r, there };
}

test('the Long Grain: whoever stays near the middle gets down, and most of those who ski all over it', () => {
  for (const help of ['cruise', 'session']) for (const dice of [1, 2]) {
    const r = down('grain', { help, dice, wide: 1 });
    assert.deepEqual(falls(r), [], `${help}, dice ${dice}`);
    assert.ok(r.there, `${help}, dice ${dice}: never got to the end`);
  }
  // These ride over, against and off everything that lies there, and hop off every edge. Wood is wood.
  const fell = [];
  for (const dice of [1, 2, 3, 4, 5]) for (const pop of [false, true]) fell.push(...falls(down('grain', { help: 'cruise', pop, dice, wide: 4.5 })));
  assert.ok(fell.length <= 3, fell.join('\n'));
});

test('all ways in and out of the forest are open', () => {
  for (const key of ['grainin', 'grainside', 'over', 'grainout']) {
    const r = down(key, { speed: 9 });
    assert.deepEqual(falls(r), [], key);
    assert.ok(r.there, key);
  }
});

test('every secret way can be skied from its beginning to its end', () => {
  for (const { key } of ways) {
    const r = down(key, {});
    assert.deepEqual(falls(r), [], key);
    assert.ok(r.there, key);
    assert.ok(flights(r, 0.5).length >= 1, `${key}: nothing to jump`);
  }
});

test('a secret way is found by skiing into it, counts three times once, and only then stands on the map', () => {
  for (const { key } of ways) assert.ok(hidden.has(key), `${key} is on the map already`);
  let score = null;
  let secrets = null;
  const told = [];
  const by = [];
  const watch = (s) => {
    if (!secrets) {
      score ||= makeScore(s);
      secrets = makeSecrets(s, score);
      secrets.on = (type, item) => told.push(`${type} ${item.key}`);
    }
    secrets.step();
    by.push(score.by);
  };
  down('crawl', { more: watch });
  assert.deepEqual(told, ['found crawl', 'through crawl']);
  assert.deepEqual(secrets.found, ['crawl']);
  assert.equal(Math.max(...by), 3);
  assert.equal(by.at(-1), 1, 'it goes on counting three times behind the end');
  assert.ok(!hidden.has('crawl') && hidden.has('attic'));
  hidden.add('crawl');
  // The second time it is a way like any other.
  let again = null;
  let most = 0;
  down('crawl', { more(s) { again ||= makeSecrets(s, (score = makeScore(s)), ['crawl']); again.step(); most = Math.max(most, score.by); } });
  assert.equal(most, 1);
  hidden.add('crawl');
});

test('nobody finds a secret way by skiing down the Long Grain', () => {
  let secrets = null;
  down('grain', { help: 'cruise', more(s) { secrets ||= makeSecrets(s, makeScore(s)); secrets.step(); } });
  assert.deepEqual(secrets.found, []);
});

const straight = (place, o) => ride({ place, seconds: 40, ...o });

test('First Bite: whoever has never done this lands all five', () => {
  for (const help of ['cruise', 'session']) for (const pop of [false, true]) {
    const r = straight('firstbite', { help, pop, stop: (s) => s.p.x < gx(1210) });
    assert.deepEqual(falls(r), [], `${help} ${pop}`);
    const up = flights(r, 0.3);
    assert.ok(up.length >= 4 && Math.max(...up) < 1.5, `${help} ${pop}: ${up}`);
  }
});

test('the bigger bag: three seconds, and a soft end', () => {
  for (const pop of [false, true]) {
    const r = straight('bigbag', { pop, stop: (s) => s.p.x < gx(1540) });
    assert.deepEqual(falls(r), [], `${pop}`);
    assert.ok(Math.max(...flights(r)) > 2.9);
  }
});

/** In a crouch down Last Call, over it, and then whatever `then` does. */
const lastCall = (then, help = 'session') => straight('lastcall', {
  help, stop: (s) => s.p.x < gx(1500),
  hands(pad, s) {
    if (s.mode !== 0) return;
    if (s.p.x > gx(1850) ? s.lipIn > 0.02 : then === 'crouch' || (then === 'pop' && s.lipIn < 0.7 && s.lipIn > 0.012)) pad.lt = pad.rt = 0.95;
  },
});

test('The Roast behind Last Call: three seconds for a pop, and nobody falls who only rolls or never stands up', () => {
  for (const help of ['cruise', 'session']) for (const then of ['pop', 'roll', 'crouch']) {
    const r = lastCall(then, help);
    assert.deepEqual(falls(r), [], `${help} ${then}`);
    const second = flights(r, 0.9)[1];
    if (then === 'pop') assert.ok(second > 2.5 && second < 3.6, `${help}: ${second} s`);
  }
});

test('The Roast is no trap: every speed from walking to flying', () => {
  for (const speed of [10, 14, 18, 20, 22, 24, 26, 28, 30, 33]) {
    const r = ride({ from: [1775, 3740, 270, speed], way: [[1700, 3740], [1500, 3740]], seconds: 30, stop: (s) => s.p.x < gx(1560) });
    assert.deepEqual(falls(r), [], `${Math.round(speed * 3.6)} km/h`);
  }
});

test('Last Orders: roll and you come down on the table, crouch and you come down where the others do', () => {
  const way = [[2200, 3793], [2100, 3786], [2040, 3777], [1985, 3766], [1906, 3765], [1760, 3765]];
  for (const how of ['roll', 'pop', 'crouch']) {
    const r = straight('lastorders', { way, pop: how === 'pop', stop: (s) => s.p.x < gx(1780), hands(pad, s) { if (how === 'crouch' && s.mode === 0 && s.lipIn > 0.02) pad.lt = pad.rt = 0.95; } });
    assert.deepEqual(falls(r), [], how);
    if (how === 'crouch') assert.ok(Math.max(...flights(r)) > 3);
  }
});

test('every lane says how hard it is', () => {
  const level = (key) => W.PLACES[key].level;
  assert.deepEqual(['firstbite', 'starters', 'mains', 'flambe'].map(level), ['green', 'blue', 'red', 'black']);
});
