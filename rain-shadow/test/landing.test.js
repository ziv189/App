// Coming down: what you can save, what the help levels do, and what the game says when it goes wrong.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkWords, crooked, fromClean, G, HELPS, hit, HZ, LANDING_HELP, LIMIT, LIMITS, list, near, over, ride, round,
  tuck, under,
} from './coach.js';
import { POUR, SHIFT } from '../src/sim/world.js';

describe('Landing', () => {
  // Upright spins of every size with nobody helping: they come down at every angle there is.
  const winds = list(72, 168, 1).map((n) => n / HZ); // one step of the clock is about 4 degrees at the landing
  const spins = new Map();
  const spun = (help, limit) => {
    const key = help + limit;
    const fly = (wind) => ({ wind, r: hit({ close: true, wind, help, limit, after: 0.1 }) });
    if (!spins.has(key)) spins.set(key, winds.map(fly));
    return spins.get(key);
  };
  const offBy = (r) => Math.abs(fromClean(r.crooked.yaw));

  for (const limit of LIMITS) {
    test(`p.46 ${limit}: you can save a landing ${LIMIT[limit].save} degrees off, and not much more`, (t) => {
      const all = spun('feet', limit);
      const saved = Math.max(...all.filter(({ r }) => !r.fell).map(({ r }) => offBy(r)));
      const lost = Math.min(...all.filter(({ r }) => r.fell).map(({ r }) => offBy(r)));
      t.diagnostic(`worst one saved ${round(saved, 1)} degrees, best one lost ${round(lost, 1)} degrees`);
      near(saved, LIMIT[limit].save, 3, 'worst landing you can save, degrees');
      over(lost, LIMIT[limit].save - 3, 'mildest landing that throws you, degrees');
    });
  }

  test('p.46 flips: the same number of degrees holds for landing on your tips or your tails', (t) => {
    for (const limit of LIMITS) {
      const saved = [];
      const lost = [];
      for (const back of [-1, 1]) {
        for (const open of list(0, 1.4, 0.05)) {
          const r = hit({ close: true, limit, help: 'feet', lean: [0, back], air: tuck(0.05, open), after: 0.1 });
          (r.fell ? lost : saved).push(Math.abs(r.crooked.tilt));
        }
      }
      const [worst, mildest] = [Math.max(...saved), Math.min(...lost)];
      t.diagnostic(`${limit}: worst flip saved ${round(worst, 1)} degrees, best one lost ${round(mildest, 1)}`);
      over(mildest, LIMIT[limit].save - 3, `${limit}: mildest flip landing that throws you`);
      under(worst, LIMIT[limit].save + 4, `${limit}: worst flip landing you can save`);
    }
  });

  test('on Cruise every spin you throw ends on a half turn if you do nothing at all up there', () => {
    // More than the 25 degrees of p.45. Whoever plays for the first time winds up, lets go and does not know about getting
    // small yet, and half of all wind-ups ended on the back of the head.
    for (const limit of LIMITS) for (const { wind, r } of spun('cruise', limit)) assert.ok(!r.fell, `${limit}, wound up ${round(wind, 3)} s: ${r.why}`);
  });

  for (const help of ['session', 'feet']) {
    const most = LANDING_HELP[help];
    test(`p.45 ${help}: the landing help turns you ${most ? `up to ${most} degrees toward clean` : 'not at all'}`, (t) => {
      let biggest = 0;
      for (const { wind, r } of spun(help, 'real')) {
        const left = r.crooked.yaw - r.helped; // where the spin alone would have put the skis
        const before = Math.abs(fromClean(left));
        biggest = Math.max(biggest, Math.abs(r.helped));
        under(Math.abs(r.helped), most + 2.5, `wound up ${round(wind, 3)} s: degrees of help`);
        // Further off than help and limit together, no help can make it a landing. Closer than that it has to.
        if (before < most + LIMIT.real.save) {
          under(offBy(r), Math.max(0, before - most) + 4, `${round(before, 0)} degrees off by itself, with help still`);
        }
      }
      t.diagnostic(`most help given: ${round(biggest, 1)} degrees`);
      if (most) over(biggest, most * 0.9, 'most help given, degrees');
    });
  }

  test('p.45 help and limits are separate: every pair saves the sum of both', (t) => {
    const rows = [];
    const wrong = [];
    for (const limit of LIMITS) {
      for (const help of ['session', 'feet']) {
        const wanted = LIMIT[limit].save + LANDING_HELP[help];
        const ridden = spun(help, limit).filter(({ r }) => !r.fell);
        const saved = Math.max(...ridden.map(({ r }) => Math.abs(fromClean(r.crooked.yaw - r.helped))));
        rows.push(`${limit} with ${help}: ${round(saved, 0)} of ${wanted}`);
        if (Math.abs(saved - wanted) > 5) wrong.push(rows.at(-1));
      }
    }
    t.diagnostic(rows.join('. '));
    assert.deepEqual(wrong, [], 'worst spin you can still ride away from, degrees');
  });

  test('p.45 Cruise helps your landing, it does not fly the trick for you', (t) => {
    // The table gives Cruise three kinds of help: one stick for both skis, grabs picked for you, and up to 25
    // degrees toward clean. So a throw with nothing done in the air has to end within 25 degrees of where it
    // ends on Both Feet. If Ziv likes it better the way it is, the bible needs a fourth line and this can go.
    const wrong = [];
    for (const [name, lean] of [['back flip', [0, -1]], ['front flip', [0, 1]]]) {
      const [bare, helped] = ['feet', 'cruise'].map((help) => hit({ close: true, help, lean, knees: 0, after: 0.1 }));
      const [a, b] = [round(bare.whole, 0), round(helped.whole, 0)];
      t.diagnostic(`${name}, hands off in the air: ${a} degrees on Both Feet, ${b} on Cruise (${helped.name || helped.why})`);
      if (Math.abs(a - b) > LANDING_HELP.cruise + 10) wrong.push(`${name}: ${Math.abs(a - b)} degrees of help`);
    }
    assert.deepEqual(wrong, []);
  });

  /** Drops onto the ground from many heights and finds the hardest one you ride away from. */
  const hardest = (o, knees) => {
    const rows = [];
    for (const drop of list(0.5, 9, 0.25)) {
      let given = false;
      const r = hit({ ...o, knees, limit: 'real', help: 'feet', after: 0.3, gust: (s, now) => {
        if (given || now < 0.12) return;
        given = true;
        s.v.y = Math.sqrt(2 * G * drop); // thrown straight up: comes down this hard on flat ground
      } });
      rows.push({ fell: r.fell, real: (r.impact * r.impact) / (2 * G), told: r.drop, why: r.why });
    }
    const ok = rows.filter((r) => !r.fell).map((r) => r.real);
    const bad = rows.filter((r) => r.fell).map((r) => r.real);
    return { rows, ok: Math.max(0, ...ok), bad: Math.min(Infinity, ...bad) };
  };
  const flats = {
    'salted snow, 2.5 m': [{ place: 'pour', flat: true, from: { x: -462, speed: 4 } }, 2.5],
    'rippled sand, 3 m': [{ place: 'shift', flat: true, from: { x: SHIFT.x - 84, speed: 9 } }, 3],
  };
  for (const [name, [plan, wanted]] of Object.entries(flats)) {
    test(`p.47 and p.50 the hardest drop you can ride away from on Real: ${name}`, (t) => {
      const soft = hardest(plan, 0.4);
      const stiff = hardest(plan, 0);
      t.diagnostic(`soft knees: ${round(soft.ok)} m is fine, ${round(soft.bad)} m is a crash`);
      t.diagnostic(`stiff legs: ${round(stiff.ok)} m is fine, ${round(stiff.bad)} m is a crash`);
      near(soft.ok, wanted, wanted * 0.15, 'hardest drop with soft knees, meters');
      over(soft.bad, soft.ok, 'nothing softer than that may crash, meters');
      under(stiff.ok, soft.ok + 1e-6, 'p.44 "squeeze gently": stiff legs must not take more than soft ones, meters');
      const landed = soft.rows.filter((r) => !r.fell);
      for (const r of landed) near(r.told, r.real, 0.12 * r.real + 0.05, 'drop the game says, measured onto flat');
    });
  }

  test('p.46 a big fall along a steep slope feels like a small one', (t) => {
    const r = hit({ limit: 'unreal' });
    const fallen = r.high + POUR.lipY - r.s.p.y;
    t.diagnostic(`fell ${round(fallen, 1)} m, felt like ${round(r.drop, 1)} m`);
    under(r.drop / fallen, 0.6, 'drop you feel against meters you fell');
  });
});

