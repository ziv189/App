// Ten minutes of everything at once: nothing breaks, nothing snaps, nothing piles up.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import {
  AIR, BUTTONS, checkWords, dice, DOWN, GROUND, HELPS, hit, HZ, KMH, len, LIMITS, list, names, over, PLACES,
  reasons, ride, rolling, round, runIn, runs, startAt, tuck, turned, under,
} from './coach.js';
import { makePad } from '../src/sim/hands.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { Skier } from '../src/sim/skier.js';
import { height } from '../src/sim/world.js';

describe('It holds up', () => {
  /** Buttons pressed by a cat: every stick, trigger and key on its own clock. */
  const cat = (seed) => {
    const wild = dice(seed);
    const keys = BUTTONS;
    const now = makePad();
    const until = makePad();
    return (pad, t, without = '') => {
      for (const k of keys) {
        if (t >= until[k]) {
          const stick = /^[lr][xy]$/.test(k);
          const rare = k === 'back' || k === 'drop';
          until[k] = t + (rare ? wild.between(0.03, 0.7) : wild.between(0.05, 1.2));
          if (stick) now[k] = wild.chance(0.4) ? 0 : wild.chance(0.4) ? wild.pick([-1, 1]) : wild.between(-1, 1);
          else if (rare) now[k] = wild.chance(0.03) ? 1 : 0;
          else now[k] = wild.chance(0.55) ? 0 : wild.pick([0.3, 0.7, 1, 1]);
        }
        pad[k] = without.includes(k) ? 0 : now[k];
      }
    };
  };

  const states = [];
  for (const help of HELPS) for (const limit of LIMITS) for (const place of PLACES) states.push({ help, limit, place });

  for (const place of PLACES) {
    test(`p.22 ten minutes of hammering every button at every setting: ${place}`, (t) => {
      const shot = makeShot();
      const seen = { falls: 0, lands: 0, steps: 0, top: 0, laps: 0 };
      for (const [n, state] of states.filter((e) => e.place === place).entries()) {
        const s = new Skier();
        Object.assign(s, { help: state.help, limit: state.limit });
        const label = `${place}, ${state.limit}, ${state.help}`;
        let clock = 0;
        let arrivedAt = -9;
        let buried = 0;
        s.on = (type, a, b, c) => {
          if (type === 'arrive') arrivedAt = clock;
          if (type === 'land') {
            seen.lands++;
            if (c) names.set(c, { name: c });
          }
          if (type === 'fall') {
            seen.falls++;
            reasons.set(s.why, { why: s.why });
          }
        };
        s.goTo(place);
        const play = cat(1000 + n * 17 + (place === 'pour' ? 0 : 500));
        const pad = makePad();
        const clean = makePad();
        for (let i = 0; i < 600 * HZ; i++) {
          const now = i / HZ;
          clock = now;
          const beat = now % 20; // every 20 seconds the player gives up and goes back to the marker
          if (beat < 15) {
            if (i % 4 === 0) play(pad, now);
          } else {
            Object.assign(pad, clean);
            if (beat > 15.05 && beat < 15.15) pad.back = 1;
            if (beat > 17 && beat < 17.1) pad.push = 1;
          }
          s.step(pad);
          const { p, v, q } = s;
          const sum = p.x + p.y + p.z + v.x + v.y + v.z + q.x + q.y + q.z + q.w;
          if (!Number.isFinite(sum)) assert.fail(`${label}: not a number after ${round(now, 1)} s`);
          if (i % 8 === 0) {
            // The jump has walls, and a shoulder may brush one. A tenth of a second under the snow is no brush.
            const deep = height(p.x, p.z) - p.y;
            buried = deep > 0.02 ? buried + 1 : 0;
            if (buried > HZ / 80) assert.fail(`${label}: ${round(deep)} m under the ground at ${round(now, 1)} s`);
            const whole = Math.hypot(q.x, q.y, q.z, q.w);
            if (Math.abs(whole - 1) > 1e-6) assert.fail(`${label}: broken orientation at ${round(now, 1)} s`);
            seen.top = Math.max(seen.top, len(v));
          }
          if (i % 240 === 0) {
            takeShot(shot, s);
            for (const k in shot) if (Number.isNaN(shot[k])) assert.fail(`${label}: shot.${k} is NaN at ${round(now, 1)} s`);
          }
          if (Math.abs(beat - 16.65) < 0.5 / HZ) {
            seen.laps++;
            // Somebody who had arrived a blink before the button was pressed doesn't have to go again.
            assert.ok(arrivedAt > now - 2.1, `${label}: pressed back at ${round(now - 1.6, 1)} s and never arrived`);
          }
          if (Math.abs(beat - 19.9) < 0.5 / HZ) {
            assert.ok(s.mode !== DOWN || s.downTime < 1.55, `${label}: still lying there at ${round(now, 1)} s`);
          }
          seen.steps++;
        }
      }
      t.diagnostic(`${seen.steps} steps, ${seen.lands} landings, ${seen.falls} crashes, ${seen.laps} trips to the marker`);
      t.diagnostic(`top speed ${round(seen.top * KMH, 0)} km/h`);
      under(seen.top * KMH, 220, 'top speed, km/h');
    });
  }

  /** One number for everything that ever moved in this run. Two runs are the same only if every bit is. */
  const fingerprint = (place, seed, seconds = 40) => {
    const bits = new Float64Array(16);
    const words = new Uint32Array(bits.buffer);
    let hash = 2166136261;
    const s = new Skier();
    s.on = () => {};
    s.goTo(place);
    const play = cat(seed);
    const pad = makePad();
    for (let i = 0; i < seconds * HZ; i++) {
      if (i % 4 === 0) play(pad, i / HZ);
      s.step(pad);
      const { p, v, q } = s;
      bits.set([p.x, p.y, p.z, v.x, v.y, v.z, q.x, q.y, q.z, q.w, s.leg, s.lean, s.mode, s.edgeL, s.wind, s.tuck]);
      for (const w of words) hash = Math.imul(hash ^ w, 16777619);
    }
    return `${hash >>> 0} ${s.p.x} ${s.p.y} ${s.p.z}`;
  };

  test('p.23 the same hands give the same run, bit for bit, whatever was played before', () => {
    for (const place of PLACES) {
      const first = fingerprint(place, 42);
      assert.equal(fingerprint(place, 42), first, `${place}: straight after`);
      fingerprint('shift', 7);
      fingerprint('pour', 8);
      assert.equal(fingerprint(place, 42), first, `${place}: after two other runs`);
      assert.notEqual(fingerprint(place, 43), first, `${place}: different hands have to give a different run`);
    }
  });

  test('p.20 and p.13 the skis never sink or float, and nothing snaps', (t) => {
    const shot = makeShot();
    const smooth = ['leg', 'edgeL', 'edgeR', 'weight', 'lean', 'plow', 'spread'];
    const most = {};
    const worst = (key, value, s, now) => {
      if (value > (most[key]?.value ?? 0)) most[key] = { value, at: `${s.mode} at ${round(now)} s` };
    };
    const plans = [
      { wind: 0.7 },
      { lean: [0, -1], air: tuck(0.05, 0.9) },
      { wind: 0.4, help: 'feet' },
      { letGo: -0.15 },
      { letGo: 0.12 },
      { place: 'shift' },
      { place: 'shift', lean: [0, -1], air: tuck(0.03, 0.6, 1) },
      { place: 'shift', limit: 'unreal' },
      { place: 'shift', wind: 0.3, help: 'feet' },
    ];
    for (const plan of plans) {
      let last = null;
      const place = plan.place ?? 'pour';
      const { lip, crouchAt } = runIn(place);
      ride({
        place,
        limit: plan.limit ?? 'real',
        help: plan.help ?? 'session',
        seconds: lip + 6,
        player: (pad, now, s) => {
          const e = now - lip;
          if (now > 0.2 && now < 0.3) pad.push = 1;
          if (now > crouchAt && e < (plan.letGo ?? 0)) pad.lt = pad.rt = 1;
          if (plan.wind && e > -plan.wind && e < 0) pad.lb = 1;
          if (plan.lean && e > -0.25 && e < 0) [pad.lx, pad.ly, pad.rx, pad.ry] = [...plan.lean, ...plan.lean];
          if (s.mode === AIR && e > 0 && plan.air) plan.air(pad, e, s);
          if (e > 4) pad.lx = pad.rx = Math.sin(e * 3);
        },
        watch: (s, now) => {
          takeShot(shot, s);
          const { p, v, base } = shot;
          const gap = Math.abs(base.y - height(base.x, base.z));
          if (s.mode === GROUND) worst('gap between the skis and the ground, m', gap, s, now);
          if (last && last.cuts === shot.cuts) {
            const far = (k) => p[k] - last.p[k] - v[k] / HZ; // moved further than the speed explains
            worst('jump of the body in one step, m', Math.hypot(far('x'), far('y'), far('z')), s, now);
            worst('turn of the body in one step, degrees', len(turned(last.q, shot.q)), s, now);
            for (const k of smooth) worst(k, Math.abs(shot[k] - last[k]), s, now);
            // The crouch hands over to the tuck at the lip. Together they are how small the body is.
            worst('small', Math.abs(Math.max(shot.crouch, shot.tuck) - last.small), s, now);
          }
          last = { cuts: shot.cuts, p: { ...shot.p }, q: { ...shot.q }, small: Math.max(shot.crouch, shot.tuck) };
          for (const k of smooth) last[k] = shot[k];
        },
      });
    }
    t.diagnostic(Object.entries(most).map(([k, e]) => `${k} ${round(e.value, 3)}`).join('; '));
    const allowed = {
      'gap between the skis and the ground, m': 0.03,
      'jump of the body in one step, m': 0.04,
      'turn of the body in one step, degrees': 8,
      leg: 0.06, edgeL: 0.25, edgeR: 0.25, weight: 0.25, small: 0.2, lean: 0.12, plow: 0.25, spread: 0.25,
    };
    for (const [key, limit] of Object.entries(allowed)) {
      under(most[key]?.value ?? 0, limit, `${key} (mode ${most[key]?.at})`);
    }
  });

  test('p.45 and p.67 step 1: beginners on Cruise ride away from nine straight airs in ten', (t) => {
    // My own number, the bible gives none. They hold the crouch and let go somewhere around the lip, 120 ms off
    // on an ordinary try, sometimes with a spin key held or leaning back. Nobody bends their knees on purpose.
    const people = dice(11);
    const count = {};
    for (const place of PLACES) {
      for (let i = 0; i < 60; i++) {
        const kind = i % 3 ? 'straight' : people.pick(['spin', 'back']);
        const letGo = people.bell(0, 0.12);
        const wind = kind === 'spin' ? people.between(0.2, 1) * people.pick([1, -1]) : 0;
        const again = people.chance(0.35) ? [people.between(0.15, 0.5), people.between(0.5, 1.6)] : [9, 9];
        const lean = kind === 'back' ? [0, -1] : null;
        const r = hit({ place, close: true, help: 'cruise', letGo, wind, lean, knees: 0, air: tuck(...again, 0.85) });
        const label = `${place}, ${kind === 'straight' ? 'straight' : 'with a trick'}`;
        const row = (count[label] ??= { tries: 0, landed: 0, why: new Set() });
        row.tries++;
        if (r.fell) row.why.add(r.why);
        else row.landed++;
      }
    }
    for (const [label, r] of Object.entries(count)) {
      t.diagnostic(`${label}: ${r.landed} of ${r.tries}. ${[...r.why].slice(0, 3).join(' ')}`);
      if (label.includes('straight')) over(r.landed / r.tries, 0.9, `${label}: share landed`);
    }
  });

  // Ten minutes of recorded buttons, played back from a flat list so the test itself makes no garbage.
  const keys = BUTTONS;
  const recording = new Float32Array(600 * 60 * keys.length);
  {
    const play = cat(77);
    const pad = makePad();
    for (let f = 0; f < 600 * 60; f++) {
      play(pad, f / 60);
      for (let k = 0; k < keys.length; k++) recording[f * keys.length + k] = pad[keys[k]];
    }
  }
  const playBack = (s, pad, frames, from = 0) => {
    for (let f = from; f < from + frames; f++) {
      const row = (f % (600 * 60)) * keys.length;
      for (let k = 0; k < keys.length; k++) pad[keys[k]] = recording[row + k];
      for (let j = 0; j < 4; j++) s.step(pad);
    }
  };

  test('p.22 a step costs far less than 0.1 milliseconds', (t) => {
    for (const place of PLACES) {
      const s = new Skier();
      s.on = () => {};
      s.goTo(place);
      const pad = makePad();
      playBack(s, pad, 3000);
      const start = performance.now();
      playBack(s, pad, 15000, 3000);
      const each = (performance.now() - start) / 60000;
      t.diagnostic(`${place}: ${round(each * 1000, 1)} microseconds a step, ${round(each * 4, 3)} ms a frame`);
      under(each, 0.03, `${place}: milliseconds a step`);
    }
  });

  test('p.22 make nothing new while skiing: no growth in ten minutes, and little for the browser to clean up', (t) => {
    v8.setFlagsFromString('--expose_gc');
    const gc = vm.runInNewContext('gc');
    for (const place of PLACES) {
      const s = new Skier();
      s.on = () => {};
      s.goTo(place);
      const pad = makePad();
      playBack(s, pad, 9000);
      gc();
      const before = process.memoryUsage().heapUsed;
      playBack(s, pad, 2400, 9000); // 40 seconds, short enough that nobody cleans up in between
      const litter = (process.memoryUsage().heapUsed - before) / 9600;
      playBack(s, pad, 36000, 11400);
      gc();
      const growth = process.memoryUsage().heapUsed - before;
      const [each, more] = [(litter * HZ) / 1024, growth / 1024];
      t.diagnostic(`${place}: ${round(each, 0)} KB of garbage a second, ${round(more, 0)} KB more after ten minutes`);
      // The engine boxes a few numbers whatever you do. Under 1 MB a second it tidies up in passing.
      under(each, 1024, `${place}: KB of garbage a second`);
      under(growth, 200 * 1024, `${place}: bytes of growth in ten minutes`);
    }
  });

  test('p.73 ten minutes of straight airs, lap after lap, and a few more at the other limits', (t) => {
    const rows = [];
    for (const place of PLACES) {
      for (const limit of LIMITS) {
        const minutes = limit === 'real' ? 10 : 3;
        const hands = dice(limit.length + place.length);
        const laps = [];
        let phase = 'in';
        let since = 0;
        let off = NaN;
        let late = 0;
        const start = rolling(place);
        const { lip } = runIn(place, start, { help: 'cruise' });
        const r = ride({
          place,
          limit,
          help: 'cruise',
          seconds: minutes * 60,
          setup: (s) => startAt(s, start),
          player: (pad, now, s) => {
            since += 1 / HZ;
            if (phase === 'in' && since > 0.3 && since < lip + late) pad.lt = pad.rt = 1;
            if (phase === 'out' && since > 0.8 && since < 0.9) pad.back = 1;
          },
          watch: (s, now, told) => {
            if (phase === 'in' && s.mode === AIR && Number.isNaN(off)) off = now;
            if (phase === 'in' && off > 0 && s.mode !== AIR && now - off > 0.3) {
              laps.push(now - off);
              phase = 'out';
              since = 0;
            }
            if (phase === 'out' && told.at(-1)?.type === 'clear') {
              phase = 'in';
              since = 0;
              off = NaN;
              late = hands.bell(0, 0.05);
            }
          },
        });
        const [least, most] = [Math.min(...laps), Math.max(...laps)];
        const crashes = r.heard('fall').length;
        rows.push(`${place} ${limit}, ${minutes} minutes: ${laps.length} jumps, ${round(least)} to ${round(most)} s of air`);
        assert.equal(crashes, 0, `${place} ${limit}: a straight air on Cruise crashed: ${r.s.why}`);
        over(laps.length / minutes, 6, `${place} ${limit}: jumps a minute`);
      }
    }
    for (const row of rows) t.diagnostic(row);
  });
});

test('p.58 and p.68 every name and every reason heard here is whole', checkWords);
