// Cold Storage (p.37): does every place start where it should, can a careful rider get through, and does the main thing
// do what its text says? The rider is tools/try.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import * as W from '../src/sim/world.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import { frame } from '../src/sim/land/frames.js';

const KEYS = ['freezer', 'shelves', 'icetray', 'popsicle', 'leftovers', 'bestbefore', 'brainfreeze', 'scoop', 'crisper', 'burn'];
const sea = (X, Z) => W.height(gx(X), gz(Z)) + 2260;
/** Every flight that ended well, and every fall. */
function read(r) {
  const air = r.events.filter((e) => e.what === 'lands').map((e) => ({ X: e.X, Z: e.Z, speed: e.speed, time: Number(e.more.match(/([\d.]+) s in/)[1]), far: Number(e.more.match(/([\d.]+) m far/)[1]), grade: e.more.split(', ').at(-1) }));
  return { air, falls: r.events.filter((e) => e.what === 'falls'), leaves: r.events.filter((e) => e.what === 'leaves'), end: r.events.at(-1) };
}
const well = (r) => assert.deepEqual(r.falls.map((e) => `${e.X}, ${e.Z}: ${e.more}`), []);
/** A point so many meters along and beside a place's own line. */
const along = (key, s, t = 0) => {
  const p = W.PLACES[key];
  const f = frame(mapX(p.x), mapZ(p.z), p.start.faces);
  return [mapX(f.px(s, t)), mapZ(f.pz(s, t))];
};
const END = [[2590, 1204], [2573, 1191], [2555, 1163], [2544, 1126], [2533, 1082], [2515, 1037], [2492, 1002], [2464, 978], [2424, 958], [2300, 886]];

test('every place starts on the ground, faces down the hill and has something to do', () => {
  for (const key of KEYS) {
    const p = W.PLACES[key];
    assert.ok(p, `${key} has a start`);
    assert.ok(p.lines.length >= 3, `${key} has three lines`);
    const [X, Z] = along(key, 25);
    assert.ok(sea(X, Z) < sea(mapX(p.x), mapZ(p.z)) + 1, `${key} does not start uphill`);
    assert.ok(Math.hypot(p.X - mapX(p.x), p.Z - mapZ(p.z)) < 150, `the number for ${key} stands near its start`);
  }
});

test('Freezer Door: 5 m down in the middle, a small step beside it', () => {
  const r = read(ride({ place: 'freezer', speed: 8, seconds: 10 }));
  well(r);
  assert.ok(r.air[0].time > 0.8, `${r.air[0].time} s of air`);
  const wall = (Z, near, far) => { let most = 0; for (let x = near; x > far; x -= 0.1) most = Math.max(most, sea(x, Z) - sea(x - 0.1, Z)); return most; };
  assert.ok(wall(1372, 3175, 3155) > 4.5);
  assert.ok(wall(1296, 3175, 3155) > 1 && wall(1296, 3175, 3155) < 2);
});

test('Three Shelves: an aisle through all three, one by one, and two at once', () => {
  well(read(ride({ place: 'shelves', speed: 20, seconds: 14, way: [[2959, 1317], [2921, 1315], [2858, 1310], [2790, 1306]] })));
  const two = read(ride({ from: [3000, 1256, 270, 5], speed: 14, seconds: 14, way: [[2924, 1256], [2858, 1256], [2800, 1270]] }));
  well(two);
  assert.ok(two.air.some((a) => a.far > 18 && a.X < 2918 && a.X > 2890), 'over the first two in one go');
  for (const speed of [8, 14, Infinity]) {
    const one = read(ride({ from: [3000, 1356, 270, 5], speed, seconds: 16, way: [[2924, 1356], [2858, 1356], [2800, 1330]] }));
    well(one);
    assert.ok(one.air.filter((a) => a.time > 0.7).length >= 3, 'three drops');
  }
});

test('Best Before: along an edge, and down a valley', () => {
  well(read(ride({ place: 'bestbefore', speed: 14, seconds: 12, way: [[2996, 1180], [2922, 1180], [2880, 1180]] })));
  well(read(ride({ place: 'bestbefore', speed: 14, seconds: 12, way: [[2996, 1172], [2950, 1171.5], [2880, 1171.5]] })));
  assert.ok(sea(2964, 1180) - sea(2964, 1171.5) > 5, 'an edge stands well over its valley');
});

test('Ice Tray: one hop after another', () => {
  const r = read(ride({ place: 'icetray', speed: 10, seconds: 9 }));
  well(r);
  assert.ok(r.leaves.length >= 5, `${r.leaves.length} hops`);
});

test('Popsicle: onto the top, off the far side, and around', () => {
  for (const speed of [7, 9.5]) {
    const r = read(ride({ from: [2670, 1250.7, 300, speed], speed, seconds: 9, way: [[2648, 1238], [2609, 1215.5], [2590, 1204]] }));
    well(r);
    assert.ok(r.air.some((a) => a.time > 2.1), 'more than two seconds down from the top');
  }
  const around = read(ride({ from: [2720, 1279, 300, 10], seconds: 20, way: [[2692, 1254], [2679, 1230], [2664, 1200], [2643, 1172], [2614, 1146], [2580, 1120], [2550, 1098]] }));
  well(around);
  assert.ok(around.end.speed > 8, 'and it keeps its speed');
  const top = frame(2648, 1238, 300);
  const at = (s, t = 0) => W.height(top.px(s, t), top.pz(s, t));
  assert.ok(at(8) - at(11.5) > 11, `${(at(8) - at(11.5)).toFixed(1)} m from the top to its foot`);
});

