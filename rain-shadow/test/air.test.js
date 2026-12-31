// In the air, and winding up for it.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AIR, checkWords, dice, G, hit, HZ, len, LIMIT, LIMITS, lipTime, list, near, over, PLACES, ride, round, startAt,
  tuck, turned, under,
} from './coach.js';
import { makePad } from '../src/sim/hands.js';
import { SKIS } from '../src/sim/numbers.js';
import { makeShot, takeShot } from '../src/sim/shot.js';

describe('In the air', () => {
  test('p.46 gravity is 9.81 on every setting, nothing floats', () => {
    for (const place of PLACES) {
      for (const limit of LIMITS) {
        for (const air of [null, tuck(0.05, 9, 1)]) {
          const pulls = [];
          let last = null;
          hit({ place, limit, air, knees: 0, gust: (s, now) => {
            // Only where you hardly move up or down, so air drag has nothing to say about it.
            if (last && now > 0.3 && Math.abs(s.v.y) < 2.5) pulls.push((last - s.v.y) * HZ);
            last = s.v.y;
          } });
          over(pulls.length, 5, `${place}, ${limit}: steps near the top`);
          for (const pull of pulls) near(pull, G, 0.12, `${place}, ${limit}: gravity near the top`);
        }
      }
    }
  });

  test('p.46 a full tuck turns a flip more than twice as fast as a stretched body', (t) => {
    const small = hit({ lean: [0, -1], air: tuck(0.05, 9, 1), knees: 0, help: 'feet' });
    const long = hit({ lean: [0, -1], knees: 0, help: 'feet' });
    const usual = long.flipped / long.air;
    const times = small.fastest / usual;
    t.diagnostic(`tucked ${round(small.fastest, 0)} degrees a second, stretched ${round(usual, 0)}, ${round(times)} times`);
    over(times, 2, 'times faster in a full tuck');
  });

  test('p.46 top spin speed: 760 / 850 / 950 degrees a second, and you can get there', (t) => {
    for (const limit of LIMITS) {
      const r = hit({ limit, wind: 0.8, air: tuck(0.02, 9, 1), knees: 0, help: 'feet' });
      t.diagnostic(`${limit}: ${round(r.fastest, 0)} degrees a second`);
      under(r.fastest, LIMIT[limit].spin * 1.02, `${limit}: fastest spin`);
      over(r.fastest, LIMIT[limit].spin * 0.92, `${limit}: fastest spin`);
    }
  });

  test('p.47 the biggest spins of the table can really be landed on Pour', (t) => {
    const missing = [];
    for (const [limit, wanted] of [['real', 1800], ['pushed', 2340], ['unreal', 3240]]) {
      let best = 0;
      for (const open of list(0, 0.6, 0.05)) {
        // 0.9 is as small as you get. Open up in time to let go of the skis.
        const air = (pad, now, s) => (pad.lt = pad.rt = s.landIn > open ? 0.9 : 0);
        const r = hit({ close: true, limit, wind: 0.8, air });
        if (!r.fell) best = Math.max(best, +(r.name.match(/\d+/) ?? [0])[0]);
      }
      t.diagnostic(`${limit}: biggest upright spin landed ${best} (bible ${wanted})`);
      if (best < wanted) missing.push(`${limit}: ${best}, not ${wanted}`);
    }
    assert.deepEqual(missing, []);
  });

  test('p.46 you leave the lip with all the spin you will ever have', (t) => {
    // Every kind of throw, with everything a hand can do in the air. Nothing may add momentum.
    const wild = dice(7);
    let most = 0;
    for (let i = 0; i < 60; i++) {
      const wind = wild.pick([0, 0.35, 0.8, -0.8]);
      const lean = wild.pick([null, [0, -1], [0, 1], [-0.7, -0.7], [1, 0], [0.4, -0.5]]);
      if (!wind && !lean) continue;
      let hold = makePad();
      const air = (pad, now) => {
        if (Math.round(now * HZ) % 36 === 0) {
          hold = makePad();
          for (const k of ['lx', 'ly', 'rx', 'ry']) hold[k] = wild.between(-1, 1);
          for (const k of ['lt', 'rt']) hold[k] = wild.pick([0, 0.6, 1]);
          for (const k of ['lb', 'rb']) hold[k] = wild.chance(0.3) ? 1 : 0;
        }
        Object.assign(pad, hold);
      };
      const r = hit({ close: true, limit: wild.pick(LIMITS), help: 'feet', wind, lean, air, knees: 0, after: 0 });
      over(r.L0, 1e-6, 'momentum of a real throw');
      most = Math.max(most, r.L1 / r.L0);
      under(r.L1 / r.L0, 1.005, `momentum in the air against momentum at the lip (wind ${wind}, lean ${lean})`);
    }
    t.diagnostic(`most momentum seen in the air: ${round(most, 4)} of what left the lip`);
  });

  test('p.46 small, tall, small, tall: the same shape always turns at the same speed', (t) => {
    const speeds = [];
    let last = null;
    const pumping = (pad, now) => {
      if (now % 0.6 < 0.3) pad.lt = pad.rt = 0.8;
    };
    hit({
      limit: 'unreal', help: 'feet', lean: [0, -1], knees: 0, air: pumping, after: 0.1,
      gust: (s, now) => {
        if (last && now % 0.6 > 0.27 && now % 0.6 < 0.3) speeds.push([Math.floor(now / 0.6), len(turned(last, s.q)) * HZ]);
        last = { ...s.q };
      },
    });
    const rounds = [0, 1, 2, 3].map((n) => speeds.filter(([k]) => k === n).map(([, v]) => v)).filter((a) => a.length);
    const means = rounds.map((a) => a.reduce((x, y) => x + y, 0) / a.length);
    t.diagnostic(`tucked speeds, one tuck after another: ${means.map((v) => round(v, 0)).join(', ')} degrees a second`);
    over(means.length, 3, 'tucks in one flight');
    for (const v of means) under(v, means[0] * 1.03, 'a later tuck against the first');
  });

  test('p.53 get small to finish a spin, open up to slow down', () => {
    const open = hit({ wind: 0.7, knees: 0, help: 'feet' });
    const small = hit({ wind: 0.7, knees: 0, help: 'feet', air: tuck(0.05, 1.2) });
    over(Math.abs(small.spun) / Math.abs(open.spun), 1.25, 'turn with a tuck against without');
  });

  test('p.46 and p.53 dropping a shoulder turns a flip into a twist, and adds nothing', (t) => {
    const flip = { lean: [0, -1], help: 'feet', knees: 0, limit: 'pushed' };
    const plain = hit(flip);
    const twist = (key) => hit({ ...flip, air: (pad, now) => (now > 0.4 && now < 1.6 ? (pad[key] = 1) : 0) });
    const left = twist('lb');
    const right = twist('rb');
    const [none, l, r] = [plain, left, right].map((one) => round(one.twisted, 0));
    t.diagnostic(`turn about the body's own length: ${none} without, ${l} left, ${r} right`);
    under(Math.abs(plain.twisted), 25, 'twist of a plain flip');
    over(Math.abs(left.twisted), 180, 'twist from a dropped left shoulder');
    over(left.twisted, 180, 'a left shoulder twists to the left');
    under(right.twisted, -180, 'a right shoulder twists to the right');
    for (const one of [left, right]) near(one.L1 / one.L0, 1, 0.01, 'momentum with the shoulder down, against the lip');
  });

  test('p.46 a shoulder has nothing to turn in a straight air', () => {
    const r = hit({ air: (pad, now) => (now > 0.3 && now < 1.6 ? (pad.lb = 1) : 0) });
    under(Math.abs(r.spun), 20, 'degrees of spin out of nothing');
    assert.ok(!r.fell, r.why);
  });

  test('p.46 and p.69 heavier skis spin slower', (t) => {
    const spin = (ski) => Math.abs(hit({ wind: 0.7, help: 'feet', knees: 0, setup: (s) => (s.ski = ski) }).spun);
    const light = spin(SKIS.no4);
    const heavy = spin(SKIS.countertop);
    t.diagnostic(`No. 4: ${round(light, 0)} degrees, Countertop: ${round(heavy, 0)} degrees`);
    under(heavy / light, 0.99, 'the heavier ski against the lighter one');
  });
});

