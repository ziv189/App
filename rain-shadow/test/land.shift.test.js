// The Shift: does every place do what its text says, and does a careful rider get through it?

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import * as W from '../src/sim/world.js';
import { curve, way as compass } from '../src/sim/land/frames.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import { EAST, HOME, ROAD } from '../src/sim/land/regions/shift-dunes.js';
import { SPILL, SWING } from '../src/sim/land/regions/shift-foreman.js';
import { posts } from '../src/sim/land/things.js';

const KEYS = ['foreman', 'payday', 'quitting', 'picket', 'lunch', 'zebra', 'halfshift', 'clockin', 'swingshift', 'doubleshift', 'graveyard'];
const high = (X, Z) => W.height(gx(X), gz(Z)) + 200; // over the lake bed
const points = (path, step = 14) => {
  const c = curve(path.map((p) => p.slice(0, 2)), step);
  return c.x.map((x, i) => [mapX(x), mapZ(c.z[i])]);
};

/** Skis take a while to come round on sand (p.49), so lean gently and take it back early. */
function lean(way) {
  const p = way.map(([X, Z]) => [gx(X), gz(Z)]);
  let leg = 0;
  let last = null;
  let rate = 0;
  return (pad, s) => {
    if (s.mode !== 0 || !s.sand) return void (last = null);
    p.start ||= [s.p.x, s.p.z];
    const from = () => (leg ? p[leg - 1] : p.start);
    while (leg < p.length - 1 && (s.p.x - p[leg][0]) * (p[leg][0] - from()[0]) + (s.p.z - p[leg][1]) * (p[leg][1] - from()[1]) >= 0) leg++;
    const [ax, az] = from();
    const [bx, bz] = p[leg];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const on = Math.max(0, ((s.p.x - ax) * (bx - ax) + (s.p.z - az) * (bz - az)) / l + Math.max(6, s.speed * 1.3));
    const k = (leg < p.length - 1 ? Math.min(on, l) : on) / l;
    const way_ = s.switched ? -1 : 1;
    const moving = Math.hypot(s.v.x, s.v.z) > 1;
    const vx = moving ? s.v.x : s.f.x * way_;
    const vz = moving ? s.v.z : s.f.z * way_;
    const x = ax + (bx - ax) * k - s.p.x;
    const z = az + (bz - az) * k - s.p.z;
    const turned = Math.atan2(vz, vx);
    rate = rate * 0.95 + (last === null ? 0 : Math.atan2(Math.sin(turned - last), Math.cos(turned - last))) * 12;
    last = turned;
    if (s.lipIn > 0.3) pad.lx = Math.max(-1, Math.min(1, Math.atan2(vx * z - vz * x, vx * x + vz * z) * 0.9 - rate * 0.6));
  };
}

