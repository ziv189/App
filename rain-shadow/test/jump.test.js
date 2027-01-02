// The jump, the dune and the pop: do the two spots do what the bible says, and does it matter when you let go?

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AIR, checkWords, DEG, GROUND, HELPS, hit, HZ, KMH, len, LIMIT, LIMITS, list, near, normalAt, over, PLACES, ride,
  rolling, round, runs, startAt, under,
} from './coach.js';
import { height, POUR, SHIFT } from '../src/sim/world.js';
import { meadow } from './meadow.js';

describe('The two spots', () => {
  test('p.47 Pour is a 22 m gap off a 31 degree lip', (t) => {
    const gap = POUR.lipX - POUR.knuckleX;
    let steepest = 0;
    for (let x = POUR.lipX + 6; x > POUR.lipX + 0.1; x -= 0.05) {
      steepest = Math.max(steepest, Math.atan((height(x - 0.05, 0) - height(x, 0)) / 0.05) * DEG);
    }
    t.diagnostic(`gap ${round(gap)} m, lip ${round(steepest, 1)} degrees`);
    near(gap, 22, 0.5, 'gap');
    near(steepest, 31, 1, 'lip angle');
  });

  test('p.42 and p.49 Short Shift is a 25 m dune and nowhere steeper than dry sand can stand (34 degrees)', (t) => {
    let top = -Infinity;
    let steepest = 0;
    for (let x = SHIFT.toeX - 5; x < SHIFT.x + 25; x += 0.25) {
      for (let z = SHIFT.z - 10; z <= SHIFT.z + 10; z += 2) {
        top = Math.max(top, height(x, z));
        steepest = Math.max(steepest, Math.acos(normalAt(x, z).y) * DEG);
      }
    }
    const tall = top - height(SHIFT.toeX - 20, SHIFT.z);
    t.diagnostic(`${round(tall, 1)} m tall, steepest ${round(steepest, 1)} degrees`);
    near(tall, 25, 1.5, 'height of the dune');
    under(steepest, 35, 'steepest dry sand');
  });

  test('p.42 and p.47 one push from the gate is enough: about 52 km/h at the lip of Pour', (t) => {
    for (const crouchAt of [3, 5, 6.5, 99]) {
      const seen = { speed: 0 };
      const r = ride({
        seconds: 14,
        player: (pad, now) => {
          if (now > 0.2 && now < 0.3) pad.push = 1;
          if (now > crouchAt) pad.lt = pad.rt = 1;
        },
        watch: (s) => {
          if (!seen.speed && s.mode === AIR) seen.speed = len(s.v) * KMH;
        },
        until: () => seen.speed > 0,
      });
      t.diagnostic(`crouching from ${crouchAt} s: ${round(seen.speed, 1)} km/h`);
      assert.equal(r.heard('push').length, 1);
      near(seen.speed, 52, crouchAt > 9 ? 4 : 2, `speed at the lip, crouching from ${crouchAt} s`);
    }
  });

  test('p.36 hammering Push at the gate does not throw you past the landing', (t) => {
    for (const place of PLACES) {
      for (const limit of LIMITS) {
        const speeds = [];
        for (const pushes of [1, 4, 10]) {
          const lipX = place === 'pour' ? POUR.lipX : SHIFT.brinkX;
          let speed = 0;
          const r = ride({
            place,
            limit,
            help: 'cruise',
            seconds: 14,
            player: (pad, now, s) => {
              if (now > 0.2 && now < 0.2 + pushes * 0.4 && (now - 0.2) % 0.4 < 0.1) pad.push = 1;
              const ahead = (s.base.x - lipX) / Math.max(0.5, -s.v.x); // seconds to the lip, by eye
              if (ahead > 0 && ahead < 1.5) pad.lt = pad.rt = 1;
            },
            watch: (s) => {
              if (!speed && s.mode === AIR) speed = len(s.v) * KMH;
            },
          });
          speeds.push(round(speed, 0));
          assert.equal(r.heard('fall').length, 0, `${place}, ${limit}, ${pushes} pushes: ${r.s.why}`);
        }
        t.diagnostic(`${place}, ${limit}: ${speeds.join(', ')} km/h just after the lip with 1, 4 and 10 pushes`);
      }
    }
  });

  test('p.45 and p.73 beginners start on Cruise: one push, hands off, and you ride away from a small air', () => {
    for (const place of PLACES) {
      for (const limit of LIMITS) {
        let air = 0;
        const r = ride({
          place,
          limit,
          help: 'cruise',
          seconds: 16,
          player: (pad, now) => {
            if (now > 0.2 && now < 0.3) pad.push = 1;
          },
          watch: (s) => {
            if (s.mode === AIR) air += 1 / HZ;
          },
        });
        assert.equal(r.heard('fall').length, 0, `${place}, ${limit}: hands off and you crash: ${r.s.why}`);
        over(air, place === 'pour' ? 1.4 : 0.35, `${place}, ${limit}: air with hands off`);
      }
    }
  });

  test('p.44 never letting go of the crouch costs you the pop, not a crash', () => {
    for (const place of PLACES) {
      const held = hit({ place, letGo: 9, knees: 0 });
      const popped = hit({ place });
      assert.ok(!held.fell, `${place}: crashed: ${held.why}`);
      over(popped.air - held.air, 0.1, `${place}: seconds of air a pop is worth`);
    }
  });
});

