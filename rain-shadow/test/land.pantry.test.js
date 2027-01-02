// The open face above the park and Potluck below it: nobody may meet a tree, a wall or the flat who only skis where the
// snow leads, slow or fast, a little beside the line or a little crooked, with every help.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import * as W from '../src/sim/world.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import { signs } from '../src/sim/land/things.js';

const points = (v) => v.split(' ').map((p) => p.split(',').map(Number));
const BOAT = '2412,3088 2370,3104 2330,3134 2290,3146 2250,3140 2218,3158 2196,3190 2184,3226 2168,3262 2150,3296';
const TABLE = '2143,3370 2150,3440 2155,3510 2166,3570 2182,3625';
const CRUMBS = '2470,3336 2420,3358 2370,3380 2320,3402 2272,3434 2236,3474 2206,3510 2170,3534 2146,3546 2106,3566';
/** Where each of them leads, how far beside the line people may ride, and the seconds in the air that it promises. */
const LINES = {
  crust: ['2900,3100 2792,3086 2740,3088 2655,3088', 20, 0.7],
  icing: ['2792,3092 2740,3088 2655,3088 2504,3096', 20, 1.2],
  meringue: ['2655,3088 2504,3096 2452,3096', 6, 1],
  boat: [`2452,3096 ${BOAT} 2143,3370`, 5, 0],
  spoon: [`2822,3300 2660,3305 2592,3312 2520,3324 ${CRUMBS}`, 2, 2.4],
  eggs: [`2635,3307 2520,3324 ${CRUMBS}`, 2, 1.8],
  crumbs: [CRUMBS, 4, 0.9],
  cuts: ['2704,3540 2600,3570 2560,3602 2500,3616 2410,3646 2290,3672', 30, 0.7],
  pin: ['2590,3590 2500,3615 2410,3646 2290,3672', 8, 0],
  kindling: ['2075,2826 2020,2846 1965,2872 1910,2902 1860,2938 1815,2976', 4, 0.8],
};
const airs = (r) => r.events.filter((e) => e.what === 'lands').map((e) => Number(e.more.match(/([\d.]+) s in the air/)[1]));
const falls = (r) => r.events.filter((e) => e.what === 'falls').map((e) => `${e.X}, ${e.Z}: ${e.more}`);

/** Past the last point of a way, where a test ends. */
const through = (way) => {
  const [[ax, az], [bx, bz]] = way.slice(-2);
  return (s) => (s.p.x - gx(bx)) * (bx - ax) + (s.p.z - gz(bz)) * (bz - az) > 0 && Math.hypot(s.p.x - gx(bx), s.p.z - gz(bz)) < 60 && s.mode === 0;
};

/** Somebody who starts `t` meters beside the line, `off` degrees crooked and `times` as fast. */
function person(key, { t = 0, off = 0, times = 1, ...o }) {
  const p = W.PLACES[key];
  const faces = (Math.atan2(p.fx, -p.fz) * 180) / Math.PI;
  const way = points(LINES[key][0]);
  way[0] = [way[0][0], way[0][1] + t];
  return ride({ from: [mapX(p.x) - p.fz * t, mapZ(p.z) + p.fx * t, (faces + off + 360) % 360, p.speed * times], way, stop: through(way), seconds: 60, ...o });
}

test('every place: open snow in front of you, downhill, three things to do, and a board with its name', () => {
  for (const key of [...Object.keys(LINES), 'potluck']) {
    const p = W.PLACES[key];
    assert.ok(p?.text && p.lines.length >= 3 && p.lines.every(Boolean), key);
    assert.ok(W.height(p.x + p.fx * 8, p.z + p.fz * 8) < W.height(p.x, p.z), `${key} faces uphill`);
    for (let s = 0; s < 35; s++) for (const t of [-3, 0, 3]) assert.equal(W.treeAt(p.x + p.fx * s - p.fz * t, p.z + p.fz * s + p.fx * t, 1), null, `${key}: something in the way after ${s} m`);
    assert.ok(signs.some((s) => s.text === p.name && Math.hypot(s.x - p.x, s.z - p.z) < 22), `${key} has no board`);
  }
});

test('the Pantry: everybody gets down, and gets the air it promises', () => {
  let fell = 0;
  for (const key in LINES) {
    const [, wide, least] = LINES[key];
    for (const help of ['cruise', 'session', 'feet']) {
      for (const o of [{}, { pop: true }, { times: 0.6 }, { times: 1.3, pop: true }, { t: -wide, off: 12 }, { t: wide, off: -12, pop: true }]) {
        if (key === 'boat') o.pop = false; // it is a bend with a side to it, and whoever jumps in a bend flies out of it
        const r = person(key, { help, ...o });
        if (help === 'feet' && falls(r).length) { // nobody helps there, and this rider does nothing at all in the air
          fell++;
          continue;
        }
        assert.deepEqual(falls(r), [], `${key} ${help} ${JSON.stringify(o)}`);
        assert.ok(r.s.speed > 3, `${key} ${help} ${JSON.stringify(o)}: stands still at the end`);
        if (!o.t && !o.times) assert.ok(Math.max(...airs(r), 0) >= least, `${key} ${help}: only ${Math.max(...airs(r), 0)} s`);
      }
    }
  }
  assert.ok(fell <= 3, `on Both Feet ${fell} of 60 fell`);
});