describe('The wind-up', () => {
  test('p.44 a full wind takes 0.7 seconds', (t) => {
    const shot = makeShot();
    const at = {};
    ride({
      seconds: 5,
      setup: (s) => startAt(s, { x: -60, speed: 11 }),
      player: (pad, now) => (pad.lb = now > 0.5 ? 1 : 0),
      watch: (s, now) => {
        takeShot(shot, s);
        for (const ms of [350, 600, 700]) if (at[ms] === undefined && now - 0.5 >= ms / 1000 - 1e-9) at[ms] = shot.wind;
      },
    });
    t.diagnostic(`wound up: ${JSON.stringify(at, (k, v) => (typeof v === 'number' ? round(v) : v))}`);
    over(at[700], 0.97, 'wound up after 0.7 s');
    under(at[600], 0.96, 'wound up after 0.6 s');
    const spin = (wind) => Math.abs(hit({ wind, help: 'feet', knees: 0 }).spun);
    const [half, full, longer] = [spin(0.35), spin(0.7), spin(1.05)];
    t.diagnostic(`held 0.35 / 0.7 / 1.05 s: ${round(half, 0)} / ${round(full, 0)} / ${round(longer, 0)} degrees`);
    under(half / full, 0.75, 'half a wind-up against a full one');
    near(longer / full, 1, 0.05, 'holding a full wind-up longer');
  });

  test('p.44 past 1.2 seconds your edges start to slip, and p.46 the ski goes loose a moment before', (t) => {
    const shot = makeShot();
    const seen = [];
    ride({
      seconds: 4,
      setup: (s) => startAt(s, { x: -60, speed: 11 }),
      player: (pad, now) => (pad.lb = now > 0.5 ? 1 : 0),
      watch: (s, now) => {
        takeShot(shot, s);
        const slip = Math.max(Math.abs(shot.slipL), Math.abs(shot.slipR));
        seen.push({ t: now - 0.5, slip, loose: Math.max(shot.looseL, shot.looseR) });
      },
    });
    const most = (key, a, b) => Math.max(...seen.filter((e) => e.t > a && e.t < b).map((e) => e[key]));
    const first = (key, v) => seen.find((e) => e.t > 0 && e[key] > v)?.t ?? Infinity;
    t.diagnostic(`slide before 1.2 s: ${round(most('slip', 0, 1.2))} m/s, by 2.2 s: ${round(most('slip', 1.2, 2.2))} m/s`);
    t.diagnostic(`loose at ${round(first('loose', 0.25))} s, sliding at ${round(first('slip', 0.5))} s`);
    under(most('slip', 0, 1.18), 0.25, 'slide with less than 1.2 s of wind-up, m/s');
    over(most('slip', 1.2, 2.2), 0.4, 'slide after 1.2 s of wind-up, m/s');
    over(first('slip', 0.5) - first('loose', 0.25), 0.05, 'seconds of warning before the ski slides');
  });

  test('p.53 and p.68 let go of the wind-up before the lip and it is a safe straight air', () => {
    for (const early of [0.15, 0.25, 0.4]) {
      for (const lean of [null, [0, -0.5], [-0.5, -0.5]]) {
        const r = hit({ wind: 0.9, windLetGo: -early, lean, leanFor: early + 0.2, letGo: -early });
        const label = `let go ${early * 1000} ms early${lean ? ' while leaning' : ''}`;
        assert.ok(!r.fell, `${label}: crashed: ${r.why}`);
        assert.match(r.name, /^straight air/i, label);
        under(Math.abs(r.spun), 30, `${label}: degrees of spin left`);
      }
    }
  });

  test('p.68 courage is a button you keep holding: the wind-up has to last through the lip', () => {
    const held = hit({ wind: 0.8 });
    const dropped = hit({ wind: 0.8, windLetGo: -0.25 });
    over(Math.abs(held.spun), 500, 'spin with the wind-up held to the lip');
    under(Math.abs(dropped.spun), 30, 'spin with the bumper let go 250 ms early and the crouch held');
    assert.ok(!dropped.fell, dropped.why);
  });

  test('p.44 left bumper spins left, right bumper spins right, and they are mirror images', () => {
    const left = hit({ wind: 0.8 });
    const right = hit({ wind: -0.8 });
    over(left.spun, 360, 'left spin');
    under(right.spun, -360, 'right spin');
    near(left.spun + right.spun, 0, 5, 'difference between left and right');
    assert.match(left.name + left.why, /left|short|far/i);
  });

  test('p.44 Auto Crouch bends your knees whenever you wind up', () => {
    const crouched = { most: 0 };
    ride({
      seconds: 3,
      setup: (s) => {
        s.autoCrouch = true;
        startAt(s, { x: -60, speed: 11 });
      },
      player: (pad, now) => (pad.lb = now > 0.5 && now < 1.3 ? 1 : 0),
      watch: (s) => (crouched.most = Math.max(crouched.most, s.crouch)),
    });
    over(crouched.most, 0.6, 'crouch while winding up with Auto Crouch on');
    const lip = lipTime('pour');
    let spun = 0;
    let last = null;
    const r = ride({
      seconds: 14,
      setup: (s) => (s.autoCrouch = true),
      player: (pad, now) => {
        if (now > 0.2 && now < 0.3) pad.push = 1;
        if (now > lip - 0.9 && now < lip) pad.lb = 1;
      },
      watch: (s) => {
        if (s.mode === AIR && last) spun += turned(last, s.q).y;
        last = { ...s.q };
      },
    });
    assert.ok(r.heard('pop').length > 0, 'letting go of the bumper alone has to pop you on Auto Crouch');
    over(spun, 360, 'spin on Auto Crouch with one finger');
  });
});

test('p.58 and p.68 every name and every reason heard here is whole', checkWords);
