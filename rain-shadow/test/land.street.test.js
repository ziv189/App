// The Servants' Stairs and Seven Courses: everybody has to get down, slow and fast, in flow and without it, and the steel
// has to lead from one thing to the next.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { rider } from '../tools/links.mjs';
import { makeRandom } from '../src/sim/random.js';
import { frame } from '../src/sim/land/frames.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import { marks as courses, MENU } from '../src/sim/land/regions/park-seven.js';
import { marks as street, STREET, TOWELS } from '../src/sim/land/regions/park-stairs.js';
import * as W from '../src/sim/world.js';

const falls = (r) => r.events.filter((e) => e.what === 'falls').map((e) => `${e.X}, ${e.Z}: ${e.more}`);
const steel = (r) => r.events.filter((e) => e.what === 'rail').map((e) => e.more.split(' ').slice(2).join(' '));
const LINES = { seven: { f: frame(MENU.x, MENU.z, MENU.faces), faces: MENU.faces, end: courses.dessert + 20 }, stairs: { f: frame(STREET.x, STREET.z, STREET.faces), faces: STREET.faces, end: street.deck + 30 } };

/** Straight down a lane, `t` meters to the right of the middle. */
function down(key, t, { help = 'session', rush = 0, pop = false, speed = 9, from = 2, to = null, look = null } = {}) {
  const { f, faces, end } = LINES[key];
  const at = (s) => [mapX(f.px(s, t)), mapZ(f.pz(s, t))];
  const goal = to ?? end;
  return ride({ from: [...at(from), faces, speed], way: [at(from + 20), at(goal + 40)], help, pop, seconds: 90, stop: (s) => f.s(s.p.x, s.p.z) > goal, hands: (pad, s) => { s.rush = rush; look?.(s); } });
}

test('Seven Courses: the same line works for everybody, and every jump is a jump', () => {
  for (const help of ['cruise', 'session', 'feet']) for (const rush of [0, 1]) for (const pop of [false, true]) for (const speed of [5, 10]) {
    const r = down('seven', 0, { help, rush, pop, speed });
    assert.deepEqual(falls(r), [], `${help}, flow ${rush}, pop ${pop}, ${speed} m/s`);
    const big = r.events.filter((e) => e.what === 'lands' && Number(e.more.match(/([\d.]+) s in the air/)[1]) > 1.15);
    assert.ok(big.length >= 3, `${help}, flow ${rush}, pop ${pop}: only ${big.length} jumps`);
  }
});

test('Seven Courses: you come to the steel at nearly the same speed, however you started', () => {
  const at = (speed, rush) => down('seven', 0, { speed, rush, to: courses.salad - 30 }).s.speed;
  assert.ok(Math.abs(at(4, 0) - at(14, 0)) < 1, 'slow and fast');
  assert.ok(at(9, 0) > 10 && at(9, 1) < 17, `${at(9, 0)} and ${at(9, 1)} m/s`);
});

test('Seven Courses: the easy and the hard side of every part lead from one thing to the next', () => {
  const parts = [[2, courses.soup - 12], [courses['soup ends'] + 8, courses.fish - 12], [courses['fish ends'] + 8, courses.roast - 12]];
  for (const [t, count] of [[-10.5, [2, 3, 2]], [0, [2, 3, 2]], [10.5, [2, 1, 1]]]) for (const help of ['cruise', 'session', 'feet']) for (const rush of [0, 1]) {
    parts.forEach(([from, to], i) => {
      const r = down('seven', t, { from, to, help, rush, speed: i ? 17 : 9 });
      assert.deepEqual(falls(r), [], `${help}, flow ${rush}, ${t} m to the right, part ${i}`);
      assert.ok(steel(r).length >= count[i], `${help}, flow ${rush}, ${t} m to the right, part ${i}: only ${steel(r)}`);
    });
  }
});

test('one combination from the top of Seven Courses into Potluck', () => {
  let longest = 0;
  for (let n = 0; n < 6; n++) {
    const r = rider({ place: 'seven', help: 'session', limit: 'real', random: makeRandom(5000 + n), skill: n % 3, seconds: 90, meters: 840 });
    longest = Math.max(longest, ...r.combos.map((c) => c.long));
  }
  assert.ok(longest > 52, `only ${longest.toFixed(0)} s`);
});

