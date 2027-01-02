// What the screen says, without a screen: points as they are written, the best of a place, the competitions, and the board.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/sim/world.js';
import { makeBest } from '../src/ui/best.js';
import { makeBoard } from '../src/ui/board.js';
import { makePoints, nice } from '../src/ui/points.js';
import { makeRuns, mark, nth, tableOf } from '../src/ui/runs.js';
import { after, long } from '../src/ui/radio.js';
import { inPark, whereAt, ZONES, zoneOf } from '../src/ui/sheet/zones.js';
import { gx, gz } from '../src/sim/land/map.js';
import { gather } from '../src/ui/sheet/layout.js';
import { gatherPark } from '../src/ui/sheet/park.js';

describe('Numbers', () => {
  test('a comma for every thousand, and never more than there is room for', () => {
    assert.deepEqual([0, 90, 1000, 24800, 1234567, 99999999, 2e9].map(nice), ['0', '90', '1,000', '24,800', '1,234,567', '99,999,999', '99,999,999']);
  });
  test('places, marks and minutes', () => {
    assert.deepEqual([1, 2, 3, 4, 8, 11, 21].map(nth), ['1st', '2nd', '3rd', '4th', '8th', '11th', '21st']);
    assert.deepEqual([88.25, null, undefined, 12400].map(mark), ['88.3', '–', '–', '12,400']);
    assert.equal(long(187), '3:07');
  });
});

describe('The points while you ski', () => {
  /** As much of a page as they need. */
  function stand() {
    const make = () => {
      const names = new Set();
      return {
        names, children: [], dataset: {}, style: { setProperty() {} }, textContent: '',
        classList: { add: (n) => names.add(n), remove: (...list) => list.forEach((n) => names.delete(n)), toggle: (n, on) => (on ? names.add(n) : names.delete(n)) },
        appendChild(child) { this.children.push(child); return child; },
      };
    };
    const doc = globalThis.document;
    globalThis.document = { createElement: make };
    const root = make();
    const points = makePoints(root);
    globalThis.document = doc;
    const run = root.children.find((c) => c.className === 'run').children;
    const score = { total: 0, combo: { on: true, raw: 262800, points: 1314000, times: 9, left: 0.7 }, flow: { on: true, level: 2, times: 5, next: 400000, left: 1 } };
    return { root, points, score, big: () => run.slice(0, -1).map((b) => b.textContent).join(''), beside: () => run.at(-1).textContent };
  }

  test('the big number is the one before flow, and what flow makes of it stands beside it in the color of the level', () => {
    const { root, points, score, big, beside } = stand();
    points.tell('flow', 2, score);
    points.update(1 / 60, score);
    assert.deepEqual([big(), beside(), root.dataset.level, root.names.has('flow')], ['262,800', '×5', 2, true]);
    Object.assign(score.combo, { raw: 99999999 });
    Object.assign(score.flow, { level: 4, times: 20, next: 0 });
    points.tell('flow', 4, score);
    points.update(1 / 60, score);
    assert.deepEqual([big(), beside(), root.dataset.level], ['99,999,999', '×20', 4]);
  });

  test('when it is yours it shoots up to what flow makes of it, and then it is over', () => {
    const { root, points, score, big, beside } = stand();
    points.update(1 / 60, score);
    score.combo.on = false;
    score.total = 1314000;
    points.tell('bank', score.combo, score, 0.8);
    assert.deepEqual([big(), beside()], ['+262,800', '']);
    Object.assign(score.flow, { on: false, level: 0, times: 1, next: 50000, left: 0 }); // and flow was over with it
    const seen = [];
    for (let t = 0; t < 1.2; t += 1 / 60) {
      points.update(1 / 60, score);
      seen.push(Number(big().replace(/[+,]/g, '')));
    }
    for (let i = 1; i < seen.length; i++) assert.ok(seen[i] >= seen[i - 1]);
    assert.ok(new Set(seen).size > 6 && seen[0] < 400000, 'step by step');
    assert.deepEqual([big(), root.dataset.level], ['+1,314,000', 2], 'it keeps its color');
    for (let t = 0; t < 2; t += 1 / 60) points.update(1 / 60, score);
    assert.deepEqual([big(), root.dataset.level, root.names.has('flow')], ['', 0, false]);
  });
});

describe('The best of a place', () => {
  test('only what is more counts, and it is kept', () => {
    let kept = { lanes: 5000, broken: 'much', worse: -3 };
    const best = makeBest({ get: () => kept, set: (all) => (kept = { ...all }) });
    assert.equal(best.of('lanes'), 5000);
    assert.equal(best.of('broken'), 0);
    assert.equal(best.try('lanes', 4000), false);
    assert.equal(best.try('lanes', 6000.4), true);
    assert.equal(kept.lanes, 6000);
  });
  test('it works just as well when the browser keeps nothing', () => {
    const best = makeBest(); // there is no localStorage here at all
    assert.equal(best.try('pipes', 700), true);
    assert.equal(best.of('pipes'), 700);
  });
});

