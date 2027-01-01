// What the nine later clips showed: over one hand on flat snow, and leaving the lip long before folding into the
// speed. The numbers were measured in the clips, frame by frame, before any of this was built.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, checkWords, GROUND, HELPS, near, over, ride, rolling, round, startAt, under } from './coach.js';
import { height, POUR, SHIFT } from '../src/sim/world.js';

/** Rolls along, drags the hand on that side, and taps Push. */
function handPlant({ x = -480, z = 0, help = 'session', side = -1, speed = 9, drag = true, push = true } = {}) {
  let top = 0;
  let off = NaN;
  let down = NaN;
  const r = ride({
    help,
    seconds: 4,
    setup: (s) => startAt(s, { x, z, speed }),
    player: (pad, t) => {
      if (t < 0.2 || t > 1.6) return;
      if (drag) {
        pad.lx = pad.rx = 0.9 * side;
        pad[side < 0 ? 'lt' : 'rt'] = 1;
      }
      if (push && t > 1 && t < 1.1) pad.push = 1;
    },
    watch: (s, t) => {
      if (s.mode === AIR) {
        if (Number.isNaN(off)) off = t;
        top = Math.max(top, s.p.y - height(s.p.x, s.p.z));
      } else if (!Number.isNaN(off) && Number.isNaN(down)) down = t;
    },
  });
  return { r, top, air: down - off, name: r.heard('land').find((e) => e.b)?.c ?? '', plants: r.heard('plant') };
}

describe('Over one hand', () => {
  test('drag a hand, tap Push, and you go over the top of that arm: both sides, every level, snow and sand', (t) => {
    for (const [where, x, z] of [['the run-out', -480, 0], ['the flat behind the dune', SHIFT.toeX - 14, SHIFT.z]]) {
      for (const help of HELPS) {
        for (const side of [-1, 1]) {
          const label = `${where}, ${help}, ${side < 0 ? 'left' : 'right'} hand`;
          const { r, top, air, name, plants } = handPlant({ x, z, help, side, speed: 12.5 });
          assert.ok(!r.fell, `${label}: ${r.s.why}`);
          assert.equal(name, 'Hand plant', label);
          assert.equal(plants[0]?.a, side, `${label}: the hand that carries`);
          near(air, 0.95, 0.1, `${label}: seconds with the skis off the snow`); // 0.97 in both clips
          near(top, 1.06, 0.06, `${label}: how high the middle of the body gets, m`);
        }
      }
    }
    t.diagnostic('0.97 s in the clips');
  });

  test('without a hand on the snow a push is a push, and near a lip nothing gets in the way of the jump', () => {
    const plain = handPlant({ drag: false });
    assert.equal(plain.plants.length, 0);
    assert.equal(plain.r.heard('push').length, 1);
    const r = ride({
      help: 'session',
      seconds: 3,
      setup: (s) => startAt(s, { x: POUR.lipX + 12, speed: 13 }),
      player: (pad, t) => {
        pad.lx = -0.6;
        pad.lt = 1;
        if (t > 0.35 && t < 0.45) pad.push = 1;
      },
    });
    assert.equal(r.heard('plant').length, 0, 'a hand plant on the last meters of the ramp');
  });
});

describe('Long at the lip', () => {
  test('p.12 "stretch, fold, stretch": a flip and a cork begin slowly, whatever you do after', (t) => {
    for (const [name, lean, wind] of [['back flip', [0, -1], 0], ['cork', [-0.3, -0.5], 0.9]]) {
      let off = NaN;
      let last = 0;
      let turnedAt = 0;
      const speeds = [];
      ride({
        help: 'feet',
        seconds: 4,
        setup: (s) => startAt(s, rolling('pour', 1.6)),
        player: (pad, now, s) => {
          if (s.mode !== GROUND || s.lipIn > 1) return;
          if (s.lipIn > 0.012) pad.lt = pad.rt = 1;
          if (wind && s.lipIn < wind) pad.lb = 1;
          if (s.lipIn < 0.25) {
            pad.lx = pad.rx = lean[0];
            pad.ly = pad.ry = lean[1];
          }
        },
        watch: (s, now) => {
          if (s.mode !== AIR || s.flight.lands < 1) return;
          if (Number.isNaN(off)) off = now;
          const since = now - off;
          if (since >= last + 0.1 && speeds.length < 6) {
            speeds.push((s.flight.dips - turnedAt) / (since - last));
            turnedAt = s.flight.dips;
            last = since;
          }
        },
      });
      t.diagnostic(`${name}: ${speeds.map((v) => round(v, 0)).join(', ')} degrees a second, a tenth of a second at a time`);
      under(speeds[0], 260, `${name}: degrees a second right after the lip`);
      over(Math.max(...speeds.slice(2)), speeds[0] * 1.15, `${name}: and faster once it has folded`);
    }
  });
});

test('p.58 and p.68 every name and every reason heard here is whole', checkWords);
