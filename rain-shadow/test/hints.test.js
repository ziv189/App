// The few words nobody asked for (p.7): "Button hints: none. If you are stuck for a minute, somebody says it once."

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHints } from '../src/ui/hints.js';
import { pieces } from '../src/sim/world.js';
import { over, under } from './coach.js';

/** Plays a list of [seconds, speed, event] to the hints and returns what they said, and when. */
function told(script, using = 'pad') {
  const skier = { speed: 0, mode: 0, lipIn: Infinity, p: { x: -400, z: 0 }, marker: { x: -285, z: 0 } };
  const hints = makeHints(skier, { using });
  const said = [];
  let now = 0;
  for (const [seconds, speed, ...event] of script) {
    if (event.length > 0) hints.tell(...event);
    skier.speed = speed;
    for (const end = now + seconds; now < end; now += 0.1) {
      const line = hints.text(0.1);
      if (line) said.push([now, line]);
    }
  }
  return said;
}

describe('The few words', () => {
  test('the key that takes you back is said once, in the words of whatever is in your hands', () => {
    const run = [[6, 9], [20, 8, 'land', 1, 'clean', 'Straight air'], [20, 8, 'land', 1, 'clean', 'Straight air']];
    const pad = told(run);
    assert.equal(pad.length, 1);
    assert.match(pad[0][1], /D-pad down/);
    under(pad[0][0], 15, 'seconds until it is said');
    assert.match(told(run, 'keys')[0][1], /Press 2/);
  });

  test('also when the first run was a fall: that brings you back by itself and teaches nobody the key', () => {
    const said = told([[6, 9], [1, 0, 'fall', 5, 'tilt'], [8, 9, 'back', 0], [20, 8, 'land', 1, 'clean', 'Straight air']]);
    assert.equal(said.length, 1);
    assert.match(said[0][1], /back to your marker/);
  });

  test('never to somebody who has found it already', () => {
    assert.deepEqual(told([[6, 9], [3, 8, 'land', 1, 'clean', 'Straight air'], [8, 9, 'back', 0], [40, 8, 'land', 1, 'clean', 'Straight air']]), []);
  });

  test('stuck for a minute, and it is said again', () => {
    const said = told([[6, 9], [8, 8, 'land', 1, 'clean', 'Straight air'], [130, 0]]);
    assert.equal(said.length, 3);
    over(said[1][0] - said[0][0], 55, 'seconds between the lines');
    assert.match(said[2][1], /back to your marker/);
  });
});

describe('Lessons', () => {
  /** Rolls west toward Pour's lip and tells what is said on the way, and what has been learned. */
  function toward(known = []) {
    const lip = pieces.find((p) => p.name === 'Pour').lip.x;
    const skier = { speed: 12, mode: 0, lipIn: Infinity, p: { x: lip + 90, z: 0 }, v: { x: -12, y: 0, z: 0 }, marker: { x: 0, z: 0 } };
    const set = new Set(known);
    const hints = makeHints(skier, { using: 'keys' }, { known: set });
    const said = [];
    for (let t = 0; t < 6; t += 1 / 60) {
      skier.p.x -= 12 / 60;
      const line = hints.text(1 / 60);
      if (line) said.push([(skier.p.x - lip) / 12, line]);
    }
    return { said, set };
  }

  test('the pop is taught with time to read it and to do it', () => {
    const { said } = toward();
    assert.equal(said.length, 1);
    assert.match(said[0][1], /Hold Space/);
    over(said[0][0], 1.6, 'seconds before the lip');
    under(said[0][0], 5.6, 'seconds before the lip');
  });

  test('then the spin, the grab and the flip, one for every jump, and then nothing more', () => {
    assert.match((toward(['pop'])).said[0][1], /spin/);
    assert.match((toward(['pop', 'spin'])).said[0][1], /grab/);
    assert.match((toward(['pop', 'spin', 'grab'])).said[0][1], /backflip/);
    assert.deepEqual((toward(['pop', 'spin', 'grab', 'flip', 'rail'])).said, []);
  });

  test('flow is taught before it is there, and that it piles up once you are on the first level', () => {
    const before = ['pop', 'spin', 'grab', 'flip', 'rail', 'links', 'press'];
    const skier = { speed: 9, time: 0, mode: 0, lipIn: Infinity, p: { x: -500, z: -1500 }, v: { x: -9, y: 0, z: 0 }, marker: { x: 0, z: 0 }, pressed: 0 };
    const score = { combo: { on: true, raw: 2000, left: 1 }, flow: { on: false, level: 0, next: 50000, began: -9 } };
    const hints = makeHints(skier, { using: 'keys' }, { score, known: new Set(before) });
    const said = (seconds) => {
      let all = '';
      for (let t = 0; t < seconds; t += 0.1) {
        skier.time += 0.1;
        all += hints.text(0.1);
      }
      return all;
    };
    assert.equal(said(10), '', 'far from it, nobody talks about it');
    score.combo.raw = 12000;
    assert.match(said(10), /gray line/);
    Object.assign(score.flow, { on: true, level: 1, next: 150000, began: skier.time });
    assert.equal(said(2), '');
    assert.match(said(10), /^Now the blue line[^.]*\. Next is five times\.$/);
    assert.equal(said(30), '', 'and once');
  });

  test('nobody is taught what they have done by themselves', () => {
    const known = new Set();
    const skier = { speed: 9, mode: 0, lipIn: Infinity, p: { x: -400, z: 0 }, marker: { x: 0, z: 0 }, last: { degrees: 360 }, flight: { dipsSeen: 1 } };
    const hints = makeHints(skier, { using: 'keys' }, { known });
    hints.tell('pop', 0.9, 0.02);
    hints.tell('grab');
    hints.tell('rail');
    hints.tell('land', 1, 'clean', 'Cork 360');
    assert.deepEqual([...known].sort(), ['flip', 'grab', 'pop', 'rail', 'spin']);
  });
});
