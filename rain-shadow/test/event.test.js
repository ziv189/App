// The Bake-Off: three runs, judges, seven others. First with a skier of paper who is moved by hand, so that every rule can be
// checked, and then with people who really ski it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { family, field, judgeRun, makeEvent, RUNS, UP_AGAIN } from '../src/sim/event.js';
import { ARCH, CONTESTS, FAR, TOP } from '../src/sim/land/regions/park-contests.js';
import { gx, gz } from '../src/sim/land/map.js';
import { makeScore } from '../src/sim/score.js';
import * as W from '../src/sim/world.js';
import { rider } from './judged.js';

function paper() {
  const s = { p: { x: 0, y: 0, z: 0 }, time: 0, mode: 0, going: 0, cuts: 0, grabs: [], last: { air: 0, degrees: 0 }, flight: { dipsSeen: 0, switched: false } };
  const event = makeEvent(s);
  const heard = [];
  event.on = (type, now) => heard.push(`${type} ${now.run}`);
  const at = (X, Z) => { s.p.x = gx(X); s.p.z = gz(Z); };
  const wait = (seconds) => { for (let i = 0; i < seconds * 240; i++) { s.time += 1 / 240; event.step(); } };
  /** Ski through a line, from uphill. */
  const through = (l, t = 0) => { at(l.x + 1, l.z + t); event.step(); event.step(); at(l.x - 1, l.z + t); event.step(); };
  const land = (name, { air = 2.3, degrees = 0, flips = 0, grade = 'stomped', grab = false } = {}) => {
    event.tell('takeoff', 1);
    wait(air);
    Object.assign(s.last, { air, degrees });
    s.flight.dipsSeen = flips;
    s.grabs = grab ? ['safety'] : [];
    event.tell('land', 1, grade, name);
    wait(1.5);
  };
  return { s, event, heard, at, wait, through, land };
}
const fine = (w) => { for (const name of ['Left 720', 'Alley-oop 540', 'Double back flip', 'Right 900', 'Switch left cork 720']) w.land(name, { degrees: 720, flips: name.includes('flip') ? 2 : 0 }); };

test('through the gate and it begins, and only through the gate', () => {
  const w = paper();
  w.through(TOP, 9); // past it
  assert.equal(w.event.now, null);
  w.at(TOP.x + 1, TOP.z);
  w.event.step();
  w.s.cuts++; // somebody is put behind it
  w.at(TOP.x - 1, TOP.z);
  w.event.step();
  assert.equal(w.event.now, null);
  w.at(TOP.x - 1, TOP.z); w.event.step(); w.at(TOP.x + 1, TOP.z); w.event.step(); // up the hill
  assert.equal(w.event.now, null);
  w.through(TOP);
  const { now } = w.event;
  assert.deepEqual([now.key, now.run, now.going, now.marks], ['bakeoff', 1, true, [null, null, null]]);
  w.wait(2);
  assert.ok(Math.abs(now.time - 2) < 0.02);
});

test('three runs, every one ends under the arch and gets a mark, the best one counts, and then there is a place', () => {
  const w = paper();
  for (let run = 1; run <= RUNS; run++) {
    w.through(TOP);
    if (run === 2) fine(w);
    else w.land('Safety air', { grab: true });
    w.through(ARCH);
    assert.equal(w.event.now.going, false);
    w.wait(3);
  }
  assert.deepEqual(w.heard, ['start 1', 'finish 1', 'mark 1', 'start 2', 'finish 2', 'mark 2', 'start 3', 'finish 3', 'mark 3', 'end 3']);
  assert.equal(w.event.now, null);
  const { marks, best, place, others } = w.event.last;
  assert.equal(best, Math.max(...marks));
  assert.equal(best, marks[1]);
  assert.ok(marks[1] > marks[0] + 20, String(marks));
  assert.equal(place, 1 + others.filter((o) => o.best >= best).length);
});

test('a fall: up again within six seconds and it goes on, for a lower mark. Any longer, or back to the marker, and it is over', () => {
  const clean = paper();
  clean.through(TOP); fine(clean); clean.through(ARCH); clean.wait(3);
  const w = paper();
  w.through(TOP);
  fine(w);
  w.s.mode = 2;
  w.event.tell('fall', 1, 'over the tips');
  w.wait(UP_AGAIN - 1);
  w.event.tell('back', 2);
  w.s.mode = 0;
  w.wait(3);
  assert.equal(w.event.now.going, true);
  w.through(ARCH);
  w.wait(3);
  assert.ok(w.event.now.marks[0] < clean.event.now.marks[0] - 8);
  w.through(TOP);
  w.s.mode = 2;
  w.event.tell('fall', 1, 'over the tips');
  w.wait(UP_AGAIN + 0.1);
  assert.equal(w.event.now.going, false);
  w.s.mode = 0;
  w.wait(3);
  w.through(TOP);
  w.event.tell('back', 0);
  assert.equal(w.heard.at(-1), 'finish 3');
});

test('going somewhere else on the map ends it, and the other competition is another one', () => {
  const w = paper();
  w.through(TOP); fine(w); w.through(ARCH); w.wait(3);
  w.event.tell('place', 'bakeoff');
  assert.ok(w.event.now, 'the same one goes on');
  w.event.tell('place', 'pinch');
  assert.equal(w.event.now, null);
  assert.ok(w.event.last.best > 0);
  w.through(FAR);
  assert.equal(w.event.now.key, 'bigrun');
  w.wait(1);
  w.event.tell('place', 'shake'); // in the middle of a run: what you did so far is judged, and that is that
  assert.equal(w.event.now, null);
  assert.equal(w.event.last.marks[0], 0);
});