describe('Crashing', () => {
  const where = (off) => (off < 0 ? /short/i : /too far|past|over/i); // - is not there yet, + is past it
  const oneLine = (why) => {
    assert.ok(why && why.length > 8, `no reason given: "${why}"`);
    assert.ok(!why.includes('\n') && why.length <= 90, `not one line: "${why}"`);
    assert.doesNotMatch(why, /NaN|undefined|null|Infinity|\[object/, why);
  };

  test('p.68 a spin that comes down crooked: the reason has the right degrees and the right direction', (t) => {
    let checked = 0;
    const examples = new Set();
    for (const sign of [1, -1]) {
      for (const wind of list(0.08, 0.7, 0.02)) {
        const r = hit({ close: true, wind: wind * sign, help: 'feet', after: 0.1 });
        if (!r.fell) continue;
        oneLine(r.why);
        const off = fromClean(r.crooked.yaw) * sign; // + is past the landing, - is not there yet
        const said = +(r.why.match(/(\d+) degrees/) ?? [])[1];
        assert.ok(said, `no degrees in "${r.why}"`);
        near(said, Math.abs(off), 6, `"${r.why}", degrees`);
        if (Math.abs(off) < 80) assert.match(r.why, where(off), `off by ${round(off, 0)} but "${r.why}"`);
        checked++;
        examples.add(r.why);
      }
    }
    t.diagnostic(`${checked} crashes checked, such as "${[...examples].slice(0, 3).join('", "')}"`);
    over(checked, 12, 'crooked spins to check');
  });

  test('p.68 a flip that is not finished, or too finished: the same', (t) => {
    let checked = 0;
    const examples = new Set();
    for (const back of [-1, 1]) {
      for (const open of list(0, 1.6, 0.08)) {
        const r = hit({ close: true, lean: [0, back], help: 'feet', air: tuck(0.05, open), after: 0.1 });
        if (!r.fell) continue;
        oneLine(r.why);
        const off = r.crooked.tilt * -back; // a back flip turns tips up, so tips up is too far
        checked++;
        if (Math.abs(off) > 90 && /upside down|head/i.test(r.why)) continue; // says it all without a number
        const said = +(r.why.match(/(\d+) degrees/) ?? [])[1];
        assert.ok(said, `off by ${round(off, 0)} degrees, but "${r.why}" has no degrees`);
        near(said, Math.abs(off), 8, `"${r.why}", degrees`);
        if (Math.abs(off) < 150) assert.match(r.why, where(off), `off by ${round(off, 0)} but "${r.why}"`);
        examples.add(r.why);
      }
    }
    t.diagnostic(`${checked} crashes checked, such as "${[...examples].slice(0, 3).join('", "')}"`);
    over(checked, 8, 'crooked flips to check');
  });

  test('p.68 "Popped 90 ms late, landed 40 degrees short": a bad pop is part of the reason, a good one is not', (t) => {
    const throwIt = (letGo, wind, open) => hit({ close: true, letGo, windLetGo: 0, wind, help: 'feet', after: 0.1, air: tuck(0.12, open) });
    // The pop is only to blame if the same hands land it with a good one.
    const crash = (letGo) => {
      for (const open of [0.9, 1.2, 1.5]) {
        for (const wind of list(0.3, 0.7, 0.04)) {
          if (letGo !== 0 && throwIt(0, wind, open).fell) continue;
          const r = throwIt(letGo, wind, open);
          if (r.fell && /short/i.test(r.why)) return r.why;
        }
      }
      return '';
    };
    const [late, early, good] = [crash(0.09), crash(-0.1), crash(0)];
    t.diagnostic(`late: "${late}". early: "${early}". on time: "${good}"`);
    assert.match(late, /late/i);
    near(+(late.match(/(\d+) ms/) ?? [])[1], 90, 10, 'milliseconds late in the reason');
    assert.match(early, /early/i);
    near(+(early.match(/(\d+) ms/) ?? [])[1], 100, 10, 'milliseconds early in the reason');
    assert.doesNotMatch(good, /popped/i, 'a perfect pop must not be blamed');
  });

  test('p.68 too big a drop is called that, with the meters', (t) => {
    let given = false;
    const r = hit({ flat: true, from: { x: -462, speed: 4 }, after: 0.3, gust: (s, now) => {
      if (given || now < 0.12) return;
      given = true;
      s.v.y = Math.sqrt(2 * G * 5);
    } });
    t.diagnostic(`"${r.why}" for ${round((r.impact * r.impact) / (2 * G), 1)} m`);
    assert.ok(r.fell, 'a 5 m drop onto flat snow has to throw you on Real');
    oneLine(r.why);
    assert.doesNotMatch(r.why, /past|short/i, 'this was a hop on level ground, 120 m after the jump');
    const meters = +(r.why.match(/(\d+(\.\d+)?) ?m/) ?? [])[1];
    near(meters, (r.impact * r.impact) / (2 * G), 0.6, 'meters in the reason');
  });

  test('p.68 you are back at your marker in 1.5 seconds, every time, without pressing anything', (t) => {
    const waits = [];
    const crashes = {
      'half a spin on Pour': list(0.3, 0.5, 0.04).map((wind) => ({ wind })),
      'a lazy flip on Pour': list(0.4, 0.8, 0.1).map((y) => ({ lean: [0, -y] })),
      'half a flip on the dune': list(0.4, 0.8, 0.1).map((y) => ({ place: 'shift', lean: [0, -y] })),
    };
    for (const [name, plans] of Object.entries(crashes)) {
      for (const plan of plans) {
        const r = hit({ ...plan, help: 'feet', after: 3 });
        const [fall] = r.heard('fall');
        if (!fall || r.grade) continue; // landed it after all
        const back = r.heard('clear').find((e) => e.t > fall.t)?.t ?? Infinity;
        waits.push(`${name}: ${round(back - fall.t, 2)} s`);
        under(back - fall.t, 1.5 + 2 / HZ, `${name}: seconds until you ski again`);
        break;
      }
    }
    t.diagnostic(waits.join(', '));
    over(waits.length, 3, 'crashes to watch');
  });
});

test('p.58 and p.68 every name and every reason heard here is whole', checkWords);
