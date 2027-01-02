// Tricks on steel: over and off it, back onto the same tube, turning on and on, and what all that is called.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as K from './knolls.js';
import { ride } from './yard.js';
import { slide } from './railride.js';

const LANE = { box: 0, rail: 12, pin: -12 };

/** Onto a rail that ends on a knoll. `on(pad, left, at, t)` has the pad on it: seconds to its end, meters and seconds on it. */
function steel({ lane = 'rail', speed = 8, help = 'cruise', on, tuck = 0, soft = true, seconds = 7 }) {
  let over = 0;
  const r = ride({
    at: K.spot(0, -16, LANE[lane]), speed, help, seconds,
    hands(pad, s) {
      const { slide: o } = s;
      if (s.mode === 3) on?.(pad, (o.rail.length - o.at) / Math.max(1, o.speed), o.at, o.time);
      else if (s.mode === 1 && s.flight.fromRail) {
        if (tuck && s.airTime > 0.08 && s.landIn > tuck) pad.rt = pad.lt = 1;
        else if (soft && s.landIn < 0.2) pad.lt = pad.rt = 0.4;
      }
    },
    watch: (s) => { if (s.mode === 1) over = Math.max(over, Math.abs(s.flight.dips)); },
    until: (s, t, told) => told.some((e) => e.type === 'fall' || (e.type === 'land' && e.c)) && t > told.at(-1).t + 0.3,
  });
  const down = r.told.find((e) => e.type === 'land' && e.c);
  return { ...r, over, name: down?.c ?? '', air: down?.air ?? 0, fell: r.heard('fall')[0]?.why ?? '', swaps: r.heard('swap').filter((e) => e.b).map((e) => e.b) };
}
const crouched = (pad, left) => { if (left < 0.5 && left > 0.02) pad.lt = pad.rt = 0.95; };

test('pop and lean, and you go over off steel, and come down on your feet', () => {
  for (const lane of ['box', 'rail']) for (const [y, dir, name] of [[-1, '', 'Back flip'], [1, '', 'Front flip'], [-0.8, 'lb', 'Left'], [-0.8, 'rb', 'Right']]) {
    const r = steel({ lane, tuck: 0.47, on(pad, left) { crouched(pad, left); if (dir && left < 0.6) pad[dir] = 1; if (left < 0.25) pad.ly = pad.ry = y; } });
    assert.equal(r.fell, '', `${lane} ${name}`);
    assert.ok(r.name.startsWith(name) && r.name.endsWith(' off'), r.name);
    assert.ok(dir ? r.name.includes('540') : true, r.name);
    assert.ok(r.over > 330, `${r.over} degrees over`);
  }
});

test('with hardly any air behind it there is no flip, and holding W is no flip either', () => {
  const low = slide({ lane: 'flat', help: 'cruise', hands(pad, s) { const left = (s.slide.rail.length - s.slide.at) / s.slide.speed; crouched(pad, left); if (left < 0.25) pad.ly = pad.ry = -1; } });
  assert.equal(low.fall, undefined);
  assert.ok(!/flip/i.test(low.name), low.name);
  const going = steel({ on(pad, left) { crouched(pad, left); pad.ly = 1; } });
  assert.equal(going.fell, '');
  assert.ok(!/flip/i.test(going.name), going.name);
});

test('the clip: pop on the crest of a tube, a cork, and back down onto the same tube', () => {
  let popped = false;
  const r = steel({
    lane: 'pin', speed: 10, tuck: 0.3,
    on(pad, left, at) {
      if (at >= 11) popped = true;
      if (popped || at < 6) return;
      pad.lt = pad.rt = 0.95;
      pad.lb = 1;
      if (at > 9) pad.ly = pad.ry = -0.6;
    },
  });
  assert.equal(r.fell, '');
  assert.match(r.name, /^Slide, left cork (540|720).* back on$/);
  assert.ok(r.over > 290);
  assert.equal(r.heard('rail').length, 2);
});

test('a tap is one swap, holding on turns and turns, and the end carries you off', () => {
  const held = (from, to, lane = 'rail') => steel({ lane, on(pad, left, at, t) { if (t > from && t < to) pad.lb = 1; } });
  assert.deepEqual(held(0.1, 0.2).swaps, ['back swap']);
  assert.deepEqual(held(0.1, 0.3).swaps, ['back swap']);
  assert.deepEqual(held(0.1, 0.65).swaps, ['back swap', 'front swap']);
  const round = held(0.1, 9);
  assert.match(round.name, /^Back swap, front swap, (270|360|450) off$/);
  assert.equal(round.fell, '');
  const box = held(0.1, 0.5, 'box');
  assert.equal(box.name, 'Left 180 on it');
  for (const help of ['session', 'feet']) assert.equal(steel({ help, speed: 9, on(pad, left, at, t) { if (t > 0.1) pad.rb = 1; } }).fell, '');
});

test('a wire that dips into the snow takes you once, not ten times', () => {
  for (const help of ['cruise', 'session']) {
    const r = slide({ lane: 'sag', help, seconds: 8 });
    assert.ok(r.ons.length <= 2, `${r.ons.length} times on it: ${r.name}`);
  }
});

test('tip tap: both sticks forward as you come down on something short, and you go over your tips. Back, and over your tails', () => {
  const [lip] = K.spot(0, 0, 0);
  const tap = (y, help) => ride({
    at: K.spot(0, -16, 22), speed: 8, help, seconds: 5,
    hands(pad, s) {
      const at = lip - 2140 - s.base.x; // meters past the crest. The bin stands right behind it
      if (s.mode === 0 && at > -7 && at < -2.6) pad.lt = pad.rt = 0.95;
      if (s.mode === 3 || (s.mode === 1 && !s.flight.fromRail)) pad.ly = pad.ry = y;
      if (s.mode === 1 && s.flight.fromRail) {
        if (s.airTime > 0.05 && s.landIn > 0.48) pad.lt = pad.rt = 1;
        else if (s.landIn < 0.2) pad.lt = pad.rt = 0.4;
      }
    },
    until: (s, t, told) => told.some((e) => e.type === 'fall' || (e.type === 'land' && /off/.test(e.c))),
  });
  for (const help of ['cruise', 'session']) {
    assert.match(tap(1, help).told.at(-1).c, /^Tip tap, front flip .*off$/);
    assert.match(tap(-1, help).told.at(-1).c, /^Tail tap, back flip .*off$/);
    assert.doesNotMatch(tap(0, help).told.at(-1).c ?? '', /flip/);
  }
});
