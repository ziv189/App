// What a trick is called, and what a hand on a ski is called.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkWords, clamp, cross, dice, firstLanded, hit, list, names, near, over, tuck, turned,
} from './coach.js';

describe('Trick names', () => {
  const lands = (plan) => list(0, 1.8, 0.08).map((open) => ({ close: true, after: 0.1, ...plan, air: tuck(0.05, open) }));

  // p.53, the picture "Wind-up and lean pick the trick". Wind-up 0, half or full; lean read off the chart.
  const chart = [
    ['Front flip', 0, [0, 1], /front flip/i],
    ['Straight air', 0, null, /^straight air$/i],
    ['Back flip', 0, [0, -1], /back flip/i],
    ['Misty', 0.35, [0, 0.9], /misty/i],
    ['Flatspin', 0.35, [0, -0.5], /flatspin/i],
    ['Rodeo', 0.35, [0, -0.9], /rodeo/i],
    ['Bio', 0.7, [0, 0.45], /bio/i],
    ['Upright spin', 0.7, null, /^(left|right) \d+$/i],
    ['Cork', 0.7, [0, -0.45], /cork/i],
    ['Lincoln loop', 0, [1, 0], /lincoln loop/i],
    ['Lincoln loop, other side', 0, [-1, 0], /lincoln loop/i],
  ];
  for (const [trick, wind, lean, wanted] of chart) {
    test(`p.53 wind-up and lean pick the trick: ${trick}`, (t) => {
      const seen = new Set();
      for (const limit of ['real', 'pushed']) {
        for (const plan of lands({ wind, lean, limit, help: 'session' })) {
          const r = hit(plan);
          if (!r.fell) seen.add(r.name);
        }
      }
      t.diagnostic(`landed: ${[...seen].join(', ') || 'nothing'}`);
      over(seen.size, 1, `${trick}: ways to land it on Pour, Real or Pushed`);
      for (const name of seen) assert.match(name, wanted);
    });
  }

  /** Tries plans until one lands the wanted trick. Tells what else landed on the way. */
  const reach = (t, plans, wanted) => {
    const seen = new Map();
    const r = firstLanded(plans, (one) => {
      seen.set(one.name, (seen.get(one.name) ?? 0) + 1);
      return wanted.test(one.name);
    });
    const others = [...seen].map(([name, n]) => `${name} x${n}`).join(', ') || 'nothing';
    t.diagnostic(r ? `"${r.name}", ${r.grade}` : `not in ${plans.length} tries. Landed instead: ${others}`);
    return r;
  };
  /** Crossed skis and the right hand on the left one, small until `open` seconds before the landing. */
  const mute = (open, other = 0) => (pad, now, s) => {
    if (now < 0.1 || s.landIn < open) return;
    [pad.lx, pad.rx, pad.rt, pad.lt] = [0.8, -0.8, 1, other];
  };
  /** Every wind-up with every lean, and every moment to open up again. */
  const grid = (winds, leans, opens, air) => winds.flatMap((wind) => leans.flatMap((lean) => (
    opens.map((open) => ({ close: true, after: 0.1, wind, lean, air: air(open) })))));

  test('p.44 one trick from start to finish: a left double cork 1080 mute, by the book', (t) => {
    // A full wind-up, both sticks back and to the left for the last meter or two, let go of everything at the
    // lip, cross the sticks, right trigger, open up near the end, soft knees.
    const leans = [[-0.7, -0.7], [-0.5, -0.5], [-0.35, -0.6], [-0.9, -0.4], [-0.25, -0.9]];
    const ways = grid([0.75], leans, list(0.15, 1.15, 0.05), (open) => mute(open));
    const plans = [0.07, 0.2].flatMap((leanFor) => ways.map((way) => ({ ...way, leanFor })));
    const r = reach(t, plans, /^left double cork 1080 mute$/i);
    assert.ok(r, 'nobody who follows the recipe on p.44 lands a left double cork 1080 mute on Real');
  });

  // p.67, the steps of the ladder that name Pour, and p.55, insane trick number 1. Back and left are minus.
  const safety = (pad, now) => (now > 0.3 && now < 1.2 ? (pad.lt = 1) : 0);
  const open = (from) => tuck(0.05, from);
  const ladder = [
    ['p.67 step 3: 360 safety', /^left 360 safety$/i,
      () => list(0.14, 0.5, 0.01).map((wind) => ({ close: true, wind, air: safety }))],
    ['p.67 step 8: misty 900 or bio 900', /^left (misty|bio) 900$/i,
      () => grid([0.45, 0.6, 0.7], [[0, 0.45], [0, 0.95]], list(0.05, 1.5, 0.05), open)],
    ['p.67 step 10: double cork 1080', /^left double cork 1080$/i,
      () => grid([0.7, 0.55], [[-0.7, -0.7], [-0.9, -0.4], [0, -0.7], [0, -0.45]], list(0.3, 1.8, 0.05), open)],
    ['p.55 number 1 and p.67 step 11: triple cork 1440 mute', /^left triple cork 1440 mute$/i,
      () => grid([0.7, 0.5, 0.3], [[-0.7, -0.7], [0, -1], [0, -0.65]], list(0, 0.6, 0.04), (end) => mute(end, 0.85))],
  ];
  for (const [name, wanted, plans] of ladder) {
    test(`${name} can be done on Pour on Real`, (t) => {
      assert.ok(reach(t, plans(), wanted), `${name}: no way found`);
    });
  }

  test('p.58 a name counts what the body really did: degrees and dips', () => {
    const flips = { double: 2, triple: 3, quad: 4, quint: 5, sextuple: 6, septuple: 7 };
    let checked = 0;
    const throws = [
      [0.2, null], [0.45, null], [0.7, null], [0, [0, -1]], [0, [0, 1]], [0.7, [0, -0.45]], [0.35, [0, -0.9]],
    ];
    for (const [wind, lean] of throws) {
      for (const plan of lands({ wind, lean, help: 'feet', limit: 'pushed' })) {
        const r = hit(plan);
        if (r.fell) continue;
        checked++;
        const degrees = +(r.name.match(/\d+/) ?? [0])[0];
        const said = Object.entries(flips).find(([word]) => r.name.toLowerCase().includes(word));
        const dips = said ? said[1] : /cork|flip|misty|rodeo|bio|flatspin|loop/i.test(r.name) ? 1 : 0;
        if (!lean) near(degrees, r.whole + Math.abs(r.ahead), 90, `${r.name}: degrees turned`);
        if (!wind && lean) near(dips, Math.abs(r.flipped) / 360, 0.5, `${r.name}: flips turned`);
        near(dips, r.dips, 0.1, `${r.name}: dips counted`);
      }
    }
    over(checked, 12, 'landings to compare');
  });

  test('p.58 riding in backward is called switch, and comes first', (t) => {
    const from = { x: -290, speed: 8.5, switched: true };
    const seen = new Set();
    for (const wind of [0, 0.3, 0.5, 0.7]) {
      for (const lean of [null, [0, -1], [0, 1]]) {
        for (const plan of list(0, 1.6, 0.2).map((open) => ({ from, wind, lean, help: 'cruise', air: tuck(0.05, open) }))) {
          const r = hit(plan);
          if (!r.fell && r.name) seen.add(r.name);
        }
      }
    }
    t.diagnostic(`landed: ${[...seen].join(', ')}`);
    over(seen.size, 3, 'switch tricks landed');
    for (const name of seen) assert.match(name, /^switch /i);
  });

  test('p.58 landing backward leaves you riding switch', () => {
    const r = firstLanded(list(0.05, 0.4, 0.01).map((wind) => ({ close: true, wind })), (one) => /\b180\b/.test(one.name));
    assert.ok(r, 'no 180 could be landed');
    assert.equal(r.s.switched, true);
  });
});

