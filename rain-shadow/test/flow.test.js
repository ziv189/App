// Flow everywhere (rush.js): not only off a kicker but out of the pipe, off steel and off the rolls of the open face, and
// nobody who lands without it falls with it. The kickers themselves are in care.test.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { mapX, mapZ } from '../src/sim/land/map.js';
import { makeRandom } from '../src/sim/random.js';
import * as W from '../src/sim/world.js';
import { hits, piper } from './piper.js';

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

test('off steel you pop higher, where the next rail leaves room for it', () => {
  const [plain, flow] = rides({ place: 'cutlery', help: 'feet', seconds: 24 });
  assert.deepEqual(flow.falls, plain.falls);
  assert.ok(Math.max(...flow.airs) > Math.max(...plain.airs) * 1.15, `${plain.airs.map((a) => a.toFixed(2))} and in flow ${flow.airs.map((a) => a.toFixed(2))}`);
});

// ------------------------------------------------------------------------------------------------ the four levels

const LEVELS = [0, 1, 1.5, 2, 2.5]; // what skier.rush is without flow and on each of them (score.js)
const LINES = { starters: 290, mains: 210, flambe: 400, pour: 130, roast: 130, stairs: 225, cutlery: 200, potluck: 262 }; // meters
/** Straight down a line on one level. Every flight over 0.9 s: how long, how high over where it began, and how far. */
function line(place, o) {
  const P = W.PLACES[place];
  const list = [];
  let now = null;
  const r = ride({
    place, seconds: 45, ...o,
    hands(pad, s) {
      s.rush = o.rush;
      if (s.mode === 1) {
        now ??= { x: s.p.x, z: s.p.z, y: s.p.y, up: 0, clear: true };
        now.up = Math.max(now.up, s.p.y - now.y);
      } else if (now) {
        if (s.last.air > 0.9) list.push({ air: s.last.air, up: now.up, far: Math.hypot(s.p.x - now.x, s.p.z - now.z), at: Math.round(mapX(now.x)) });
        now = null;
      }
    },
    stop: (s) => Math.hypot(s.p.x - P.x, s.p.z - P.z) > LINES[place],
  });
  return { list, falls: r.events.filter((e) => e.what === 'falls').map((e) => `${e.X}, ${e.Z}: ${e.more}`) };
}

test('on every level nobody falls who lands without flow: on every line, popped or not', () => {
  for (const place in LINES) for (const help of ['cruise', 'session']) for (const pop of [false, true]) for (const rush of LEVELS) {
    assert.deepEqual(line(place, { help, pop, rush }).falls, [], `${place}, ${help}${pop ? ', popped' : ''}, ${rush}`);
  }
});

test('every level throws you higher than the one before, and not much further', (t) => {
  for (const [place, least] of [['starters', 0.5], ['mains', 0.4], ['flambe', 0.4], ['pour', 0.4]]) for (const help of ['cruise', 'session']) {
    const all = LEVELS.map((rush) => line(place, { help, pop: true, rush }).list.slice(0, place === 'starters' ? 4 : place === 'mains' ? 2 : 1));
    const up = all.map((list) => list.reduce((sum, f) => sum + f.up, 0) / list.length);
    t.diagnostic(`${place}, ${help}: ${up.map((m) => m.toFixed(1)).join(', ')} m over the lip, ${all.map((list) => Math.max(...list.map((f) => f.air)).toFixed(1)).join(', ')} s`);
    for (let i = 1; i < up.length; i++) assert.ok(up[i] > up[i - 1] + least, `${place}, ${help}, level ${i}: ${up[i].toFixed(1)} m after ${up[i - 1].toFixed(1)} m`);
    for (const list of all.slice(1)) list.forEach((f, i) => assert.ok(f.far < all[0][i].far * 1.75 + 6, `${place} at ${f.at}: ${f.far.toFixed(0)} m, and without flow ${all[0][i].far.toFixed(0)} m`));
  }
});

test('a pop that comes late knows how fast you were: no level flies past the landing for that', () => {
  for (const rush of LEVELS) for (const late of [0.03, 0.06, 0.1]) {
    let gone = -1;
    const r = ride({
      from: [2160, 3664, 270, 16], help: 'session', seconds: 12,
      hands(pad, s, t) {
        s.rush = rush;
        if (s.mode === 0) pad.lt = pad.rt = s.lipIn < 0.8 ? 0.95 : 0;
        else if (s.mode === 1) {
          if (gone < 0) gone = t;
          pad.lt = pad.rt = t - gone < late ? 0.95 : s.landIn < 0.2 ? 0.4 : 0;
        }
      },
      stop: (s) => s.mode === 0 && gone >= 0 && s.time - s.landedAt > 0.3,
    });
    assert.deepEqual(r.events.filter((e) => e.what === 'falls').map((e) => e.more), [], `${late} s late, ${rush}`);
  }
});

test('the pipe: higher on every level, and always back into it', (t) => {
  for (const help of ['cruise', 'session']) {
    const tops = LEVELS.map((rush) => {
      const list = [];
      const steer = piper({ sloppy: 0.35, first: 1, random: makeRandom(3) });
      const watch = hits(list);
      const r = ride({
        place: 'sink', help, seconds: 40, tour: true, stop: (s) => mapX(s.p.x) < 1306,
        hands(pad, s, now) {
          s.rush = rush;
          for (const k in pad) pad[k] = 0;
          steer(pad, s, now);
          watch(s, now);
        },
      });
      assert.deepEqual(r.events.filter((e) => e.what === 'falls').map((e) => e.more), [], `${help} ${rush}`);
      assert.ok(list.length >= 5 && !list.some((h) => h.deck), `${help} ${rush}: ${list.length} walls`);
      return list.map((h) => h.top).sort((a, b) => a - b)[Math.floor(list.length / 2)];
    });
    t.diagnostic(`${help}: ${tops.map((m) => m.toFixed(1)).join(', ')} m over the lip`);
    for (let i = 1; i < tops.length; i++) assert.ok(tops[i] > tops[i - 1] + 0.4);
    assert.ok(tops.at(-1) < 12);
  }
});
