// The points: from 100 for the smallest trick to over a million for a run without a pause, and only for things you
// really did. Here a skier of paper says what it did, so that every number can be checked by hand.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { CLOCK, FLOW_AT, FLOW_LASTS, FLOW_TIMES, makeScore, worth, difficulty } from '../src/sim/score.js';

function paper() {
  const hand = () => ({ hold: 0 });
  return {
    time: 0, tick: 0, mode: 0, speed: 14, rush: 0, sand: false, going: 0, switched: false, dragL: 0, dragR: 0, edgeL: 0, edgeR: 0, slipL: 0, slipR: 0,
    p: { x: 0, y: 0, z: 0 }, grab: [hand(), hand()], grabs: [], feet: { lx: 0, ly: 0, rx: 0, ry: 0 }, airTime: 0,
    last: { air: 0, degrees: 0, popError: 0 }, flight: { dips: 0, turns: 0, dipsSeen: 0, dir: 1, switched: false, wall: false, hand: 0, fromRail: false },
  };
}
function run() {
  const s = paper();
  const score = makeScore(s);
  const heard = [];
  score.on = (type, item) => heard.push([type, type === 'scored' ? { ...item } : type === 'flow' ? item : type === 'flowend' ? null : item.points]);
  const wait = (seconds) => {
    for (let i = 0; i < seconds * 240; i++) {
      s.time += 1 / 240;
      s.tick++;
      score.step();
    }
  };
  /** One jump: what it is called, how far round, how many flips, how long, with a hand on the ski or not. */
  const jump = (name, { degrees = 0, flips = 0, air = 1.5, grab = true, grade = 'stomped', switched = false, dir = 1, pop = 0 } = {}) => {
    const f = s.flight;
    Object.assign(f, { turns: (degrees - flips * 360) * dir, dips: flips * 360, dipsSeen: flips, dir, switched });
    score.tell('takeoff', 1);
    s.mode = 1;
    s.grab[1].hold = grab ? 1 : 0;
    s.feet.lx = grab ? 0.8 : 0;
    wait(air);
    s.grab[1].hold = 0;
    s.feet.lx = 0;
    s.mode = 0;
    Object.assign(s.last, { air, degrees, popError: pop });
    score.tell('land', 1, grade, name);
  };
  /** Double corks, every one with another name, until the combination has come this far. */
  let corks = 0;
  const until = (level) => {
    for (let i = 0; score.flow.level < level && i < 60; i++) jump(`Double cork ${corks++}`, { degrees: 1080, flips: 2, dir: i % 2 ? -1 : 1, air: 2.4 });
    assert.equal(score.flow.level, level);
  };
  return { s, score, heard, wait, jump, until };
}

test('p.57 difficulty: 10 for every 180, 25, 35, 45 for the flips, 10 for switch', () => {
  assert.equal(difficulty({ degrees: 180, flips: 0 }), 10);
  assert.equal(difficulty({ degrees: 1080, flips: 2 }), 60 + 25 + 35);
  assert.equal(difficulty({ degrees: 1440, flips: 3, switched: true }), 80 + 25 + 35 + 45 + 10);
  assert.equal(worth(10), 100);
  assert.ok(worth(120) > 4000 && worth(120) < 4400);
});

test('a clean 180 without a grab is about 100, and nothing at all is nothing', () => {
  const { jump, score } = run();
  jump('Left 180', { degrees: 180, air: 0.8, grab: false, grade: 'clean', pop: 0 });
  assert.ok(score.combo.sum >= 70 && score.combo.sum <= 130, String(score.combo.sum));
  const other = run();
  other.score.tell('land', 0.1, '', '');
  assert.equal(other.score.combo.on, false);
});

test('a better landing, a grab and more air are worth more', () => {
  const of = (o) => {
    const r = run();
    r.jump('Left 540', { degrees: 540, ...o });
    return r.score.combo.sum;
  };
  assert.ok(of({}) > of({ grade: 'clean' }) && of({ grade: 'clean' }) > of({ grade: 'sketchy' }));
  assert.ok(of({}) > of({ grab: false }) * 1.5);
  assert.ok(of({ air: 3 }) > of({ air: 1.2 }));
});