test('Long Spoon: three seconds and a landing to ride away from, also at 90 km/h from the ridge', () => {
  const r = person('spoon', { pop: true });
  assert.ok(Math.max(...airs(r)) > 2.7 && Math.max(...airs(r)) < 3.5, `${airs(r)}`);
  for (const help of ['cruise', 'session', 'feet']) for (const z of [3296, 3300, 3304]) {
    const fast = ride({ from: [2962, z, 270, 25], way: points('2822,3300 2660,3305 2592,3312 2520,3324'), help, seconds: 30 });
    assert.deepEqual(falls(fast), [], `${help} from ${z}`);
  }
});

test('from the ridge to the park without stopping: three ways down, and the landing of one is the run-in of the next', () => {
  for (const [from, way, count] of [
    [[2986, 3106, 272, 4], `2900,3100 2792,3086 2740,3088 2655,3088 2504,3096 2452,3096 ${BOAT} ${TABLE}`, 6],
    [[2960, 3300, 270, 4], `2822,3300 2660,3305 2592,3312 2520,3324 ${CRUMBS}`, 5],
    [[2940, 3540, 268, 4], '2800,3540 2704,3540 2600,3570 2560,3602 2500,3616 2410,3646 2290,3670 2230,3664', 3],
  ]) {
    for (const pop of [false, true]) {
      const r = ride({ from, way: points(way), pop, stop: through(points(way)), seconds: 80 });
      assert.deepEqual(falls(r), [], way);
      assert.ok(airs(r).filter((t) => t > 0.7).length >= count, `${way}: ${airs(r)}`);
    }
  }
});

test('Potluck: whatever you choose in its six rows, slow enough for steel and a second of air over the kickers', () => {
  const p = W.PLACES.potluck;
  const at = (s, t) => [mapX(p.x + p.fx * (s - 2) - p.fz * t), mapZ(p.z + p.fz * (s - 2) + p.fx * t)];
  const lips = W.pieces.filter((q) => ['the Main Dish', 'the Big Pot'].includes(q.name)).map((q) => (q.lip.x - p.x) * p.fx + (q.lip.z - p.z) * p.fz + 2);
  const row = (lips[1] - lips[0]) / 2;
  const choices = [[-10, 0, 10], [-10, 0, 10], [-10, 0, 10], [-10, 0, 10], [-7, 0, 7], [-8, 0, 8]];
  let fell = 0;
  let alone = 0;
  let tried = 0;
  for (const way of ['000000', '111111', '222222', '012012', '210210', '121210', '102012', '020202']) for (const help of ['cruise', 'session', 'feet']) {
    const list = [...way].flatMap((c, i) => [at(lips[0] + row * (i - 1) - 11, choices[i][c]), at(lips[0] + row * (i - 1) + 6, choices[i][c])]);
    let low = 99;
    let high = 0;
    const r = ride({ place: 'potluck', way: [...list, at(lips[0] + row * 4 + 30, 0)], pop: true, help, seconds: 45, hands(pad, s, t) { if (t > 2) { low = Math.min(low, s.speed); high = Math.max(high, s.speed); } } });
    tried++;
    if (falls(r).length) { // steel is steel: now and then somebody catches it
      if (help === 'feet') alone++;
      else fell++;
      continue;
    }
    assert.ok(high * 3.6 < 52 && low * 3.6 > 14, `${way} ${help}: ${(low * 3.6).toFixed(0)} to ${(high * 3.6).toFixed(0)} km/h`);
    assert.ok(airs(r).filter((t) => t > 0.55).length >= 2, `${way} ${help}: ${airs(r)}`);
  }
  assert.ok(fell <= tried / 12, `${fell} of ${tried} fell`);
  assert.ok(alone <= 4, `and ${alone} of 8 where nobody helps you onto the steel`);
});

test('the last three rails of Cutlery and the tray end on a knoll: a second in the air after steel', () => {
  for (const name of ['a Chopstick', 'the Ladle', 'the tray']) {
    const r = W.rails.find((q) => q.name === name);
    const e = r.count - 1;
    const l = Math.hypot(r.x[1] - r.x[0], r.z[1] - r.z[0]);
    const [fx, fz] = [(r.x[1] - r.x[0]) / l, (r.z[1] - r.z[0]) / l];
    const from = [mapX(r.x[0] - fx * 9), mapZ(r.z[0] - fz * 9), (Math.atan2(fx, -fz) * 180) / Math.PI, 8.5];
    const t = ride({ from, way: [[mapX(r.x[e] + fx * 30), mapZ(r.z[e] + fz * 30)]], seconds: 5, hands(pad, s) { if (s.mode === 3 && s.slide.rail.length - s.slide.at < s.slide.speed * 0.45) pad.lt = pad.rt = 0.95; } });
    assert.ok(t.events.some((q) => q.what === 'rail'), `${name}: never got on it`);
    assert.ok(Math.max(...airs(t), 0) > 0.8, `${name}: ${airs(t)}`);
    assert.deepEqual(falls(t), [], name);
  }
});