test('The Cold Wash is one run: Freezer Door, Three Shelves, Popsicle, Brain Freeze', () => {
  const way = [[3165, 1368], [3092, 1352], [3040, 1322], [3000, 1313], [2959, 1317], [2921, 1315], [2858, 1310], [2770, 1302], [2756, 1300], [2648, 1238], [2609, 1215.5], ...END, [2240, 820]];
  const hands = (pad, s) => {
    if (s.mode !== 0) return;
    const X = mapX(s.p.x);
    const Z = mapZ(s.p.z);
    if (X > 2640 && X < 2800 && Z > 1225 && s.speed > 9) pad.ly = -1; // slow down for Popsicle
    if (X < 2600 && X > 2423.5 && Z < 1215 && s.lipIn > 0.02) pad.lt = pad.rt = 0.9; // and stay small in The Crisper
  };
  const r = read(ride({ place: 'freezer', seconds: 110, way, hands, stop: (s) => mapX(s.p.x) < 2280 }));
  well(r);
  const near = (X, Z, far) => r.air.find((a) => Math.hypot(a.X - X, a.Z - Z) < far);
  assert.ok(near(3157, 1368, 8), 'off the door');
  assert.ok(near(2643, 1235, 6) && near(2624, 1224, 10), 'onto Popsicle and off it');
  assert.ok(near(2392, 942, 14)?.far > 28, 'and over the gap');
});

test('The Crisper carries you from Popsicle to Brain Freeze', () => {
  const r = read(ride({ from: [2609, 1215.5, 300, 20], seconds: 45, way: END }));
  well(r);
  assert.ok(r.leaves.some((e) => Math.abs(e.X - 2423) < 2 && e.speed > 11.5), 'fast enough at the lip');
});

test('Brain Freeze: 34 m out, three seconds, and forgiving of too little', () => {
  const r = read(ride({ place: 'brainfreeze', seconds: 14, way: [[2424, 958], [2300, 886]] }));
  well(r);
  assert.ok(r.leaves[0].speed > 14 && r.leaves[0].speed < 16.5, `${(r.leaves[0].speed * 3.6).toFixed(0)} km/h at the lip`);
  assert.ok(r.air[0].far > 33 && r.air[0].time > 2.7, `${r.air[0].far} m, ${r.air[0].time} s`);
  well(read(ride({ place: 'brainfreeze', speed: 11, seconds: 14, way: [[2424, 958], [2300, 886]] })));
  const small = read(ride({ place: 'brainfreeze', speed: 9, seconds: 20, way: [[2447, 960], [2428, 949], [2300, 880]] }));
  well(small);
  assert.ok(small.air[0].far > 10 && small.air[0].far < 18, `${small.air[0].far} m on the small side`);
  well(read(ride({ place: 'brainfreeze', speed: 9, seconds: 20, way: [[2465, 990], [2425, 975], [2395, 955], [2300, 886]] })));
});

test('Leftovers: three small drops, and nobody sees it from below', () => {
  const r = read(ride({ place: 'leftovers', speed: 14, seconds: 20, way: [[2975, 922], [2935, 925], [2890, 944], [2848, 972], [2800, 985], [2756, 1004]] }));
  well(r);
  assert.ok(r.air.filter((a) => a.time > 0.45).length >= 3);
  // From the shelves, the spines, the door and the forest the rib hides it. Only the floor of the bowl has a glimpse.
  for (const [X, Z] of [[2780, 1300], [2960, 1180], [3160, 1360], [2260, 720]]) {
    const eye = sea(X, Z) + 1.7;
    for (const [x, z] of [[2935, 925], [2870, 957], [2800, 985]]) {
      let hidden = false;
      for (let u = 0.01; u < 0.98; u += 0.005) if (sea(X + (x - X) * u, Z + (z - Z) * u) > eye + (sea(x, z) + 0.5 - eye) * u) hidden = true;
      assert.ok(hidden, `${x}, ${z} cannot be seen from ${X}, ${Z}`);
    }
  }
});

test('The Scoop: in, most of the way around the rock, and out', () => {
  const ring = [];
  for (let a = 70; a >= -165; a -= 20) ring.push([3060 + 21 * Math.cos((a * Math.PI) / 180), 908 - 21 * Math.sin((a * Math.PI) / 180)]);
  const r = read(ride({ place: 'scoop', seconds: 30, way: [[3068, 882], ...ring, [3022, 913], [2992, 921]] }));
  well(r);
  assert.ok(Math.hypot(r.end.X - 2992, r.end.Z - 921) < 9, 'and the way out leads to Leftovers');
});

test('Freezer Burn: five cracks, each wider, and snow beside them', () => {
  const r = read(ride({ place: 'burn', speed: 13, seconds: 12, way: [along('burn', 20), along('burn', 170)] }));
  well(r);
  const five = r.air.filter((a) => a.time > 0.4).slice(0, 5);
  assert.equal(five.length, 5);
  for (let i = 1; i < 5; i++) assert.ok(five[i].far > five[i - 1].far, 'each flight is longer than the last');
  well(read(ride({ place: 'burn', speed: 12, seconds: 14, way: [along('burn', 12, -16), along('burn', 32, -26), along('burn', 140, -26)] })));
});

test('the rails can be reached: low at the start, at a speed you can handle', () => {
  const mine = W.rails.filter((r) => ['Drawer slide', 'the log below the gap'].includes(r.name));
  assert.equal(mine.length, 2);
  for (const r of mine) assert.ok(r.y[0] - W.height(r.x[0], r.z[0]) < 0.3, `${r.name} starts low enough to ride on`);
});
