// Deep Sink, Finger Bowl and The Cherry: are they as big as they say, does a pipe carry you as high as it should, can you
// land things in it, and can everybody get through.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { makeRandom } from '../src/sim/random.js';
import { gx, gz, mapX } from '../src/sim/land/map.js';
import { boxes, posts } from '../src/sim/land/things.js';
import { BOWL, SINK } from '../src/sim/land/regions/park-pipe.js';
import { ARENA, CHERRY } from '../src/sim/land/regions/park-arena.js';
import { nearest } from '../src/sim/land/frames.js';
import { made as south } from '../src/sim/land/regions/park-south.js';
import { made as ways } from '../src/sim/land/regions/park-ways.js';
import * as W from '../src/sim/world.js';
import { hits, piper } from './piper.js';

const high = (X, Z) => W.height(gx(X), gz(Z));
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const SKILLS = [{ pump: false, sloppy: 1.2, amount: 0.9 }, { sloppy: 1, pop: 0.03 }, { sloppy: 0.35 }];

/** One way down a pipe. `air(pad, s, side)` has the hands once you are on the wall or over it. */
function down(place, { skill = 2, help = 'session', rush = 0, dice = 3, air = null, out = 1306 } = {}) {
  const list = [];
  const feet = help === 'feet' ? 2 : 1;
  const steer = piper({ ...SKILLS[skill], first: dice % 2 ? 1 : -1, random: makeRandom(dice), sticks: feet });
  const watch = hits(list);
  let side = 1;
  const r = ride({
    place, help, seconds: 40, tour: true, stop: (s) => mapX(s.p.x) < out,
    hands(pad, s, t) {
      if (rush) s.rush = 1;
      for (const k in pad) pad[k] = 0;
      steer(pad, s, t);
      if (s.mode === 0 && s.steep > 0.5 && s.v.y > 0) side = -s.wall.x * s.flow.fz + s.wall.z * s.flow.fx > 0 ? 1 : -1;
      air?.(pad, s, side);
      watch(s, t);
    },
  });
  return { list, falls: r.events.filter((e) => e.what === 'falls').map((e) => `${e.X}, ${e.Z}: ${e.more}`) };
}

test('Deep Sink is 220 m long, 22 m from lip to lip, and its walls are 7 m high. Finger Bowl is half of that', () => {
  assert.equal(SINK.x0 - SINK.x1, 220);
  for (const [o, wide, tall] of [[SINK, 22, 7], [BOWL, 13, 3.5]]) {
    const X = (o.x0 + o.x1) / 2;
    const floor = high(X, o.z);
    for (const side of [-1, 1]) {
      assert.ok(Math.abs(high(X, o.z + side * (wide / 2 + 1)) - floor - tall) < 0.15, `wall: ${high(X, o.z + side * (wide / 2 + 1)) - floor}`);
      assert.ok(high(X, o.z + side * (wide / 2 - 0.4)) - floor < tall - 0.3, 'the lip is where it says');
    }
  }
});

test('p.36 a good rider is 4 to 6 m over the lip, in flow 7 to 8 m, and there are five to seven walls in it', () => {
  for (const help of ['cruise', 'session']) for (const skill of [1, 2]) {
    const plain = down('sink', { help, skill });
    assert.deepEqual(plain.falls, [], help);
    assert.ok(plain.list.length >= 5 && plain.list.length <= 7, `${plain.list.length} walls`);
    const top = middle(plain.list.map((h) => h.top));
    assert.ok(top > 4 && top < 6, `${help}: ${top.toFixed(1)} m`);
    const flow = down('sink', { help, skill, rush: 1 });
    assert.deepEqual(flow.falls, [], `${help} in flow`);
    assert.ok(flow.list.length >= 5, `${flow.list.length} walls in flow`);
    const more = middle(flow.list.map((h) => h.top));
    assert.ok(more > 6.7 && more < 8.8, `${help} in flow: ${more.toFixed(1)} m`);
  }
});

test('a beginner who only steers gets down both pipes, over the lip, and back in every time', () => {
  for (const place of ['sink', 'fingerbowl']) for (const help of ['cruise', 'session']) for (const dice of [3, 4]) {
    const r = down(place, { help, skill: 0, dice, out: place === 'sink' ? 1306 : 1192 });
    assert.deepEqual(r.falls, [], `${place} ${help}`);
    assert.ok(r.list.length >= 4, `${place} ${help}: ${r.list.length} walls`);
    const end = place === 'sink' ? SINK.x1 : BOWL.x1; // behind that the walls run out, and you step off them
    assert.ok(r.list.every((h) => !h.deck || mapX(h.x0) < end), 'nobody ends up on the deck');
  }
});

