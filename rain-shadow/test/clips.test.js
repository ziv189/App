// What the nine later clips showed: over one hand on flat snow, and leaving the lip long before folding into the
// speed. The numbers were measured in the clips, frame by frame, before any of this was built.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, checkWords, GROUND, HELPS, near, over, ride, rolling, round, startAt, under } from './coach.js';
import { meadow } from './meadow.js';
import { height, POUR, SHIFT } from '../src/sim/world.js';

/** Where the head points. */
const up = ({ x, y, z, w }) => ({ x: 2 * (x * y - w * z), z: 2 * (y * z + w * x) });

/** Rolls along, drags the hand on that side, and taps Push. */
function handPlant({ x = meadow().x, z = meadow().z, help = 'session', side = -1, speed = 9, drag = true, push = true, switched = false } = {}) {
  let top = 0;
  let lies = 0; // how far over the body lies to the left a tenth of a second later, 1 is flat
  let off = NaN;
  let down = NaN;
  const r = ride({
    help,
    seconds: 4,
    setup: (s) => startAt(s, { x, z, speed, switched }),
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
        if (t < off + 0.15) lies = (up(s.q).x * s.v.z - up(s.q).z * s.v.x) / Math.hypot(s.v.x, s.v.z);
      } else if (!Number.isNaN(off) && Number.isNaN(down)) down = t;
    },
  });
  return { r, top, lies, air: down - off, name: r.heard('land').find((e) => e.b)?.c ?? '', plants: r.heard('plant') };
}

describe('Over one hand', () => {
  test('drag a hand, tap Push, and you go over the top of that arm: both sides, every level, snow and sand', () => {
    for (const [where, x, z] of [['the meadow', meadow().x, meadow().z], ['the flat behind the dune', SHIFT.toeX - 14, SHIFT.z]]) {
      for (const help of HELPS) {
        for (const side of [-1, 1]) {
          const label = `${where}, ${help}, ${side < 0 ? 'left' : 'right'} hand`;
          const { r, top, air, name, plants } = handPlant({ x, z, help, side, speed: 12.5 });
          assert.ok(!r.fell, `${label}: ${r.s.why}`);
          assert.equal(name, 'Hand plant', label);
          assert.equal(plants[0]?.a, side, `${label}: the hand that carries`);
          near(air, 0.87, 0.08, `${label}: seconds with the skis off the snow`); // 0.97 in both clips, where the snow falls away
          near(top, 1.08, 0.06, `${label}: how high the middle of the body gets, m`);
        }
      }
    }
  });

  test('p.44 riding backward your other hand hangs on that side, and you go over it the same way', () => {
    for (const help of HELPS) {
      for (const side of [-1, 1]) {
        const label = `${help}, ${side < 0 ? 'left' : 'right'} trigger`;
        const ahead = handPlant({ help, side, speed: 12 });
        const back = handPlant({ help, side, speed: 12, switched: true });
        assert.ok(!back.r.fell, `${label}: ${back.r.s.why}`);
        assert.equal(back.name, 'Switch hand plant', label);
        assert.equal(back.plants[0]?.a, -side, `${label}: the hand that carries`);
        assert.ok(back.r.s.switched && !ahead.r.s.switched, `${label}: you come down the way you went up`);
        over(-side * ahead.lies, 0.75, `${label}: how flat you lie over that side, riding forward`);
        over(-side * back.lies, 0.75, `${label}: and riding backward`);
      }
    }
  });

  test('p.45 with help on it always ends well. On Both Feet, sticks you never let go of turn your feet aside', () => {
    for (const help of HELPS) {
      for (const until of [1.7, 9]) { // let go over the top, or never
        const r = ride({
          help,
          seconds: 2.6,
          setup: (s) => startAt(s, { ...meadow(), speed: 11 }),
          player: (pad, t) => {
            if (t < 0.2 || t > until) return;
            pad.lx = pad.rx = -0.9;
            pad.lt = 1;
            if (t > 1 && t < 1.1) pad.push = 1;
          },
        });
        assert.equal(r.heard('plant').length, 1, `${help}: no hand plant`);
        if (until < 9 || help !== 'feet') assert.ok(!r.heard('fall').length, `${help}, ${until < 9 ? 'let go in time' : 'holding on'}: ${r.s.why}`);
        else assert.match(r.s.why, /feet|degrees/i, 'Both Feet, holding on: nothing happened');
      }
    }
  });

  test('no arm climbs the cut walls of the jump: beside them a hand plant is never a catapult', (t) => {
    let most = 0;
    let plants = 0;
    for (const x of [-334, -330, -326, -322]) {
      for (const side of [-1, 1]) {
        for (const [turn, speed] of [[0, 13], [0.12, 13], [0.25, 10]]) {
          const r = ride({
            help: 'session',
            seconds: 3,
            setup: (s) => startAt(s, { x, z: 9 * side, speed, way: [-Math.cos(turn), -side * Math.sin(turn)] }),
            player: (pad, now, s) => {
              if (s.mode !== GROUND || now > 1) return;
              pad.lx = pad.rx = 0.9 * side;
              pad[side < 0 ? 'lt' : 'rt'] = 1;
              if (now > 0.3 && now < 0.4) pad.push = 1;
            },
            watch: (s) => {
              if (s.mode === AIR && s.flight.hand) most = Math.max(most, s.p.y - height(s.p.x, s.p.z));
            },
          });
          plants += r.heard('plant').length;
        }
      }
    }
    t.diagnostic(`${plants} hand plants, the highest ${round(most)} m over the snow`);
    over(plants, 8, 'hand plants beside the jump');
    under(most, 2, 'meters over the snow'); // 97 before the hand let go of a wall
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

describe('Back to your marker in the middle of something', () => {
  test('p.44 nothing of a hand plant or a trip flip is left in the next jump', () => {
    for (const [what, where, hands] of [
      ['a hand plant', { x: -300, z: 4, speed: 12 }, (pad, t) => {
        pad.lx = pad.rx = -0.9;
        pad.lt = 1;
        if (t > 0.5 && t < 0.6) pad.push = 1;
      }],
      ['a trip flip', { x: SHIFT.x - 30, z: SHIFT.z, speed: 8 }, (pad) => {
        pad.ly = pad.ry = 1;
      }],
    ]) {
      let back = NaN;
      const r = ride({
        help: 'feet',
        seconds: 12,
        setup: (s) => startAt(s, where),
        player: (pad, t, s) => {
          if (Number.isNaN(back)) {
            hands(pad, t);
            if (s.mode === AIR && s.airTime > 0.3) {
              back = t;
              s.goTo('pour', true);
            }
          } else if (s.mode === GROUND && s.lipIn < 1 && s.lipIn > 0.012) pad.lt = pad.rt = 1;
        },
        until: (s, t) => t > back + 1 && s.mode === GROUND && s.last.name !== '' && s.time - s.landedAt < 0.5 && s.landedAt > back + 1,
      });
      assert.ok(back > 0, `${what} never left the snow`);
      const after = r.told.filter((e) => e.t > back + 0.05);
      assert.equal(after.filter((e) => e.type === 'plant').length, 0, `${what}: a hand on the snow at the next lip`);
      const land = after.find((e) => e.type === 'land' && e.c);
      assert.equal(land?.c, 'Straight air', `${what}, and then a jump with nothing in it`);
    }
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
