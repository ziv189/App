// The south side of Salt Lick Park: every landing has to lead into the next jump, for people who ride straight and for people
// who do not, and the one huge gap has to be possible, but only just.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import * as W from '../src/sim/world.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';

const LANES = ['starters', 'mains', 'flambe', 'lastcall'];
const flights = (r, from = 0) => r.events.filter((e) => e.what === 'lands').map((e) => Number(e.more.match(/([\d.]+) s in the air/)[1])).filter((t) => t > from);
const falls = (r) => r.events.filter((e) => e.what === 'falls').map((e) => `${e.X}, ${e.Z}: ${e.more}`);
const before = (X) => (s) => s.p.x < gx(X);

/** Someone who starts `t` meters beside the middle and `off` degrees crooked, and never holds the stick quite still. */
function person(key, { t = 0, off = 0, help = 'session', pop = false, crouch = false, end = 1200 }) {
  const p = W.PLACES[key];
  const X = mapX(p.x);
  const Z = mapZ(p.z);
  return ride({
    from: [X, Z + t, 270 + off, p.speed], way: [[X - 60, Z], [1100, Z]], help, pop, seconds: 40, stop: before(end),
    hands(pad, s, time) {
      if (s.mode !== 0) return;
      if (s.lipIn > 0.35) pad.lx = Math.max(-1, Math.min(1, pad.lx + 0.22 * Math.sin(time * 2.1 + t * 7 + off)));
      if (crouch && s.lipIn > 0.02) pad.lt = pad.rt = 0.95;
    },
  });
}

test('you start on open snow, looking down the hill, with something to do', () => {
  for (const key of [...LANES, 'divider']) {
    const p = W.PLACES[key];
    assert.ok(p.lines.length >= 3 && p.lines.every(Boolean), key);
    assert.ok(W.height(p.x + p.fx * 8, p.z + p.fz * 8) < W.height(p.x, p.z), `${key} faces uphill`);
  }
});

test('no tree stands on a lane, in a landing or anywhere near one', () => {
  for (const key of LANES) {
    const p = W.PLACES[key];
    for (let X = mapX(p.x); X > 1240; X -= 3) for (let t = -18; t <= 18; t += 3) assert.equal(W.treeAt(gx(X), p.z + t, 1), null, `${key}: a tree at ${X}, ${mapZ(p.z + t)}`);
  }
});

test('Starters and Main Course: everybody gets down, popping or not', () => {
  for (const [key, count] of [['starters', 4], ['mains', 3]]) {
    for (const help of ['cruise', 'session']) for (const pop of [false, true]) for (const [t, off] of [[0, 0], [-3, 3], [3, -3]]) {
      const r = person(key, { t, off, help, pop });
      assert.deepEqual(falls(r), [], `${key} ${help} ${pop} ${t}`);
      assert.ok(flights(r, 0.8).length >= count, `${key}: only ${flights(r, 0.8).length} jumps`);
    }
  }
});

test('Flambé: three flights, the last one over 2.5 seconds', () => {
  for (const pop of [false, true]) for (const help of ['cruise', 'session']) {
    const r = ride({ place: 'flambe', pop, help, seconds: 40, stop: before(1300) });
    assert.deepEqual(falls(r), [], `${help} ${pop}`);
    assert.ok(Math.max(...flights(r)) > 2.5);
  }
});

test('Last Call: crouched all the way you just make it, and without that you never do', () => {
  for (const help of ['cruise', 'session']) for (const t of [-3, 0, 3]) {
    const made = person('lastcall', { help, t, crouch: true, end: 1450 });
    assert.deepEqual(falls(made), [], `${help} ${t}`);
    assert.ok(Math.max(...flights(made)) > 3.3);
    const short = person('lastcall', { help, t, pop: true, end: 1450 });
    assert.match(falls(short)[0] || '', /short/, `${help} ${t}: made it without a crouch`);
  }
});

test('the ways in and out are open', () => {
  const ways = [
    [[2138, 3302, 180, 4], [[2143, 3370], [2150, 3440], [2155, 3510], [2166, 3570], [2182, 3625]]],
    [[2170, 3530, 300, 4], [[2146, 3546], [2106, 3566], [2050, 3586], [1996, 3572], [1952, 3546], [1900, 3540], [1866, 3566], [1832, 3590], [1794, 3600]]],
    // From the door of the shack to the top of Main Course. It has to fall all the way.
    [[2138, 3262, 180, 3], [[2138, 3292], [2133, 3332], [2118, 3370], [2096, 3402], [2086, 3440], [2066, 3486], [2036, 3532], [1998, 3570], [1952, 3546], [1900, 3540], [1866, 3566], [1832, 3590], [1794, 3600]]],
    // Into Potluck and out of it.
    [[1570, 3728, 270, 6], [[1548, 3730], [1526, 3744], [1514, 3770], [1507, 3802], [1494, 3828], [1474, 3841]]],
    [[1240, 3706, 300, 9], [[1204, 3676], [1172, 3628], [1148, 3566], [1132, 3500], [1122, 3440], [1116, 3390], [1110, 3310], [1108, 3262]]],
    [[1870, 3556, 285, 4], [[1820, 3540], [1760, 3532], [1690, 3534], [1620, 3544], [1560, 3554], [1506, 3556]]],
    [[1262, 3582, 280, 4], [[1200, 3572], [1154, 3536], [1128, 3470], [1116, 3390], [1110, 3310], [1108, 3262]]],
    [[1490, 3668, 268, 6], [[1430, 3676], [1360, 3678], [1296, 3662], [1244, 3632], [1200, 3594]]],
  ];
  for (const [from, way] of ways) {
    const r = ride({ from, way, speed: 10, seconds: 75 });
    assert.deepEqual(falls(r), [], `from ${from}`);
    const [X, Z] = way.at(-1);
    assert.ok(Math.hypot(r.s.p.x - gx(X), r.s.p.z - gz(Z)) < 14, `from ${from}: got to ${mapX(r.s.p.x).toFixed(0)}, ${mapZ(r.s.p.z).toFixed(0)}`);
  }
});