/** Stay small until the landing comes round, and a moment longer. */
function trick({ wind = 0, way = 1, y = 0, grab = false }) {
  let letGo = 0;
  return (pad, s, side) => {
    const f = s.flight;
    if (s.mode === 0) {
      letGo = 0;
      if (s.v.y > 0 && s.steep > 0.5) {
        if (s.lipIn < wind) pad[way * side > 0 ? 'lb' : 'rb'] = 1;
        if (y && s.lipIn < 0.25) pad.ly = pad.ry = y;
      }
    } else if (s.mode === 1 && f.wall) {
      pad.lt = pad.rt = 0;
      if (grab) pad.rt = s.airTime > 0.2 && s.landIn > 0.45 ? 1 : 0;
      else {
        if (f.ready && f.spotted > 0 && !letGo) letGo = s.airTime + 0.08; // when they hear it
        if (letGo ? s.airTime < letGo : s.airTime > 0.15 && s.landIn > 0.35) pad.lt = pad.rt = 0.95;
      }
      if (s.landIn < 0.2) pad.lt = pad.rt = 0.4;
    }
  };
}

test('grabs, spins, alley-oops, flips and corks can be landed on every wall of it, and have their names', () => {
  const tricks = [
    [{ grab: true }, /safety air/i], [{ wind: 0.42 }, /(left|right) (720|900)/i], [{ wind: 0.75 }, /(left|right) (900|1080)/i],
    [{ wind: 0.7, way: -1 }, /alley-oop/i], [{ y: -1 }, /back flip/i], [{ y: 1 }, /front flip/i], [{ wind: 0.5, y: -0.55 }, /(left|right) double/i],
  ];
  for (const [how, name] of tricks) {
    const r = down('sink', { air: trick(how) });
    assert.deepEqual(r.falls, [], `${name}: ${r.list.map((h) => h.name || h.why)}`);
    assert.ok(r.list.filter((h) => name.test(h.name)).length >= 5, `${name}: ${r.list.map((h) => h.name)}`);
  }
});

test('doing nothing at all brings you straight down the pipe and the stadium, past The Cherry, into the yard', () => {
  for (const place of ['sink', 'bakeoff']) for (const help of ['cruise', 'session', 'feet']) {
    const r = ride({ place, help, seconds: 35, stop: (s) => mapX(s.p.x) < 1100 });
    assert.deepEqual(r.events.filter((e) => e.what === 'falls'), []);
    assert.ok(mapX(r.s.p.x) < 1100, `${place} ${help}: ends at ${mapX(r.s.p.x)}`);
  }
});

test('The Cherry: 22 m, and whoever comes out of the pipe with 36 to 65 km/h lands it, in flow too', () => {
  const jump = W.pieces.find((p) => p.name === 'The Cherry');
  assert.equal(jump.gap, 22);
  for (const help of ['cruise', 'session']) for (const rush of [0, 1]) for (const speed of [10, 14, 18]) for (const pop of [false, true]) {
    const r = ride({ from: [1300, CHERRY.z, 270, speed], help, pop, seconds: 12, stop: (s) => mapX(s.p.x) < 1160, hands: (pad, s) => { if (rush) s.rush = 1; } });
    assert.deepEqual(r.events.filter((e) => e.what === 'falls').map((e) => `${e.X}: ${e.more}`), [], `${help} ${speed} m/s ${rush ? 'in flow' : ''}`);
  }
});

test('past The Cherry on either side nobody runs into its corner', () => {
  for (const help of ['cruise', 'session']) for (const aside of [-8, -6, 6, 8, 10]) {
    const r = ride({ from: [1285, CHERRY.z + aside, 270, 15], help, seconds: 9, stop: (s) => mapX(s.p.x) < 1230 });
    assert.deepEqual(r.events.filter((e) => e.what === 'falls').map((e) => e.more), [], `${help}, ${aside} m beside it`);
  }
});

test('nothing stands where somebody lands or runs out of the stadium', () => {
  const inside = (X, Z) => X > 1120 && X < 1300 && Math.abs(Z - ARENA.z) < 22;
  for (const p of posts) assert.ok(!inside(mapX(p.x), p.z + 3240) || p.name === 'the arch', `${p.name} at ${mapX(p.x)}, ${p.z + 3240}`);
  for (const p of W.pieces) if (p.kind === 'block' && p.frame) assert.ok(!inside(mapX(p.frame.x), p.frame.z + 3240), p.name);
  for (const b of boxes) assert.ok(!inside(mapX(b.x), b.z + 3240) || b.y > W.height(b.x, b.z) + 5, 'a box in the finish');
  // And nothing stands on one of the ways that lead past it into the yard.
  const o = {};
  for (const run of [south['the way to Button'], ways.outgrind, ways.outpipe]) {
    const near = (p) => { nearest(run.curve, p.x, p.z, 0, run.curve.count - 1, o); return o.s > 0 && o.s < run.length && Math.abs(o.t) < run.half; };
    for (const p of posts) assert.ok(!near(p), `${p.name} at ${mapX(p.x)}, ${p.z + 3240} on ${run.name}`);
    for (const p of W.pieces) if (p.kind === 'block' && p.frame) for (const a of [-1, 1]) for (const b of [-1, 1]) assert.ok(!near({ x: p.frame.px((a * p.long) / 2, (b * p.wide) / 2), z: p.frame.pz((a * p.long) / 2, (b * p.wide) / 2) }), `${p.name} on ${run.name}`);
  }
  // The arch: wide enough for the kicker and for the way beside it.
  const arch = posts.filter((p) => p.name === 'the arch').map((p) => p.z + 3240);
  assert.ok(Math.min(...arch) < CHERRY.z - 9 && Math.max(...arch) > ARENA.z + 7, String(arch));
});
