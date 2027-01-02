// In flow the camera steps out to the side on a long jump, so that you see who stays behind (src/view/flow). It may not lose you for
// that, nor the place where you come down, nor fly into the snow or a tree. On every jump of the lines in the park.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { fitLens, makeGlide } from '../src/view/glide.js';
import { WIDER } from '../src/view/flow/flow.js';
import { height, treeAt } from '../src/sim/world.js';
import { inPicture, hidden, triple } from './lens.js';

const LINES = { pour: 9, starters: 20, mains: 17, flambe: 24, potluck: 28 };

/** Every jump over a second: how near the lens comes to things, and from when on the landing is in the picture. */
function film(place, seconds, level, steady) {
  const camera = { fov: 60, aspect: 1, position: triple(), rotation: triple(), updateMatrixWorld() {}, updateProjectionMatrix() {} };
  fitLens(camera, 1600, 1000);
  if (!steady) camera.fov = (Math.atan(Math.tan((camera.fov * Math.PI) / 360) * (1 + WIDER[level])) * 360) / Math.PI;
  const glide = makeGlide(camera);
  glide.steady = steady;
  const shot = makeShot();
  const jumps = [];
  let jump = null;
  let step = 0;
  ride({
    place, seconds, pop: true, help: 'session',
    hands(pad, s) {
      s.rush = 0.5 + level / 2;
      glide.flow = 1;
      if (step++ % 4) return;
      takeShot(shot, s);
      const spot = s.mode === 1 ? s.flight.spot : null;
      glide.update(shot, spot, 1 / 60);
      if (s.mode !== 1) {
        if (jump && jump.air > 1) jumps.push(jump);
        jump = null;
        return;
      }
      jump ??= { air: 0, out: 0, low: 9, aside: 0, seen: 0, lost: 0, tree: false, hid: 0, pan: 0, yaw: null };
      jump.air = s.airTime;
      const you = inPicture(camera, s.p);
      const { x, y, z } = camera.position;
      jump.out = Math.max(jump.out, Math.abs(you.x - 0.5), Math.abs(you.y - 0.5));
      jump.low = Math.min(jump.low, y - height(x, z));
      const l = Math.hypot(s.v.x, s.v.z);
      jump.aside = Math.max(jump.aside, Math.abs((x - s.p.x) * s.v.z - (z - s.p.z) * s.v.x) / l);
      const tree = treeAt(x, z, 0.4);
      if (tree && y < tree.y + tree.height * 0.9) jump.tree = true;
      if (hidden(camera, s.p)) jump.hid++;
      if (jump.yaw !== null) jump.pan = Math.max(jump.pan, Math.abs(camera.rotation.y - jump.yaw) * 60 * 57.3 % 20000);
      jump.yaw = camera.rotation.y;
      const at = spot && inPicture(camera, { x: spot.x, y: spot.y - 0.5, z: spot.z });
      const sees = at && at.ahead > 0 && at.x > 0.02 && at.x < 0.98 && at.y > 0 && at.y < 0.99 && !hidden(camera, { x: spot.x, y: spot.y - 0.5, z: spot.z });
      if (sees) jump.seen = Math.max(jump.seen, s.landIn);
      else if (jump.seen > 0 && s.landIn > 0.05) jump.lost++;
    },
  });
  return jumps;
}

for (const level of [1, 2, 3, 4]) for (const place in LINES) {
  test(`${place}, in flow, level ${level}: you, the landing and nothing in the way`, (t) => {
    for (const steady of [false, true]) {
      const jumps = film(place, LINES[place], level, steady);
      assert.ok(jumps.length > 0, 'there are jumps');
      for (const j of jumps) {
        t.diagnostic(`${steady ? 'steady, ' : ''}${j.air.toFixed(2)} s in the air, ${j.aside.toFixed(1)} m aside, landing in sight from ${j.seen.toFixed(2)} s before, you ${(j.out * 100).toFixed(0)}% from the middle, turning ${j.pan.toFixed(0)} degrees a second, ${j.low.toFixed(1)} m over the snow${j.lost ? `, lost ${j.lost} times` : ''}${j.hid ? `, hidden ${j.hid}` : ''}`);
        assert.ok(j.out < 0.2, 'you stay near the middle');
        assert.ok(j.low > 0.3, 'over the snow');
        assert.equal(j.tree, false, 'not in a tree');
        assert.equal(j.hid, 0, 'nothing between you and the lens');
        assert.ok(j.seen > (steady ? 0.45 : 0.5), `the landing is in the picture half a second before: ${j.seen.toFixed(2)}`);
        if (steady) assert.ok(j.aside < 1.5, 'steady: it stays behind you');
      }
      if (!steady) assert.ok(jumps.filter((j) => j.air > 1.8).every((j) => j.aside > 3), 'on a long jump it steps aside');
    }
  });
}
