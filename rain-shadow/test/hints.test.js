// The few words nobody asked for (p.7): "Button hints: none. If you are stuck for a minute, somebody says it once."

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHints } from '../src/ui/hints.js';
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