describe('Competitions', () => {
  const others = Array.from({ length: 7 }, (_, i) => ({ name: `N${i}`, best: 95 - i * 5 }));
  const now = { key: 'pipe', name: 'The Pipe', run: 2, going: false, marks: [71.2, 88.4, null], best: 88.4, place: 3, others, parts: { judges: [90, 88, 87, 89, 86] } };
  const first = { ...now, run: 1, going: true, marks: [null, null, null], best: 0, place: 8 };
  test('eight names, and you are where the event says', () => {
    assert.deepEqual(tableOf(now).map((r) => r.name), ['N0', 'N1', 'You', 'N2', 'N3', 'N4', 'N5', 'N6']);
    assert.equal(tableOf({ ...now, place: 8 })[7].you, true);
  });
  test('few words: the run, the mark, the place. And none for somebody who left before the first mark', () => {
    const said = [];
    const doc = globalThis.document;
    globalThis.document = { body: { dataset: {} }, createElement: () => ({ append() {} }) };
    const runs = makeRuns({ root: { hidden: true, replaceChildren() {} }, say: (text) => said.push(text), back: () => 'Press 2 for the next run.' });
    runs.tell('start', now);
    runs.tell('finish', now);
    runs.tell('mark', { ...now, run: 1 });
    runs.update(5);
    runs.tell('mark', now);
    runs.update(5);
    runs.tell('end', now);
    runs.update(20);
    runs.tell('end', first);
    globalThis.document = doc;
    assert.deepEqual(said, ['The Pipe, run 2 of 3', '88.4, 3rd', 'Press 2 for the next run.', '88.4, 3rd', '3rd of eight']);
  });
  test('the board writes only when there is something new', () => {
    let t = 0;
    const score = { combo: { on: false, raw: 0 }, flow: { times: 1 }, total: 1200, best: 800 };
    const event = { now: null, last: null };
    const board = makeBoard(score, event, { now: () => (t += 1000) });
    assert.equal(board.read().big, '1,200');
    const { turn } = board.read();
    board.read();
    assert.equal(board.read().turn, turn);
    event.now = { ...first };
    Object.assign(score.combo, { on: true, raw: 4500 });
    assert.equal(board.read().big, '4,500');
    score.flow.times = 5;
    assert.equal(board.read().big, '4,500 ×5', 'as on the screen: before flow, and what flow makes of it');
    assert.equal(board.read().title, 'The Pipe, run 1 of 3');
    event.now = now;
    assert.equal(board.read().big, '88.4');
    assert.match(board.read().rows[3].right, /90 {2}88/);
    event.now = null;
    event.last = now;
    board.tell('end');
    assert.equal(board.read().big, '3rd of eight');
    assert.equal(board.read().rows.filter((r) => r.you).length, 1);
    score.combo.on = false;
    t += 60000;
    assert.equal(board.read().big, '1,200', 'after a minute it is about points again');
  });
});

describe('The park on the map', () => {
  test('seven parts, and everything in the park belongs to one of them', () => {
    assert.equal(ZONES.length, 7);
    const places = gatherPark();
    for (const p of places) assert.ok(ZONES.some((z) => z.key === p.region), p.name);
    for (const z of ZONES) assert.ok(places.some((p) => p.region === z.key), `nothing in ${z.name}`);
  });
  test('a secret is on it only when it has been found', () => {
    const all = gatherPark(() => true).filter((p) => p.secret);
    assert.ok(all.length >= 4);
    assert.equal(gatherPark().filter((p) => p.secret).length, 0);
    assert.equal(gatherPark((key) => key === all[0].key).filter((p) => p.secret).length, 1);
  });
  test('whatever is not on one sheet is on the other', () => {
    const park = new Set(gatherPark().map((p) => p.key));
    for (const p of gather()) if (p.kind === 'extra') assert.ok(!inPark(p.X, p.Z) && !park.has(p.key), p.name);
  });
  test('it knows where you are', () => {
    assert.equal(whereAt(gx(1450), gz(3300)), 'pipes');
    assert.equal(whereAt(gx(1463), gz(3556)), 'lanes');
    assert.equal(whereAt(gx(620), gz(1930)), 'hollis');
    for (const p of gatherPark()) if (p.kind === 'extra' && !['stool', 'cellar', 'splashback', 'spaghetti', 'kindling', 'bigrun'].includes(p.key)) assert.equal(whereAt(gx(p.X), gz(p.Z)), p.region, `${p.name} is somewhere else when you stand there`);
    assert.equal(zoneOf('grinder', 0, 0).key, 'stairs');
  });
});

test('the radio knows what comes next, and leaves out what can’t be played', () => {
  const list = [{ name: 'a', playing: true }, { name: 'b', state: 'refused' }, { name: 'c', state: 'ready' }];
  assert.equal(after(list), 'c');
  assert.equal(after([list[0]]), '');
});