describe('The pop', () => {
  test('p.47 air on Pour: 2.22 seconds on Real', (t) => {
    const r = hit();
    t.diagnostic(`${round(r.air, 3)} s at ${round(r.speed, 1)} km/h`);
    near(r.air, 2.22, 0.1, 'air on Real');
  });

  test('p.47 the biggest spin that fits on Pour stays 1800 / 2340 / 3240 (seconds x top spin + 180)', (t) => {
    const table = { real: [2.22, 1800], pushed: [2.6, 2340], unreal: [3.23, 3240] };
    const wrong = [];
    for (const limit of LIMITS) {
      const { air } = hit({ limit });
      const fits = Math.floor((air * LIMIT[limit].spin + 180) / 180) * 180;
      const [seconds, biggest] = table[limit];
      t.diagnostic(`${limit}: ${round(air, 3)} s (bible ${seconds}), room for a ${fits} (bible ${biggest})`);
      if (fits !== biggest) wrong.push(`${limit}: ${round(air, 3)} s fits a ${fits}, not a ${biggest}`);
    }
    assert.deepEqual(wrong, []);
  });

  test('p.46 the legs push you off at 1.5 / 3 / 5.5 meters a second', (t) => {
    for (const limit of LIMITS) {
      const speeds = [0, 9].map((letGo) => {
        let v = null;
        hit({ limit, letGo, knees: 0, gust: (s, now) => (v ??= now > 0.3 ? { ...s.v } : null) });
        return v;
      });
      const kick = Math.hypot(speeds[0].x - speeds[1].x, speeds[0].y - speeds[1].y, speeds[0].z - speeds[1].z);
      t.diagnostic(`${limit}: ${round(kick)} m/s`);
      near(kick, LIMIT[limit].pop, 0.1 * LIMIT[limit].pop, `${limit} pop`);
    }
  });

  // One sweep, shared by the next four tests: let go of the crouch from 0.35 s early to 0.35 s late.
  const errors = list(-84, 84, 1).map((n) => n / HZ);
  const sweeps = new Map();
  const sweep = (limit) => {
    if (!sweeps.has(limit)) {
      const none = hit({ close: true, limit, letGo: 9, knees: 0, after: 0 });
      const best = hit({ close: true, limit, after: 0 });
      const every = limit === 'real' ? 1 : 3;
      const tried = errors.filter((_, i) => i % every === 0);
      const runs = tried.map((e) => ({ e, r: hit({ close: true, limit, letGo: e, after: 0 }) }));
      sweeps.set(limit, { none, best, gain: best.high - none.high, runs, every });
    }
    return sweeps.get(limit);
  };

  test('p.44 within 50 milliseconds is perfect', (t) => {
    for (const limit of LIMITS) {
      const { gain, best, runs } = sweep(limit);
      const inside = runs.filter(({ e }) => Math.abs(e) < 0.0495);
      const worst = inside.reduce((a, b) => (a.r.high < b.r.high ? a : b));
      const ms = Math.round(worst.e * 1000);
      const lost = best.high - worst.r.high;
      t.diagnostic(`${limit}: a pop is worth ${round(gain)} m, the worst perfect one (${ms} ms) loses ${round(lost)} m`);
      under(lost / gain, 0.08, `${limit}: share of the pop lost inside 50 ms (at ${ms} ms)`);
      const said = inside.map(({ r }) => r.heard('pop').at(-1));
      assert.ok(said.every((p) => p && Math.abs(p.b) < 0.05), `${limit}: a pop inside 50 ms was not told as perfect`);
    }
  });

  for (const [word, sign] of [['late', 1], ['early', -1]]) {
    test(`p.44 letting go ${word} costs height: the later the worse, without a cliff`, (t) => {
      for (const limit of LIMITS) {
        const { gain, best, runs, every } = sweep(limit);
        const side = runs.filter(({ e }) => e * sign > -1e-9).sort((a, b) => Math.abs(a.e) - Math.abs(b.e));
        const at = (ms) => side.find(({ e }) => Math.abs(e) * 1000 >= ms).r.high;
        const share = (ms) => (best.high - at(ms)) / gain;
        const costs = [75, 100, 150, 250].map((ms) => `${ms} ms costs ${round(100 * share(ms), 0)}%`);
        t.diagnostic(`${limit}: ${costs.join(', ')} of ${round(gain)} m`);
        over(share(100), 0.1, `${limit}: share of the pop lost at 100 ms ${word}`);
        over(share(200), 0.5, `${limit}: share of the pop lost at 200 ms ${word}`);
        for (let i = 1; i < side.length; i++) {
          const step = (side[i - 1].r.high - side[i].r.high) / gain;
          const ms = Math.round(Math.abs(side[i].e) * 1000);
          // Past 200 ms early it is another thing, a hop on the ramp and then a jump without a pop.
          over(step, ms > 200 ? -0.15 : -0.02, `${limit}: ${ms} ms ${word} flies higher than a better pop, share`);
          under(step, 0.1 * every, `${limit}: a cliff at ${ms} ms ${word}, share lost in ${round(4.17 * every, 1)} ms`);
        }
        assert.ok(side.every(({ r }) => !r.fell), `${limit}: a badly timed straight air crashed`);
      }
    });
  }

  test('p.44 and nobody feels twenty of them: letting go that much early or late hardly changes a spin', (t) => {
    for (const wind of [0.45, 0.9]) {
      // The whole movement a little early or late, wound up for just as long.
      const all = list(-0.05, 0.05, 0.01).map((letGo) => hit({ close: true, wind: wind - letGo, letGo, knees: 0, after: 0 }));
      const turned = all.map((r) => Math.abs(r.ahead) + (Math.abs(r.spun) / r.air) * 2.2); // on the ramp, and in 2.2 seconds
      const spread = Math.max(...turned) - Math.min(...turned);
      t.diagnostic(`wound up for ${wind} s: between ${round(Math.min(...turned), 0)} and ${round(Math.max(...turned), 0)} degrees`);
      under(spread, 55, `wound up for ${wind} s: degrees between the least and the most`);
    }
  });

  test('p.44 two triggers never open in the same instant: the late one does not swallow the pop, whichever way you lean', () => {
    for (const help of HELPS) {
      for (const lean of [-0.7, 0.7]) {
        for (const late of [-0.05, -0.03, -0.01, 0.01, 0.03, 0.05]) {
          const r = ride({
            help,
            seconds: 3,
            setup: (s) => startAt(s, rolling('pour', 1.6)),
            player: (pad, t, s) => {
              if (s.mode !== GROUND || s.lipIn > 1) return;
              // `late` is how much longer the right trigger stays down than the left one, in seconds.
              pad.lt = s.lipIn > 0.02 + Math.max(0, late) ? 1 : 0;
              pad.rt = s.lipIn > 0.02 + Math.max(0, -late) ? 1 : 0;
              if (s.lipIn < 0.5) pad.lb = 1;
              if (s.lipIn < 0.3) pad.lx = pad.rx = lean;
            },
            until: (s) => s.mode === AIR && s.airTime > 0.05,
          });
          const label = `${help}, leaning ${lean < 0 ? 'left' : 'right'}, one trigger ${round(Math.abs(late) * 1000, 0)} ms after the other`;
          assert.equal(r.heard('pop').length, 1, label);
          assert.ok(r.s.flight.popped, label);
        }
      }
    }
  });

  test('and far from any lip, opening one of them while you lean puts that glove on the snow. It is no hop', () => {
    for (const help of HELPS) {
      for (const side of [-1, 1]) {
        let down = 0;
        const r = ride({
          help,
          seconds: 2.5,
          setup: (s) => startAt(s, { ...meadow(), speed: 11 }),
          player: (pad, t) => {
            if (t > 0.2) pad.lt = pad.rt = 1;
            if (t > 0.9) pad.lx = pad.rx = 0.8 * side;
            if (t > 1.3) pad[side < 0 ? 'rt' : 'lt'] = 0;
          },
          watch: (s) => (down = Math.max(down, side < 0 ? s.dragL : s.dragR)),
        });
        const label = `${help}, ${side < 0 ? 'left' : 'right'} hand`;
        assert.equal(r.heard('takeoff').length, 0, `${label}: hops`);
        over(down, 0.95, `${label}: how far down the hand gets`);
      }
    }
  });

  test('p.44 early costs direction: you leave flatter than off the very end of the lip', (t) => {
    const angle = (letGo) => {
      let a = null;
      hit({ letGo, gust: (s) => (a ??= s.p.x < POUR.lipX - 0.5 ? Math.atan2(s.v.y, -s.v.x) * DEG : null) });
      return a;
    };
    const perfect = angle(0);
    const early = angle(-0.12);
    t.diagnostic(`on time ${round(perfect, 1)} degrees, 120 ms early ${round(early, 1)} degrees`);
    over(perfect - early, 1, 'degrees of climb lost by a pop 120 ms early');
  });

  test('p.68 the game knows to the hundredth how late or early you were', () => {
    for (const letGo of [-0.12, -0.07, 0, 0.04, 0.09, 0.15]) {
      const r = hit({ letGo });
      const pop = r.heard('pop').at(-1);
      assert.ok(pop, `no pop was told for ${letGo * 1000} ms`);
      near(pop.b * 1000, letGo * 1000, 15, 'milliseconds the game says you were off');
    }
  });
});

test('p.58 and p.68 every name and every reason heard here is whole', checkWords);