test('every new thing raises the multiplier, the same again does not and is worth half', () => {
  const { jump, score, heard } = run();
  jump('Left 360', { degrees: 360 });
  jump('Left 360', { degrees: 360 });
  assert.equal(score.combo.times, 1);
  const [a, b] = heard.filter(([t]) => t === 'scored').map(([, i]) => i.base);
  assert.ok(Math.abs(b - a / 2) <= 10, `${a} and then ${b}`);
  jump('Right 360', { degrees: 360, dir: -1 });
  jump('Back flip', { degrees: 360, flips: 1 });
  assert.equal(score.combo.times, 3);
  assert.equal(score.combo.points, score.combo.sum * 3);
});

test('on the snow the clock runs, and links wind it up again', () => {
  const { s, jump, wait, score } = run();
  jump('Left 360', { degrees: 360 });
  wait(CLOCK * 0.8);
  assert.ok(score.combo.on && score.combo.left < 0.25);
  s.switched = true;
  wait(1.5);
  assert.ok(score.combo.on && score.combo.left > 0.5, 'riding switch keeps it alive');
  s.switched = false;
  wait(CLOCK + 0.5);
  assert.equal(score.combo.on, false);
  assert.ok(score.total > 0, 'and what the clock ends is yours');
});

test('a fall takes the combination and the flow, but not what is already yours', () => {
  const { jump, wait, score, s, until } = run();
  jump('Left 360', { degrees: 360 });
  wait(CLOCK + 1);
  const mine = score.total;
  until(2);
  wait(4);
  assert.ok(score.flow.on && s.rush === 1.5);
  score.tell('fall', 3, 'heading', 0);
  assert.equal(score.total, mine);
  assert.equal(score.flow.on, false);
  assert.equal(score.combo.on, false);
  score.tell('back', 0);
  assert.equal(score.total, mine);
});

test('flow piles up: 50,000, 150,000, 400,000 and a million before flow, three, five, ten and twenty times, and everything a tenth faster each', () => {
  const { score, heard, wait, until, s } = run();
  assert.deepEqual([score.flow.level, score.flow.times, score.flow.next], [0, 1, 50000]);
  for (const [level, [from, times, next, rush]] of [[50000, 3, 150000, 1], [150000, 5, 400000, 1.5], [400000, 10, 1000000, 2], [1000000, 20, 0, 2.5]].entries()) {
    until(level + 1);
    const { combo, flow } = score;
    assert.deepEqual([flow.times, flow.next, flow.on, flow.left], [times, next, true, 1]);
    assert.ok(combo.raw >= from && combo.raw === combo.sum * combo.times, `${combo.raw} at level ${level + 1}`);
    assert.equal(combo.points, combo.raw * times);
    wait(2.6);
    assert.equal(s.rush, rush);
  }
  assert.deepEqual(heard.filter(([t]) => t === 'flow').map(([, level]) => level), [1, 2, 3, 4]);
});

test('two levels at once are told once, and only the higher one', () => {
  const { score, heard, jump } = run();
  score.by = 60;
  jump('Double cork', { degrees: 1080, flips: 2, air: 2.4 });
  assert.ok(score.flow.level >= 2);
  assert.deepEqual(heard.filter(([t]) => t === 'flow'), [['flow', score.flow.level]]);
});

test('flow runs out: what is running is yours with it, and then all of it is over', () => {
  const { score, heard, wait, until, s, jump } = run();
  until(2);
  const { raw } = score.combo;
  s.switched = true; // something that keeps the combination alive, and not flow
  for (let i = 0; i < 60 && score.flow.on; i++) {
    s.dragL = i % 2;
    wait(1);
  }
  assert.equal(score.flow.on, false);
  assert.ok(score.total >= raw * 5, `${score.total} from ${raw}`);
  assert.deepEqual([score.flow.level, score.flow.times, score.flow.next], [0, 1, FLOW_AT[1]]);
  assert.equal(heard.filter(([t]) => t === 'flowend').length, 1);
  jump('Left 360', { degrees: 360 });
  assert.equal(score.combo.points, score.combo.raw, 'and the next one begins without it');
  s.switched = false;
  s.dragL = 0;
  wait(10);
  assert.equal(s.rush, 0);
});

