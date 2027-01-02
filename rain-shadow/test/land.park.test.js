// Salt Lick Park (p.36, p.47): can you get to everything, over everything and away from everything, and is a 32 m jump
// 32 m long. Sliding on steel and riding up steep walls have their own tests; here only whether you can reach them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import * as W from '../src/sim/world.js';
import { ground } from '../src/sim/land/mountain.js';
import { gx, gz } from '../src/sim/land/map.js';
import { posts } from '../src/sim/land/things.js';

const KEYS = ['pinch', 'shake', 'spill', 'sink', 'cutlery', 'bag', 'second', 'grinder', 'spaghetti', 'splashback', 'stool', 'cellar'];
const points = (v) => v.split(' ').map((p) => p.split(',').map(Number));
const YARD = ' 1322,3288 1152,3288 1126,3274 1106,3258 1092,3246';
const NOODLE = '1606,3020 1586,3036 1572,3066 1558,3092 1538,3102 1521,3088 1514,3058 1508,3018 1499,2984 1482,2962 1462,2960 1450,2976 1404,3160';
const CORNER = ' 1712,3389 1660,3377 1616,3345 1584,3309 1558,3290';
const sink = W.makeSample();

const airs = (r) => r.events.filter((e) => e.what === 'lands').map((e) => Number(e.more.match(/([\d.]+) s in the air/)[1]));
const falls = (r) => r.events.filter((e) => e.what === 'falls').map((e) => `${e.X}, ${e.Z}: ${e.more}`);
const whole = (r) => assert.deepEqual(falls(r), []);
const between = (x, a, b, what) => assert.ok(x >= a && x <= b, `${what}: ${x}, should be ${a} to ${b}`);
/** Most people do not lean all the way over the moment a run bends, and nobody jumps off the way into the pipe at 85 km/h. */
const gently = (pad, s) => {
  if (s.mode !== 0) return;
  if (s.speed > 11) pad.lx = Math.max(-0.5, Math.min(0.5, pad.lx));
  if (s.p.x < gx(1620) && s.p.x > gx(1545)) pad.lt = pad.rt = 0;
};
const until = (X) => (s) => s.p.x < gx(X) && s.mode === 0;

test('every place: you stand on the snow, face down the hill, and nothing is in the way', () => {
  for (const key of KEYS) {
    const p = W.PLACES[key];
    assert.ok(p, `${key} has no start`);
    assert.ok(p.lines.length >= 3, `${key} needs three lines`);
    const y = W.height(p.x, p.z);
    assert.ok(W.height(p.x + p.fx * 8, p.z + p.fz * 8) < y, `${key} faces uphill`);
    for (let s = 0; s < 30; s++) assert.equal(W.treeAt(p.x + p.fx * s, p.z + p.fz * s, 1), null, `${key}: something in the way after ${s} m`);
  }
});

test('a careful rider who never pops gets through all of it', () => {
  const ways = {
    spaghetti: NOODLE, splashback: CORNER.slice(1), stool: '1434,3424 1386,3408 1240,3408', grinder: '1240,3408',
    cellar: '1262,3136 1206,3130 1176,3146 1148,3184 1124,3226', bag: '1596,3452 1560,3448 1524,3432 1492,3412', sink: '1322,3288 1290,3288',
  };
  for (const key of KEYS) {
    const jump = ['spill', 'shake', 'second', 'bag'].includes(key); // these want the speed they give you
    const r = ride({ place: key, way: ways[key] ? points(ways[key]) : null, speed: jump ? Infinity : 11, seconds: key === 'spaghetti' ? 45 : 14 });
    assert.deepEqual(falls(r), [], key);
    assert.ok(r.s.speed > 2, `${key}: stands still at the end`);
  }
});

test('p.47 Pinch: three jumps in a row, 1.27 s each', () => {
  const list = W.pieces.filter((p) => p.name === 'Pinch');
  assert.deepEqual(list.map((p) => [p.gap, Math.round(p.marks.lip.angle)]), [[7, 18], [7, 18], [7, 18]]);
  const r = ride({ place: 'pinch', pop: true, speed: 10.5, stop: until(1655), seconds: 12 });
  whole(r);
  assert.equal(airs(r).length, 3);
  for (const t of airs(r)) between(t, 1.05, 1.6, 'seconds in the air');
});