describe('Grabs', () => {
  // p.53 and p.54, written for the right hand: [left foot x, y, right foot x, y, triggers].
  // x is to the right, y is forward. "Skis crossed": left foot to the right, right foot to the left.
  const table = {
    safety: [0, 0, 0, 0, 'one'],
    mute: [0.8, 0, -0.8, 0, 'one'],
    japan: [0, -0.9, 0, 0, 'one'],
    critical: [0, 0.9, 0, 0, 'one'],
    tail: [0, -0.6, 0, -0.6, 'one'],
    blunt: [0, -1, 0, -1, 'one'],
    nose: [0, 0, 0, 0.9, 'one'],
    'truck driver': [0, 0.9, 0, 0.9, 'both'],
    'bow and arrow': [0, 0.9, 0, -0.7, 'both'],
    stalefish: [0.7, -0.7, 0.7, -0.7, 'one'],
  };
  const reach = (feet, triggers, hand, help, from = 0.35, to = 1.4) => (pad, now) => {
    if (now < from - 0.2 || now > to) return;
    const [lx, ly, rx, ry] = hand === 'right' ? feet : [-feet[2], feet[3], -feet[0], feet[1]];
    Object.assign(pad, { lx, ly, rx, ry });
    if (now < from) return;
    if (triggers === 'both') pad.lt = pad.rt = 1;
    else pad[hand === 'right' ? 'rt' : 'lt'] = 1;
  };
  const grabbed = (r) => r.name.toLowerCase().replace(/^straight air ?/, '');

  for (const [name, [lx, ly, rx, ry, triggers]] of Object.entries(table)) {
    test(`p.54 grab: ${name}, with either hand, and with a thumb that is a bit off`, (t) => {
      const thumb = dice(name.length * 31);
      const wrong = [];
      let right = 0;
      let tries = 0;
      for (const hand of ['right', 'left']) {
        for (const help of ['session', 'feet']) {
          const r = hit({ close: true, help, air: reach([lx, ly, rx, ry], triggers, hand, help), after: 0.1 });
          if (r.fell || grabbed(r) !== name) wrong.push(`${hand} hand, ${help}: "${r.name || r.why}"`);
        }
        for (let i = 0; i < 12; i++) {
          const feet = [lx, ly, rx, ry].map((v) => clamp(v + thumb.bell(0, 0.1), -1, 1));
          const r = hit({ close: true, help: 'feet', air: reach(feet, triggers, hand), after: 0.1 });
          tries++;
          if (grabbed(r) === name) right++;
        }
      }
      t.diagnostic(`${right} of ${tries} sloppy tries are still a ${name}`);
      assert.deepEqual(wrong, []);
      over(right / tries, 0.8, `share of sloppy tries that are still a ${name}`);
    });
  }

  test('p.44 only a full squeeze takes hold of a ski, half a squeeze is just a tuck', () => {
    const r = hit({ air: (pad, now) => (now > 0.3 && now < 1.4 ? (pad.rt = 0.6) : 0) });
    assert.match(r.name, /^straight air$/i);
    assert.equal(r.heard('grab').length, 0);
  });

  test('p.45 Cruise picks a grab for you, with either hand and with both', (t) => {
    const seen = [];
    for (const keys of [['rt'], ['lt'], ['lt', 'rt']]) {
      const r = hit({ help: 'cruise', air: (pad, now) => now > 0.3 && now < 1.4 && keys.forEach((k) => (pad[k] = 1)) });
      assert.ok(!r.fell, r.why);
      seen.push(grabbed(r));
      over(r.heard('grab').length, 1, `grabs with ${keys}`);
      const known = [...Object.keys(table), 'double safety'];
      assert.ok(known.includes(grabbed(r)), `"${r.name}" is not a grab from the table`);
    }
    t.diagnostic(`right, left, both: ${seen.join(', ')}`);
  });

  test('p.53 swap grabs: let go, move your feet, take hold again', (t) => {
    const first = reach(table.safety.slice(0, 4), 'one', 'right', '', 0.3, 0.8);
    const second = reach(table.nose.slice(0, 4), 'one', 'right', '', 1.15, 1.7);
    const r = hit({ air: (pad, now) => (now < 0.9 ? first(pad, now) : second(pad, now)) });
    t.diagnostic(`"${r.name}"`);
    assert.ok(!r.fell, r.why);
    assert.equal(r.heard('grab').length, 2, 'grabs told');
    assert.match(r.name, /safety.*nose/i);
  });

  test('p.44 holding a ski makes you small, so you turn faster', () => {
    const open = hit({ wind: 0.7, help: 'feet', knees: 0 });
    const mute = hit({ wind: 0.7, help: 'feet', knees: 0, air: reach([0.8, 0, -0.8, 0], 'one', 'right', '', 0.2, 1.6) });
    over(Math.abs(mute.spun) / Math.abs(open.spun), 1.1, 'turn while holding a mute against hands free');
  });
});

test('p.58 and p.68 every name and every reason heard here is whole', checkWords);