test('the stairs: whoever rides down them is slower and shaken, and still on his feet', () => {
  let shaken = 0;
  const r = down('stairs', 3.6, { from: street.first - 4, speed: 4, to: street['first foot'] + 2, look: (s) => { shaken = Math.max(shaken, s.shaky); } });
  assert.deepEqual(falls(r), []);
  const snow = down('stairs', 13, { from: street.first - 4, speed: 4, to: street['first foot'] + 2 });
  assert.ok(r.s.speed < snow.s.speed - 1, `${r.s.speed} m/s on the steps, ${snow.s.speed} beside them`);
  assert.ok(shaken > 0.6, `shaken ${shaken}`);
});

test('the stairs: a big jump must not end on them', () => {
  const { f, faces } = LINES.stairs;
  const s = street.third + 1;
  const r = ride({
    from: [mapX(f.px(s, 3.6)), mapZ(f.pz(s, 3.6)), faces, 3], seconds: 3,
    hands(pad, k, t) { if (t === 0) { k.p.y += 3.2; k.base.y += 3.2; } },
  });
  assert.equal(r.events[0].what, 'leaves');
  assert.match(falls(r)[0] ?? '', /Fell/);
});

test('the stairs: every lane, slow and fast, in flow and without it', () => {
  for (const help of ['cruise', 'session', 'feet']) for (const rush of [0, 1]) for (const t of [-14, -6.9, -3.4, 0, TOWELS[1], 6.9, 9.2]) for (const speed of [4, 9]) {
    const r = down('stairs', t, { help, rush, speed });
    assert.deepEqual(falls(r), [], `${help}, flow ${rush}, ${t} m to the right, ${speed} m/s`);
  }
});

test('the stairs: from rail to rail, from ledge to rail, and over the roof', () => {
  for (const help of ['cruise', 'session', 'feet']) {
    assert.deepEqual(steel(down('stairs', TOWELS[0], { help, from: street['first foot'] + 4, speed: 11 })).slice(0, 2), ['the clothes rail', 'the towel rail'], help);
    assert.deepEqual(steel(down('stairs', TOWELS[1], { help, from: street['first foot'] + 4, speed: 11 })).slice(0, 2), ['a stone bench', 'the other towel rail'], help);
    const middle = steel(down('stairs', 0, { help })); // on Cruise one of the two handrails pulls you over as well
    for (const name of ['the banister', 'the ironing table', 'the double kink']) assert.ok(middle.includes(name), `${help}: ${middle}`);
    assert.ok(steel(down('stairs', -4.2, { help })).includes('the gutter'), help);
  }
  // In the middle you really are on the roof, and not beside the house.
  const { f } = LINES.stairs;
  assert.equal(W.standsAt(f.px(street.hut + 4, 0), f.pz(street.hut + 4, 0)), 'The Kitchen');
});

test('the ways in and out are open', () => {
  const ways = [
    [[1451, 2966, 200, 5], [[1446, 2979], [1431, 2986], [1414, 2984], [1394, 2974], [1374, 2970], [1356, 2974], [1340, 2984], [1310, 2999]]],
    [[1160, 3079, 242, 14], [[1140, 3089], [1126, 3097], [1110, 3118], [1100, 3150], [1097, 3190], [1092, 3232]]],
    [[2410, 3630, 190, 6], [[2398, 3652], [2392, 3696], [2378, 3744], [2358, 3794], [2334, 3830], [2302, 3849], [2270, 3850]]],
    [[1600, 3850, 270, 13], [[1540, 3850], [1508, 3849], [1474, 3841], [1440, 3821], [1405, 3800]]],
  ];
  for (const [from, way] of ways) for (const help of ['cruise', 'session']) {
    const r = ride({ from, way, help, seconds: 60 });
    assert.deepEqual(falls(r), [], `from ${from}`);
    const [X, Z] = way.at(-1);
    assert.ok(Math.hypot(r.s.p.x - gx(X), r.s.p.z - gz(Z)) < 14, `from ${from}: got to ${mapX(r.s.p.x).toFixed(0)}, ${mapZ(r.s.p.z).toFixed(0)}`);
  }
});

test('no tree stands on either of them', () => {
  for (const key of ['seven', 'stairs']) {
    const { f, end } = LINES[key];
    for (let s = -10; s < end + 20; s += 3) for (let t = -17; t <= 17; t += 3) assert.equal(W.treeAt(f.px(s, t), f.pz(s, t), 0.8)?.name === 'tree', false, `${key}: a tree ${s} m down, ${t} to the right`);
  }
});