test('p.47 Shake, 14 m and 1.7 s', () => {
  const r = ride({ place: 'shake', pop: true, stop: until(1660), seconds: 9 });
  whole(r);
  between(airs(r)[0], 1.55, 2, 'seconds in the air');
  between(r.events.find((e) => e.what === 'leaves').speed * 3.6, 40, 48, 'km/h at the lip');
});

test('p.36 The Spill: 32 m, 2.9 s, 6.5 m over the lip, and Second Helping right after it', () => {
  const lip = W.pieces.find((p) => p.name === 'The Spill').lip;
  let top = 0;
  const r = ride({ place: 'spill', pop: true, way: points('1764,3390' + CORNER), seconds: 30, hands: (pad, s) => { if (s.mode === 1) top = Math.max(top, s.p.y - 0.9 - lip.y); } });
  whole(r);
  const [first, second] = airs(r);
  between(first, 2.75, 3.1, 'seconds over The Spill');
  between(top, 5.5, 7.5, 'meters over the lip');
  between(second, 1.6, 2.7, 'seconds over Second Helping');
  between(r.events.find((e) => e.what === 'leaves').speed * 3.6, 57, 64, 'km/h at the lip');
});

test('p.9 Heavy Duty: The Spill, Pour, Deep Sink, and out at the foot of Button', () => {
  const r = ride({ place: 'spill', pop: true, hands: gently, seconds: 90, way: points('1926,3388 1905,3381 1888,3368 1876,3350 1868,3326 1860,3295 1850,3266 1836,3248 1818,3241 1790,3240 1632,3240 1610,3243 1590,3255 1574,3274 1556,3287' + YARD) });
  const big = airs(r).filter((t) => t > 1.5);
  assert.ok(big.length >= 2, `only ${big.length} big jumps: ${falls(r)}`);
  whole(r);
  assert.ok(r.seconds < 75, `${r.seconds} s`);
});

test('from Button Shack: all three lines, top to bottom, without stopping', () => {
  const small = ride({ from: [2134, 3222, 0, 3], speed: 12, seconds: 120, stop: (s) => s.p.z < gz(3022) && s.p.x < gx(1600), way: points('2133,3202 2122,3184 2094,3164 2055,3138 2020,3108 1990,3084 1962,3080 1940,3096 1914,3104 1892,3086 1876,3056 1858,3023 1838,2999 1813,2998 1794,3018 1776,3022 1758,3020 1600,3020') });
  whole(small);
  assert.ok(airs(small).length >= 3);
  const medium = ride({ from: [2134, 3222, 0, 3], speed: 13, seconds: 100, way: points('2133,3202 2122,3184 2094,3164 2062,3156 2030,3138 2000,3130 1972,3140 1948,3162 1916,3172 1884,3160 1862,3132 1840,3122 1818,3130 1804,3150 1786,3160 1652,3160 1628,3176 1611,3208 1598,3240 1582,3268 1558,3287') });
  whole(medium);
  const big = ride({ from: [2137, 3254, 180, 3], pop: true, seconds: 90, way: points('2138,3292 2133,3332 2120,3368 2096,3388 2060,3390 1764,3390' + CORNER + YARD) });
  whole(big);
  assert.ok(airs(big).filter((t) => t > 2).length >= 2);
});

