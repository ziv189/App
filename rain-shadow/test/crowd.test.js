// The people at the Bake-Off: when they cheer, when they hold their breath, where they sit, and what they sound like.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCheer, worthCheering } from '../src/sim/cheer.js';
import { gx, gz } from '../src/sim/land/map.js';
import { AIR, GROUND } from '../src/sim/legs.js';
import { makeRandom } from '../src/sim/random.js';
import * as W from '../src/sim/world.js';
import { pieces } from '../src/sim/land/pieces.js';
import { posts } from '../src/sim/land/things.js';
import { seat, SEATS } from '../src/view/things/crowd.js';
import { stand } from '../src/view/things/pile.js';
import { makeCrowd } from '../src/audio/crowd.js';
import { makeDrawings } from '../src/audio/drawings.js';
import { makeRig } from '../src/audio/rig.js';
import * as Voices from '../src/audio/voices.js';
import { Ears } from './ears.js';

const at = (X, Z, more = {}) => ({ p: { x: gx(X), y: 0, z: gz(Z) }, v: { y: 0 }, mode: GROUND, airTime: 0, ...more });
const run = (cheer, seconds) => { for (let i = 0; i < seconds * 60; i++) cheer.step(1 / 60); };

test('the more points, the more of them get up, and after a while they sit down again', () => {
  const cheer = makeCheer(at(1180, 3288));
  const said = [];
  cheer.on = (what, much) => said.push([what, much]);
  run(cheer, 1);
  assert.equal(cheer.close, 1);
  const quiet = cheer.level;
  cheer.tell('scored', { points: 100 });
  const few = cheer.level;
  cheer.tell('scored', { points: 4000 });
  const many = cheer.level;
  cheer.tell('bank', { points: 300000 });
  assert.ok(quiet < few + 0.01 && few < many && many < cheer.level && cheer.level <= 1, `${quiet} ${few} ${many} ${cheer.level}`);
  assert.deepEqual(said.map((s) => s[0]), ['cheer', 'cheer', 'bells']);
  run(cheer, 20);
  assert.ok(cheer.level < quiet + 0.05);
  assert.ok(worthCheering(0) === 0 && worthCheering(1e7) === 1);
});

test('in a long flight nobody breathes, and the landing is louder for it', () => {
  const s = at(1240, 3274, { mode: AIR, airTime: 0.4 });
  const cheer = makeCheer(s);
  run(cheer, 0.5);
  assert.ok(cheer.hush < 0.01);
  s.airTime = 1.6;
  run(cheer, 1);
  assert.ok(cheer.hush > 0.9);
  cheer.tell('scored', { points: 1000 });
  const held = cheer.level;
  s.mode = GROUND;
  run(cheer, 0.5);
  assert.ok(cheer.hush < 0.05);
  const plain = makeCheer(at(1240, 3274));
  run(plain, 0.1);
  plain.tell('scored', { points: 1000 });
  assert.ok(held > plain.level);
});

test('far away nobody sees you, and nobody is heard', () => {
  const cheer = makeCheer(at(2140, 3240));
  let said = 0;
  cheer.on = () => said++;
  run(cheer, 1);
  cheer.tell('scored', { points: 100000 });
  cheer.tell('lost');
  assert.equal(said, 0);
  assert.equal(cheer.close, 0);
});

test('people stand on the planks of the stands, not in them and not over them', () => {
  const stands = pieces.filter((p) => p.name === 'a stand');
  assert.equal(stands.length, 4);
  for (const p of stands) {
    const { frame: f } = p;
    const o = stand(f.x, p.y - 3.4, f.z, (Math.atan2(f.fx, -f.fz) * 180) / Math.PI);
    const people = seat(o, 90, 5);
    assert.equal(people.length, 90);
    for (const q of people) {
      assert.ok(Math.abs(f.s(q.x, q.z)) < 4.5 && Math.abs(f.t(q.x, q.z)) < 12.5);
      assert.ok(Math.abs(q.y - p.roof(f.s(q.x, q.z), 0)) < 0.45, `${q.y} on ${p.roof(f.s(q.x, q.z), 0)}`);
    }
    const spots = new Set(people.map((q) => `${Math.round(q.x * 3)},${Math.round(q.z * 3)}`));
    assert.ok(spots.size > 85, 'nobody stands inside of somebody else');
  }
  assert.ok(SEATS.rows === 7);
});

test('the coffee pot stands where nobody skis: 9 m from the table and off every landing', () => {
  const pot = posts.find((p) => p.name === 'the coffee pot');
  assert.ok(pot.z + 3240 < 3740 - 17 - 3.1 - 5);
  assert.ok(W.height(pot.x, pot.z) < W.height(gx(1722), gz(3690)), 'below the bank behind it');
});

test('voices out of nothing but pulses and noise: loops without a seam, and nothing broken', () => {
  for (const name of ['murmur', 'roar', 'claps', 'ooh', 'bell']) {
    const made = Voices[name](makeRandom(9));
    for (const x of Array.isArray(made) ? made : [made]) {
      assert.ok(x.every(Number.isFinite), name);
      const most = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
      assert.ok(most > 0.5 && most < 5, `${name}: ${most}`);
    }
  }
});

test('the sound of the crowd: loud in the stadium, soft beside the pipe, silent at the top, and quiet while somebody flies', () => {
  const ctx = new Ears();
  const drawings = makeDrawings(false);
  const s = { ...at(1180, 3288), r: { x: 0, y: 0, z: 1 } };
  const cheer = makeCheer(s);
  const crowd = makeCrowd(ctx, drawings, makeRig(ctx, drawings, makeRandom(3)), cheer, makeRandom(4));
  const { talk, voices, gloves } = crowd.parts;
  const loud = (points) => {
    run(cheer, 1);
    if (points) cheer.tell('scored', { points });
    crowd.update(s, 1 / 60, ctx.currentTime);
    return talk.loud.at + voices.loud.at + gloves.loud.at;
  };
  const talks = loud(0);
  assert.ok(talks > 0 && voices.loud.at === 0);
  const here = loud(30000);
  run(cheer, 30);
  Object.assign(s, at(1322, 3288));
  const pipe = loud(30000);
  run(cheer, 30);
  Object.assign(s, { mode: AIR, airTime: 2 });
  const flying = loud(0);
  Object.assign(s, at(1700, 3288));
  const top = loud(30000);
  assert.ok(here > talks * 2 && here > pipe * 1.5 && pipe > flying * 3 && top === 0, `${talks} ${here} ${pipe} ${flying} ${top}`);
  Object.assign(s, at(1180, 3288));
  for (const [what, much] of [['cheer', 1], ['bells', 1], ['ooh', 0.7]]) crowd.shout(what, much, ctx.currentTime);
  for (let i = 0; i < 200; i++) {
    cheer.step(1 / 60);
    crowd.update(s, 1 / 60, ctx.currentTime);
  }
});