test('no level lives on one easy jump and the marker, or on all the small things in turn', () => {
  for (const level of [1, 2, 3, 4]) {
    const { jump, wait, score, until } = run();
    until(level);
    for (let lap = 0; lap < 30 && score.flow.on; lap++) {
      wait(5);
      score.tell('back', 0);
      jump('Left 360', { degrees: 360 });
    }
    assert.equal(score.flow.on, false, `the marker, level ${level}`);

    const small = run();
    small.until(level);
    const { s } = small;
    const things = [{ pressed: 1, pressing: -1 }, { dragL: 1 }, { pressed: 1, pressing: 1 }, { dragL: 1, dragR: 1 }, { switched: true }, { hard: 1 }];
    let seconds = 0;
    for (; seconds < 200 && small.score.flow.on; seconds++) {
      const thing = things[seconds % things.length];
      const before = Object.fromEntries(Object.keys(thing).map((k) => [k, s[k]]));
      Object.assign(s, thing);
      small.wait(0.8);
      Object.assign(s, before);
      small.wait(0.2);
    }
    assert.ok(seconds < FLOW_LASTS * 2.2, `the small things, level ${level}: ${seconds} s`);
  }
});

test('nobody flies into the gorge with a combination and keeps it', () => {
  const { jump, score, s } = run();
  jump('Left 360', { degrees: 360 });
  s.mode = 2; // that is where the end of the map puts you
  score.tell('back', 3);
  assert.equal(score.total, 0);
});

test('a million is there, for a whole run of hard and different things, and for nothing less', () => {
  const great = run();
  const line = [
    ['Left double cork 1080 mute', 1080, 2, 2.4], ['Right double cork 1260 safety', 1260, 2, 2.6], ['Double back flip tail', 720, 2, 2.3],
    ['Switch left cork 720 japan', 720, 1, 2], ['Right triple cork 1440 mute', 1440, 3, 3.3], ['Left 1080 blunt', 1080, 0, 2.6], ['Left triple cork 1620 safety', 1620, 3, 3.5],
  ];
  for (const [i, [name, degrees, flips, air]] of line.entries()) {
    great.jump(name, { degrees, flips, air, dir: i % 2 ? -1 : 1, switched: name.startsWith('Switch') });
    great.s.switched = i % 2 === 0;
    great.s.dragL = i % 3 === 0 ? 1 : 0;
    great.wait(1.2);
    great.s.switched = false;
    great.s.dragL = 0;
    great.wait(0.8);
  }
  great.wait(12);
  assert.ok(great.score.total > 1e6, String(great.score.total));

  const fine = run();
  for (const [i, n] of ['Left 360 safety', 'Right 360 mute', 'Back flip', 'Left 540'].entries()) fine.jump(n, { degrees: [360, 360, 360, 540][i], flips: i === 2 ? 1 : 0, dir: i % 2 ? -1 : 1, air: 1.5, grade: 'clean' });
  fine.wait(12);
  assert.ok(fine.score.total > 2000 && fine.score.total < 40000, String(fine.score.total));
});

test('a real run down Starters: every jump counts, and the same run gives the same points', () => {
  const once = () => {
    let score = null;
    const r = ride({
      place: 'starters', pop: true, help: 'cruise', seconds: 30,
      hands(pad, s) {
        if (!score) {
          score = makeScore(s);
          const { on } = s;
          s.on = (t, a, b, c) => {
            on(t, a, b, c);
            score.tell(t, a, b, c);
          };
        }
        score.step();
        if (s.mode === 1 && s.airTime > 0.25 && s.landIn > 0.5) pad.rt = 1;
      },
    });
    score.bank();
    return [score.total, r.events.filter((e) => e.what === 'lands').length];
  };
  const [points, jumps] = once();
  assert.ok(jumps >= 4);
  assert.ok(points > 500 && points < 20000, String(points));
  assert.deepEqual(once(), [points, jumps]);
});
