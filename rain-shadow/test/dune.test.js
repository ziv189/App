// Short Shift: one push, one back flip, soft landing.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AIR, checkWords, DEG, dot, G, GROUND, HELPS, hit, HZ, KMH, list, near, normalAt, over, ride, round, startAt, tuck, turned,
  under,
} from './coach.js';
import { SHIFT } from '../src/sim/world.js';

describe('Short Shift', () => {
  const backFlip = (help, open, more) =>
    hit({ place: 'shift', help, lean: [0, -1], air: tuck(0.03, open, 1), after: 2, ...more });

  for (const [help, least] of [['cruise', 0.2], ['session', 0.1], ['feet', 0.04]]) {
    test(`p.42 one push, one back flip, soft landing: ${help}`, (t) => {
      // "Everyone learns to go upside down here", so it has to work over a span of timings, not for one lucky number.
      const good = [];
      for (const open of list(0.2, 1, 0.02)) {
        const r = backFlip(help, open);
        assert.ok(r.heard('push').length === 1 && r.flew);
        if (!r.fell && /^back flip\b/i.test(r.name)) good.push({ open, grade: r.grade, drop: r.drop });
      }
      const [first, last] = [good[0]?.open ?? 0, good.at(-1)?.open ?? 0];
      const grades = [...new Set(good.map((g) => g.grade))].join(', ');
      t.diagnostic(`opening up anywhere from ${round(first)} to ${round(last)} s lands it (${grades})`);
      over(good.length * 0.02, least, 'seconds of room to open up in');
      assert.ok(good.some((g) => /stomped|clean/.test(g.grade)), 'never lands clean');
      under(Math.max(...good.map((g) => g.drop)), 2.5, 'a soft landing, meters onto flat');
    });
  }

  test('p.42 the flip forgives a pop that is 50 ms off either way, on Cruise', () => {
    for (const letGo of [-0.05, 0, 0.05]) {
      const good = list(0.2, 1, 0.04).filter((open) => !backFlip('cruise', open, { letGo }).fell);
      over(good.length * 0.04, 0.16, `letting go ${letGo * 1000} ms off: seconds of room to open up in`);
    }
  });

  test('p.11 a hop on sand lasts about one second', (t) => {
    const r = hit({ place: 'shift' });
    t.diagnostic(`${round(r.air)} s off one push, at ${round(r.speed, 0)} km/h`);
    near(r.air, 1, 0.25, 'air on Short Shift');
  });

  test('p.50 the brink: hit it slowly and it crumbles, hit it fast and it throws you', (t) => {
    const rows = [];
    for (const speed of [1, 1.6, 2.4, 3.5, 5, 6.5, 8]) {
      let air = 0;
      let longest = 0;
      const r = ride({
        place: 'shift',
        seconds: 5,
        setup: (s) => startAt(s, { x: SHIFT.brinkX + 1.2, speed }),
        watch: (s) => {
          air = s.mode === AIR ? air + 1 / HZ : 0;
          longest = Math.max(longest, air);
        },
      });
      rows.push({ speed, crumbled: r.heard('crumble').length / HZ, longest, fell: r.heard('fall').length });
    }
    t.diagnostic(rows.map((r) => `${r.speed} m/s: crumbles ${round(r.crumbled)} s, air ${round(r.longest)} s`).join('. '));
    over(rows[0].crumbled, 0.1, 'seconds of crumbling at 1 m/s');
    under(rows[0].longest, 0.25, 'air at 1 m/s');
    under(rows.at(-1).crumbled, 0.05, 'seconds of crumbling at 8 m/s');
    over(rows.at(-1).longest, 0.6, 'air at 8 m/s, without a pop');
    for (let i = 1; i < rows.length; i++) {
      over(rows[i].longest, rows[i - 1].longest - 0.03, `air at ${rows[i].speed} m/s against slower`);
    }
    assert.ok(rows.every((r) => !r.fell), 'the brink alone must not throw you on your face');
  });

  const atTheBottom = (y, more = {}) => {
    let front = 0;
    let last = null;
    const r = ride({
      place: 'shift',
      seconds: 4,
      help: 'feet',
      setup: (s) => startAt(s, { x: SHIFT.x - 30, speed: 8 }),
      player: (pad, t) => (pad.ly = pad.ry = y),
      watch: (s) => {
        if (s.mode === AIR && last) front -= dot(turned(last, s.q), { x: 0, y: 0, z: -1 });
        last = { ...s.q };
      },
      ...more,
    });
    return { r, front, trips: r.heard('trip').length, falls: r.heard('fall').length };
  };

  test('p.49 weight on the tips at the bottom of the face buries them and you go over the front', (t) => {
    const tips = atTheBottom(1);
    const level = atTheBottom(0);
    const tails = atTheBottom(-0.35);
    for (const [name, r] of Object.entries({ tips, level, 'a little back': tails })) {
      t.diagnostic(`weight on the ${name}: ${r.trips} trips, ${r.falls} falls`);
    }
    over(tips.trips + tips.falls, 1, 'buried tips');
    assert.equal(tails.trips + tails.falls, 0, 'weight a little back rides out');
    assert.equal(level.falls, 0, 'standing level must not throw a beginner over the front');
  });

  test('p.52 trip flip: bury both tips on purpose and your speed becomes a front flip', (t) => {
    const seen = [];
    for (const open of list(0, 1, 0.05)) {
      let up = 0;
      const { r, front, trips } = atTheBottom(1, {
        player: (pad, now, s) => {
          pad.ly = pad.ry = s.mode === GROUND ? 1 : 0;
          up = s.mode === AIR ? up + 1 / HZ : 0;
          if (up > 0 && up < open) pad.lt = pad.rt = 0.85;
        },
      });
      seen.push({ open, front, trips, name: r.heard('land')[0]?.c ?? '', why: r.s.why });
    }
    const good = seen.filter((e) => e.name);
    const times = good.map((e) => round(e.open)).join(', ');
    t.diagnostic(good.length ? `staying small for ${times} s lands a ${good[0].name}` : `never lands: ${seen[4].why}`);
    assert.ok(seen.every((e) => e.trips > 0), 'no trip');
    over(Math.max(...seen.map((e) => e.front)), 250, 'degrees over the front');
    assert.ok(seen.some((e) => /trip flip|front flip/i.test(e.name)), 'a trip flip can be landed, and has its name');
  });

  test('p.51 a slab carries you for up to three seconds', (t) => {
    const rides = [];
    for (const plan of [{ limit: 'unreal' }, { limit: 'pushed' }, { limit: 'unreal', letGo: 0.04 }]) {
      const r = hit({ place: 'shift', after: 5, ...plan });
      const start = r.heard('slab').find((e) => e.a === 1);
      const end = start && r.heard('slab').find((e) => e.a === 0 && e.t > start.t);
      if (start && end) rides.push(end.t - start.t);
    }
    t.diagnostic(`slab rides: ${rides.map((v) => round(v, 1)).join(', ')} s`);
    over(rides.length, 1, 'slabs kicked loose by a big landing on the face');
    under(Math.max(...rides), 3.02, 'seconds a slab lasts');
  });

  test('p.50 the steep face absorbs a 5 m drop, over and over', (t) => {
    const plan = { place: 'shift', flat: true, from: { x: SHIFT.brinkX - 4, speed: 4 }, help: 'feet', after: 0.2 };
    const rows = [];
    for (const lift of list(3, 12, 0.5)) {
      let given = false;
      const r = hit({ ...plan, gust: (s, now) => {
        if (given || now < 0.08) return;
        given = true;
        s.v.y = lift;
        s.v.x = -3;
      } });
      if (normalAt(r.s.p.x, r.s.p.z).y < 0.88) rows.push({ real: (r.impact * r.impact) / (2 * G), fell: r.fell });
    }
    const ok = Math.max(0, ...rows.filter((r) => !r.fell).map((r) => r.real));
    const bad = Math.min(Infinity, ...rows.filter((r) => r.fell).map((r) => r.real));
    t.diagnostic(`${rows.length} landings on the face: ${round(ok, 1)} m is fine, ${round(bad, 1)} m is a crash`);
    over(ok, 4.2, 'hardest drop the face takes, meters');
    over(bad, 4.2, 'mildest drop that throws you, meters');
  });

  const crest = (speed, player, help) => ride({
    place: 'shift',
    help,
    seconds: 5,
    setup: (s) => startAt(s, { x: SHIFT.brinkX + 2, speed }),
    player,
    until: (s, t, told) => told.some((e) => e.type === 'land' && e.b) || told.some((e) => e.type === 'fall'),
  });
  const knees = (pad, s) => {
    if (s.mode === AIR && s.landIn < 0.2) pad.lt = pad.rt = 0.4;
  };

  test('p.42 "one push, one back flip": one push gets you to the edge, even with a sloppy thumb', (t) => {
    for (const help of HELPS) {
      const speeds = [];
      for (const side of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]) {
        let brink = 0;
        ride({
          place: 'shift',
          help,
          seconds: 9,
          player: (pad, now) => {
            if (now > 0.3 && now < 0.4) pad.push = 1;
            if (now > 0.1 && now < 2.5) pad.lx = pad.rx = side;
          },
          watch: (s) => {
            if (!brink && s.base.x < SHIFT.brinkX) brink = s.speed * KMH;
          },
        });
        over(brink, 15, `${help}, stick ${side} to the side: km/h at the brink`);
        speeds.push(round(brink, 0));
      }
      t.diagnostic(`${help}: ${speeds.join(', ')} km/h at the brink`);
    }
  });

  test('p.51 brink butter: tips into the crest, spin on them, and the dune decides when you drop', (t) => {
    const said = new Set();
    for (const help of HELPS) {
      for (const speed of [2.2, 3, 3.8]) {
        for (const key of ['lb', 'rb']) {
          let spun = 0;
          const r = crest(speed, (pad, now, s) => {
            if (s.mode === GROUND && now < 3) {
              pad[key] = 1;
              pad.ly = 0.9;
              if (help === 'feet') pad.ry = 0.9;
            }
            spun = Math.max(spun, Math.abs(s.round));
            knees(pad, s);
          }, help);
          const [land] = r.heard('land').filter((e) => e.b);
          assert.ok(land, `${help}, ${speed} m/s: ${r.s.why || 'never came down'}`);
          assert.match(land.c, key === 'lb' ? /^Brink butter left \d+$/ : /^Brink butter right \d+$/, `${help}, ${speed} m/s`);
          over(spun * DEG, 90, 'degrees on the tips before the crest let go');
          said.add(land.c);
        }
      }
    }
    t.diagnostic([...said].join(', '));
  });

  test('and riding backward over the crest with a hand down you just ride off it', () => {
    for (const side of [-1, 1]) {
      const r = ride({
        place: 'shift',
        help: 'session',
        seconds: 4,
        setup: (s) => startAt(s, { x: SHIFT.brinkX + 4, speed: 6, switched: true }),
        player: (pad, now, s) => {
          if (s.mode === GROUND && (s.base.x - SHIFT.brinkX) / Math.max(1, s.speed) < 0.45) Object.assign(pad, { lx: side * 0.9, [side < 0 ? 'lt' : 'rt']: 1 });
        },
      });
      assert.equal(r.heard('plant').length, 0, `${side < 0 ? 'left' : 'right'} hand: an arm in the crest`);
    }
  });

  test('p.52 elbow plant: punch an arm into the crest and your body swings over it', () => {
    for (const help of HELPS) {
      for (const side of [-1, 1]) {
        const r = crest(6, (pad, now, s) => {
          if (s.mode === GROUND) {
            const soon = (s.base.x - SHIFT.brinkX) / Math.max(1, s.speed);
            if (soon < 0.45) pad.lx = side * 0.9;
            if (soon < 0.45 && help === 'feet') pad.rx = side * 0.9;
            if (soon < 0.3) pad[side < 0 ? 'lt' : 'rt'] = 1;
          }
          knees(pad, s);
        }, help);
        const [land] = r.heard('land').filter((e) => e.b);
        assert.ok(land, `${help}: ${r.s.why || 'never left the ground'}`);
        assert.equal(land.c, 'Elbow plant', help);
      }
    }
  });
});

test('p.58 and p.68 every name and every reason heard here is whole', checkWords);
