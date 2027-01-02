// What the body does with the new things on the snow, measured on the screen and held against the twelve clips: a press, a
// slash, a squat, riding backward, and what somebody does who has just landed the run of the day.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from './yard.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { height } from '../src/sim/world.js';
import { makePose } from '../src/view/body/pose.js';

const DEG = 180 / Math.PI;
const between = (x, a, b, what) => assert.ok(x >= a && x <= b, `${what}: ${x.toFixed(2)}, and it should be ${a} to ${b}`);

/** The body sixty times a second. Heights in meters over the snow, angles in degrees. */
function film(o) {
  const shot = makeShot();
  const b = makePose();
  const list = [];
  let n = 0;
  let was = null;
  let jerk = 0;
  ride({
    speed: 13, seconds: 4, ...o,
    watch(s, t) {
      if (n++ % 4 !== 0) return;
      takeShot(shot, s);
      b.update(shot, n === 1 ? 0 : 1 / 60);
      const snow = height(s.base.x, s.base.z);
      const way = Math.hypot(s.v.x, s.v.z) || 1;
      const mid = { x: (b.feet[0].at.x + b.feet[1].at.x) / 2, z: (b.feet[0].at.z + b.feet[1].at.z) / 2 };
      const fists = b.arms.map((a) => a.fist.y - snow);
      const head = b.at.head.y - snow;
      const at = [b.at.head, b.at.hips, b.arms[0].fist, b.arms[1].fist].map((p) => [p.x - s.p.x, p.y - s.p.y, p.z - s.p.z]);
      if (was) jerk = Math.max(jerk, ...at.map((p, i) => Math.hypot(...p.map((v, k) => v - was[i][k])) * 60));
      was = at;
      list.push({
        t, hips: b.at.hips.y - snow, head, fists, high: Math.max(...fists) - head, low: Math.min(...fists),
        behind: ((mid.x - b.at.hips.x) * s.v.x + (mid.z - b.at.hips.z) * s.v.z) / way, // meters the hips are behind the boots
        tips: Math.asin(b.feet[0].ski.a.y) * DEG, // how far the front of the skis points up
        trunk: Math.acos(b.f.chest.u.y) * DEG, apart: Math.hypot(b.feet[0].at.x - b.feet[1].at.x, b.feet[0].at.z - b.feet[1].at.z),
      });
    },
  });
  return { at: (t) => list.reduce((a, p) => (Math.abs(p.t - t) < Math.abs(a.t - t) ? p : a)), list, jerk };
}
const both = (pad, y) => { pad.ly = pad.ry = y; };

test('up on the tails: tips 24 to 34 degrees up, hips half a meter over the snow and half a meter behind the boots', () => {
  const f = film({ hands: (pad, s, t) => { if (t > 0.3) both(pad, -1); } });
  for (const t of [1.2, 2, 3]) {
    const p = f.at(t);
    between(p.tips, 24, 34, 'tips');
    between(p.hips, 0.38, 0.56, 'hips');
    between(p.behind, 0.45, 0.68, 'behind the boots');
  }
});

test('up on the tips: the tails come up, the legs are long, the chest lies out over them', () => {
  const p = film({ hands: (pad, s, t) => { if (t > 0.3) both(pad, 1); } }).at(1.6);
  between(-p.tips, 13, 21, 'tails');
  between(-p.behind, 0.1, 0.4, 'hips ahead of the boots');
  assert.ok(p.hips > 1);
});

test('a slash begins low with one hand up at the helmet and ends wider', () => {
  const f = film({ speed: 15, hands: (pad, s, t) => { if (t > 0.3) Object.assign(pad, { lx: 0.71, ly: -0.71 }); } });
  const p = f.at(0.85);
  between(p.hips, 0.3, 0.55, 'hips');
  between(p.trunk, 0, 22, 'the trunk stays upright');
  assert.ok(p.high > 0, 'one hand is over the head');
  assert.ok(f.at(2).high < 0, 'and later it is not');
});

test('a hand on the snow: you sit down to it, and the head stays up', () => {
  const f = film({ speed: 14, hands: (pad, s, t) => { if (t > 0.3 && t < 2) Object.assign(pad, { lx: 0.7, rt: 1 }); } });
  for (const t of [0.8, 1.2, 1.6]) {
    assert.ok(f.at(t).low < 0.12, 'the glove is in the snow');
    assert.ok(f.at(t).head > 0.5, `the head is ${f.at(t).head.toFixed(2)} m up`);
  }
});

test('a long run-in: right down on the heels, trunk upright, and back in the crouch in time', () => {
  const f = film({ hands: (pad, s, t) => { if (t > 0.3) pad.lt = pad.rt = 0.9; } });
  between(f.at(0.8).hips, 0.45, 0.6, 'the crouch');
  const p = f.at(2.2);
  between(p.hips, 0.28, 0.42, 'the squat');
  between(p.trunk, 0, 15, 'the trunk');
});

test('backward: after a second nobody holds his arms out any more', () => {
  const f = film({ seconds: 5, hands: (pad, s, t) => { if (t > 0.2 && t < 0.5) pad.lb = 1; } });
  assert.ok(Math.max(...f.at(0.9).fists) > 1);
  assert.ok(Math.max(...f.at(3.5).fists) < 0.9, `hands ${f.at(3.5).fists}`);
  between(f.at(3.5).trunk, 5, 25, 'the trunk');
});

test('a big combination is yours: both hands at the helmet, and down again at once when you have to do something', () => {
  const f = film({ hands: (pad, s, t) => { if (t > 0.5 && t < 0.51) s.wonAt = s.time; if (t > 1.8) pad.lt = pad.rt = 0.9; } });
  const p = f.at(1.5);
  for (const fist of p.fists) between(fist - p.head, -0.15, 0.25, 'the fists, from the middle of the head');
  assert.ok(Math.max(...f.at(2.25).fists) < 0.9, 'a crouch takes them down');
  assert.ok(f.jerk < 11, `nothing flies there: ${f.jerk.toFixed(1)} m/s`);
});

test('after a big one a fist goes up, after a small one it does not', () => {
  const jump = (degrees) => film({
    place: 'pour', help: 'cruise', seconds: 12,
    hands(pad, s) {
      if (s.mode === 0 && !s.gone && s.lipIn < 1 && s.lipIn > 0.012) pad.lt = pad.rt = 0.95;
      if (degrees > 700 && s.mode === 0 && !s.gone && s.lipIn < 0.9) {
        pad.lb = 1;
        if (s.lipIn < 0.25) Object.assign(pad, { lx: -0.35, rx: -0.35, ly: -0.55, ry: -0.55 });
      }
      if (s.mode === 1) {
        s.gone = true;
        if (degrees > 700 && s.airTime > 0.25 && s.airTime < 1.1) pad.lt = pad.rt = 0.8;
        if (s.landIn < 0.2) pad.lt = pad.rt = 0.4;
      }
      s.down ??= 0;
      if (s.gone && s.mode === 0) s.down += 1 / 240;
    },
  });
  const up = (f) => {
    const touch = f.list.findLast((p) => p.hips > 1.6)?.t ?? 99;
    return f.list.filter((p) => p.t > touch + 0.9 && p.t < touch + 3 && p.high > 0.15).length;
  };
  assert.ok(up(jump(1080)) > 30, 'pictures with a fist over the head');
  assert.equal(up(jump(0)), 0);
});
