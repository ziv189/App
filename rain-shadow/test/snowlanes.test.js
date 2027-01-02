// What was put around the jumps only to be seen: it has to be there for every jump, fit it, and stay out of the way.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import * as W from '../src/sim/world.js';
import { shaping } from '../src/sim/land/mountain.js';
import { LANES, STRIP } from '../src/view/real/snowlanes.js';
import { makeMarks } from '../src/view/real/snowmarks.js';
import { aroundJump, jumps, makeWalls } from '../src/view/real/snowwalls.js';
import { drawWays } from '../src/view/real/snowways.js';

test('every jump but Pour has walls, and all of them together stay small', () => {
  const group = new THREE.Group();
  makeWalls(group).load();
  const many = group.children.reduce((sum, m) => sum + m.geometry.index.count / 3, 0);
  assert.ok(many > 30000 && many < 90000, `${many} triangles`);
  for (const m of group.children) assert.ok(m.geometry.boundingSphere.radius < 300, m.name); // and no hole in the numbers. Seven Courses is 500 m long
  for (const p of jumps()) for (const side of [-1, 1]) assert.ok(aroundJump(p, side).places.every((q) => Number.isFinite(q.top.y + q.foot.y)), p.name);
});

test('what stands beside Last Call stands beside the lane', () => {
  const group = new THREE.Group();
  makeMarks(group).load();
  const { way } = shaping.find((j) => j.name === 'under Last Call');
  const bulbs = group.children.find((m) => m.name === 'bulbs').geometry.attributes.bulb.array;
  for (let i = 0; i < bulbs.length; i += 3) {
    assert.ok(Math.abs(way.frame.t(bulbs[i], bulbs[i + 2])) > way.half + 1);
    assert.ok(bulbs[i + 1] - W.height(bulbs[i], bulbs[i + 2]) > 2.5, 'nobody reaches the lights');
  }
});

test('the strips with old tracks lie on their lanes and not on each other', () => {
  for (const l of LANES) {
    const long = Math.round((l.x0 - l.x1) / STRIP.long);
    assert.ok(l.col + long <= STRIP.picture[0], l.name);
    for (const o of LANES) if (o !== l && o.row === l.row && o.col >= l.col) assert.ok(o.col > l.col + long, `${l.name} and ${o.name}`);
    // The Roast lies behind the end of Last Call's strip, and has no picture of old tracks.
    for (const p of jumps()) if (Math.abs(p.lip.z - l.z) < 1 && p.name !== 'The Roast') assert.ok(p.lip.x < l.x0 - 20 && p.lip.x > l.x1, p.name);
  }
});

test('the picture of where the groomer went is small', async () => {
  const squares = await drawWays();
  assert.ok(squares > 200 && squares < 900, `${squares} squares`);
});