test('p.36 The Bag: exactly the lip of Pour, and nobody gets hurt on it', () => {
  for (let s = 0; s < 9; s += 0.25) {
    const own = W.height(gx(1640.01 + s), gz(3452)) - W.height(gx(1640.01), gz(3452));
    const pour = W.height(W.POUR.lipX + 0.01 + s, 0) - W.height(W.POUR.lipX + 0.01, 0);
    assert.ok(Math.abs(own - pour) < 0.05, `${s} m before the lip: ${(own - pour).toFixed(2)} m off`);
  }
  for (const pop of [false, true]) {
    let on = '';
    const r = ride({ place: 'bag', pop, seconds: 14, hands: (pad, s) => { if (s.mode === 0 && s.surface.kind === 'bag') on = 'bag'; } });
    whole(r);
    assert.equal(on, 'bag');
    assert.ok(r.s.p.x < gx(1560), 'and slides off it again');
  }
  // Somebody who stops in the middle of it gets off as well.
  const r = ride({ from: [1620, 3455, 270], seconds: 12 });
  assert.ok(r.s.p.x < gx(1590));
});

test('p.36 Cutlery: nine rails in a line, and you arrive at each of them just above the steel', () => {
  const names = ['the Knife', 'the Fork', 'the Spoon', 'the Bread Knife', 'the Butter Knife', 'the Whisk', 'a Chopstick', 'the Corkscrew', 'the Ladle', 'the long box', 'the worm', 'the waterfall'];
  const rails = names.map((n) => W.rails.find((r) => r.name === n));
  assert.ok(Math.abs(rails[8].length - 12) < 1, 'p.56: 12 m of steel');
  assert.ok(Math.abs(rails[9].length - 20) < 0.5);
  for (const r of rails) {
    const [x, y, z] = [r.x[0], r.y[0], r.z[0]];
    const l = Math.hypot(r.x[1] - x, r.z[1] - z);
    const [fx, fz] = [(r.x[1] - x) / l, (r.z[1] - z) / l];
    const from = [x - fx * 15 + 2140, z - fz * 15 + 3240, (Math.atan2(fx, -fz) * 180 / Math.PI + 360) % 360, 9];
    let over = null;
    ride({ from, seconds: 4, stop: (s) => {
      if ((s.p.x - x) * fx + (s.p.z - z) * fz < 0) return false;
      over = s.base.y - y;
      return true;
    } });
    between(over, -0.08, 0.9, `${r.name}: meters over its near end`); // the step still climbs a little there
  }
});

test('the snow has the sizes it says: the Splashback, the steps, The Cellar', () => {
  const wall = W.pieces.find((p) => p.name === 'the Splashback');
  const from = Math.max(...wall.net.rows.map((s) => { const o = {}; wall.net.place(s, 9, o); return W.height(o.x, o.z) - ground(o.x, o.z); }));
  between(from, 5, 6, 'meters of wall');
  between(wall.curve.length, 150, 190, 'meters along it');
  const steps = ride({ place: 'stool', seconds: 9 });
  assert.ok(airs(steps).length >= 4, 'five steps, and you leave the ground on them');
  // Wherever you stand still in the bowl, you can get out of it.
  for (const [X, Z] of [[1238, 3138], [1246, 3122], [1228, 3139], [1236, 3130]]) {
    const r = ride({ from: [X, Z, 270], way: points('1218,3130 1196,3134 1176,3146'), seconds: 25 });
    assert.ok(r.s.p.x < gx(1190), `stuck in The Cellar from ${X}, ${Z}`);
  }
});

test('Button has its 8 m, and the road goes down to Hollis', () => {
  for (const p of posts) assert.ok(Math.abs(p.z - gz(3205)) > 8 || p.x < gx(1092) || p.x > gx(2118) || !['floodlight', 'fence', 'snow pole'].includes(p.name), `${p.name} under the lift`);
  for (let X = 1105; X < 2110; X += 3) for (const t of [-7, -3, 2]) assert.ok(W.height(gx(X), gz(3205 + t)) - ground(gx(X), gz(3205 + t)) < 0.6, `something stands under the lift at ${X}`);
  const r = ride({ from: [1100, 3240, 270, 5], seconds: 180, way: points('1085,3240 1062,3236 1040,3185 1004,3090 927,2897 879,2704 840,2472 801,2266') });
  whole(r);
  assert.ok(r.s.p.z < gz(2280), 'arrives in Hollis');
  W.sample(W.PLACES.sink.x, W.PLACES.sink.z, sink);
  assert.equal(sink.surface.kind, 'snow');
});