function go(o) {
  let top = 0;
  const r = ride({ seconds: 30, ...o, hands: lean(o.way), stop: (s) => void (top = Math.max(top, s.speed * 3.6)) });
  const air = r.events.filter((e) => e.what === 'lands').map((e) => Number(e.more.match(/([\d.]+) s in/)[1]));
  const off = r.events.filter((e) => e.what === 'leaves');
  return { ...r, top, air, off, longest: Math.max(0, ...air) };
}
const safe = (r, what) => assert.deepEqual(r.events.filter((e) => e.what === 'falls').map((e) => `${e.more} ${e.X}, ${e.Z}`), [], what);
const between = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${v.toFixed(2)}, not ${a} to ${b}`);

describe('The Shift', () => {
  test('every place has lines, and its start stands on the ground and looks at the fun', () => {
    for (const key of KEYS) {
      const p = W.PLACES[key];
      assert.ok(p, `${key} has no start`);
      assert.ok(p.lines.length >= 3, `${key} needs three lines`);
      assert.ok(W.treeAt(p.x, p.z, 1.5) === null, `${key}: something stands in the start`);
      const on = (m) => W.height(p.x + p.fx * m, p.z + p.fz * m);
      assert.ok(on(40) < on(0) - 2, `${key}: it has to go down in front of you`);
    }
  });

  test('p.40 the dunes are as high as on the map, and nothing has a step in it', () => {
    between(high(5050, 1550), 184, 192, 'The Foreman');
    between(high(4710, 1030), 112, 124, 'Payday');
    between(high(5424, 1030), 104, 115, 'Quitting Time');
    for (let X = 4560; X < 5860; X += 7) {
      for (let Z = 1060; Z < 1700; Z += 7) { // where nothing but sand stands
        if (Math.abs((X - 5155) * 0.9752 - (Z - 2010) * 0.2212) < 3) continue; // and the belt, which stands on legs
        const up = Math.max(Math.abs(high(X + 1, Z) - high(X, Z)), Math.abs(high(X, Z + 1) - high(X, Z)));
        assert.ok(up < 1.5, `a step of ${up.toFixed(1)} m at ${X}, ${Z}`);
      }
    }
  });

  test('p.42 straight down the Foreman touches 100 km/h', () => {
    const way = [[4760, 1590], [4600, 1590]];
    const r = go({ place: 'foreman', way, seconds: 24 });
    safe(r, 'standing up');
    between(r.top, 92, 112, 'km/h');
  });

  test('p.9 Half Shift: top to belt in half a minute', () => {
    const r = go({ place: 'halfshift', way: [[5082, 1605], ...points(SPILL, 30)], seconds: 40 });
    safe(r);
    const end = r.events.at(-1);
    assert.ok(Math.hypot(end.X - 5155, end.Z - 2010) < 45, `ends at ${end.X}, ${end.Z}, too far from the belt`);
    assert.ok(r.seconds < 33 && end.speed > 5, `${r.seconds.toFixed(0)} s, still going ${end.speed.toFixed(1)} m/s`);
  });

  test('the crests carry you from dune to dune, to the top of the Picket Line', () => {
    for (const [path, skip, seconds] of [[EAST, 18, 32], [HOME, 12, 26]]) {
      const [[x, z], ...way] = points(path).slice(skip);
      const r = go({ from: [x, z, compass(x, z, ...way[0]), 11], way, seconds });
      safe(r);
      const end = r.events.at(-1);
      assert.ok(Math.hypot(end.X - way.at(-1)[0], end.Z - way.at(-1)[1]) < 12 && end.speed > 6, `gives up at ${end.X}, ${end.Z}`);
    }
  });

  test('p.42 Picket Line: 300 m of posts, a turn a second, and all three ways get through', () => {
    const line = posts.filter((p) => p.name === 'a picket');
    const far = Math.hypot(line.at(-1).x - line[0].x, line.at(-1).z - line[0].z);
    between(far, 270, 320, 'meters of fence');
    const beside = (t) => (p, i) => {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(line.length - 1, i + 1)];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      const side = typeof t === 'function' ? t(i) : t;
      return [mapX(p.x - ((b.z - a.z) / l) * side), mapZ(p.z + ((b.x - a.x) / l) * side)];
    };
    const slalom = go({ place: 'picket', way: line.map(beside((i) => (i % 2 ? 1 : -1))) });
    safe(slalom, 'slalom');
    assert.ok(slalom.seconds < 36, `${slalom.seconds.toFixed(0)} s is too slow to be a slalom`);
    const east = go({ place: 'picket', way: line.map(beside(-4.8)) });
    safe(east, 'the leaners');
    assert.equal(east.air.filter((t) => t > 0.8).length, 3, 'three fences to hop');
    const west = go({ place: 'picket', way: line.map(beside(4.6)) });
    safe(west, 'the top rails');
    const rails = W.rails.filter((r) => r.name === 'top rail');
    assert.equal(rails.length, 3);
    for (const r of rails) {
      const on = west.events.find((e) => ['leaves', 'rail'].includes(e.what) && Math.hypot(gx(e.X) - r.x[0], gz(e.Z) - r.z[0]) < 2.5);
      assert.ok(on, `nobody gets to the rail at ${mapZ(r.z[0]).toFixed(0)}`);
      assert.ok(Math.abs(on.up - 2260 - r.y[0]) < 1.5 && on.speed > 9, 'at the wrong height, or too slow');
    }
  });

  test('p.47 Lunch Table: 15 m, 1.9 s, and coming up short is not the end', () => {
    for (const pop of [false, true]) {
      const r = go({ place: 'lunch', way: [[4800, 1772], [4650, 1772]], pop, seconds: 18 });
      safe(r);
      const lip = r.off.find((e) => Math.abs(e.X - 4798.3) < 1);
      assert.ok(lip, 'no takeoff at the lip');
      if (!pop) between(lip.speed * 3.6, 42, 54, 'km/h at the lip');
      between(r.longest, 1.7, 2.7, 'seconds of air');
    }
    for (const z of [1754, 1792]) safe(go({ from: [4951, z, 270, 4], way: [[4800, z], [4650, z]], seconds: 20 }), `lane at ${z}`);
    safe(go({ from: [4905, 1772, 270, 4], way: [[4800, 1772], [4650, 1772]], seconds: 18 }), 'too slow');
  });

  test('p.52 Zebra Crossing: twelve stripes without losing speed', () => {
    const r = go({ place: 'zebra', way: [[4200, 895], [4420, 895]], seconds: 25 });
    safe(r);
    assert.ok(r.air.length >= 11, `only ${r.air.length} hops`);
    const [first, last] = [r.off[0].speed, r.off.at(-1).speed];
    assert.ok(last > first * 0.88, `${first.toFixed(1)} m/s at the first stripe, ${last.toFixed(1)} at the last`);
    safe(go({ place: 'zebra', way: [[4200, 856], [4420, 856]], seconds: 35 }), 'the flat side');
  });

  test('Payday and Quitting Time: crest, pay window, and across the face', () => {
    safe(go({ place: 'payday', way: [[4600, 1017], [4540, 1017]] }), 'straight');
    const window = go({ from: [4722, 985, 270, 3], way: [[4600, 985], [4540, 985]] });
    safe(window, 'the pay window');
    between(window.longest, 1.2, 1.8, 'seconds off the planks');
    safe(go({ place: 'quitting', way: [[5420, 1040], [5298, 1176], [5230, 1250]] }), 'across');
  });

  test('Clock In, Swing Shift, Double Shift, Graveyard Shift', () => {
    for (const pop of [false, true]) {
      const r = go({ place: 'clockin', way: [[5213, 1606], [5230, 1652], [5250, 1710], [5262, 1750]], pop, seconds: 16 });
      safe(r, 'Clock In');
      between(r.off.at(-1).speed * 3.6, 68, 92, 'km/h over the lip');
      between(r.longest, 1.5, 2.3, 'seconds of air');
    }
    safe(go({ place: 'swingshift', way: SWING, seconds: 40 }), 'Swing Shift');
    for (const speed of [6, 12, 17]) {
      const r = go({ from: [5108.6, 1405, 22, speed], way: [[5133, 1344], [5172, 1248]], speed: speed < 17 ? speed : Infinity, seconds: 14 });
      safe(r, `Double Shift at ${speed} m/s`);
      if (speed === 17) assert.ok(r.longest > 1.4, 'the gap from crest to crest');
    }
    for (const z of [562, 589]) {
      const r = go({ from: [4925, z, 270, 5], way: [[4907, z], [4871, z + 3], [4831, z], [4770, z]], seconds: 17 });
      safe(r, `Graveyard Shift at ${z}`);
      assert.ok(r.air.filter((t) => t > 0.6).length >= 2, 'the roofs are there to be jumped off');
    }
  });
});