test('what judges like: height, hard things, different things, clean landings, and no long waits', () => {
  const full = CONTESTS[0];
  const parts = { judges: [] };
  const mark = (change = () => {}, count = 6, falls = 0, whole = true) => {
    const hits = Array.from({ length: count }, (_, i) => ({ name: ['Left 720', 'Alley-oop 540', 'Back flip', 'Right 900', 'Right cork 720', 'Left 900'][i % 6], air: 2.2, hard: 45, clean: 0.9, from: i * 4, to: i * 4 + 2.2 }));
    hits.forEach((h, i) => { change(h, i); h.kind = family(h.name); });
    return judgeRun(hits, count, full, falls, whole, parts);
  };
  const usual = mark();
  assert.ok(usual > 70 && usual < 90, String(usual));
  assert.ok(mark((h) => { h.air = 1.5; }) < usual - 4);
  assert.ok(mark((h) => { h.hard = 15; }) < usual - 12);
  assert.ok(mark((h) => { h.name = 'Left 720'; }) < usual - 15);
  assert.ok(mark((h) => { h.clean = 0.25; }) < usual - 8);
  assert.ok(mark((h, i) => { h.from = i * 12; h.to = h.from + 2.2; }) < usual - 6);
  assert.ok(mark(undefined, 3) < usual / 1.7);
  assert.ok(mark(undefined, 6, 1) < usual - 8);
  assert.ok(mark(undefined, 6, 0, false) < usual - 15);
  assert.equal(mark(undefined, 0), 0);
  assert.ok(mark((h) => { h.air = 3; h.hard = 200; h.clean = 1; }) <= 100);
  assert.ok(Math.abs(mark(undefined, 8) - usual) < 2, 'small extra things cost nothing');
});

test('seven others, the same ones for the same dice, and it takes a really good run to win', () => {
  assert.deepEqual(field(7), field(7));
  const all = Array.from({ length: 300 }, (_, i) => field(i).map((o) => o.best).sort((a, b) => b - a));
  for (const f of all) {
    assert.equal(f.length, 7);
    assert.ok(f[0] >= 78 && f[0] <= 97, `first: ${f[0]}`);
    assert.ok(f[2] >= 55 && f[2] <= 78, `third: ${f[2]}`);
  }
});

/** One run for the judges, with everything that belongs to the game. */
function judged(kind, dice, place, help = 'session') {
  const r = rider(kind, dice, place);
  let event = null;
  let score = null;
  let done = null;
  ride({
    place, help, seconds: 110, tour: true, way: r.way, stop: () => done !== null,
    hands(pad, s, t) {
      if (!event) {
        event = makeEvent(s);
        score = makeScore(s);
        const before = s.on;
        s.on = (a, b, c, d) => { before(a, b, c, d); score.tell(a, b, c, d); event.tell(a, b, c, d); };
        event.on = (type, now) => { if (type === 'mark') done = now; };
      }
      score.step();
      event.step();
      r.hands(pad, s, t);
    },
  });
  return done;
}

test('the pipe, skied: grabs are somewhere at the back, a solid run is third, and a great one wins or nearly does', () => {
  const easy = judged('easy', 1, 'bakeoff', 'cruise');
  assert.ok(easy.whole && easy.place >= 5, `easy: ${easy.marks[0]}, place ${easy.place}`);
  const solid = judged('solid', 2, 'bakeoff');
  assert.ok(solid.whole && solid.place >= 3 && solid.place <= 4, `solid: ${solid.marks[0]}, place ${solid.place}`);
  const great = judged('great', 3, 'bakeoff');
  assert.ok(great.whole && great.place <= 2, `great: ${great.marks[0]}, place ${great.place}`);
  assert.ok(great.marks[0] > solid.marks[0] + 15);
});

test('the big run: from the gate beside The Spill to the arch in one go', () => {
  const r = judged('solid', 1, 'bigrun');
  assert.equal(r.whole, true);
  assert.ok(r.time > 50 && r.time < 90, `${r.time} s`);
  assert.ok(r.marks[0] > 50, String(r.marks[0]));
});

test('the gates stand on the snow, and nobody skis through one by mistake', () => {
  for (const c of CONTESTS) assert.ok(W.PLACES[c.key], c.key);
  const gate = W.sample(gx(TOP.x), gz(TOP.z), W.makeSample());
  assert.equal(gate.surface.kind, 'snow');
  // Every other way into the pipe comes in below it.
  const ways = { spill: '1764,3390 1712,3389 1660,3377 1616,3345 1584,3309 1558,3290', pour: '1632,3240 1610,3243 1590,3255 1574,3274 1556,3287', shake: '1652,3160 1628,3176 1611,3208 1598,3240 1582,3268 1558,3287' };
  for (const place in ways) {
    let event = null;
    ride({ place, seconds: 40, way: ways[place].split(' ').map((p) => p.split(',').map(Number)), hands(pad, s) { event ??= makeEvent(s); event.step(); } });
    assert.equal(event.now, null, place);
  }
});
