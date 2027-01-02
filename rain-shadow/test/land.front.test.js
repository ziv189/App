// The Front (p.35), skied without a browser: every place starts where it should, a careful rider gets through it, and
// the main thing in it does what its text says. Sliding the rails themselves is tested with the rails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { made } from '../src/sim/land/regions/front.js';
import { on } from '../src/sim/land/regions/front-tools.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import { height, makeSample, PLACES, pieces, rails, sample, treeAt } from '../src/sim/world.js';

const KMH = 3.6;
const MINE = ['shirt', 'collar', 'ironing', 'spincycle', 'delicates', 'fold', 'wringer', 'lostproperty', 'steam', 'tumble', 'trap', 'pair'];

/** Map points along a run, `t` to the right of its middle. */
function along(run, from, to, t = 0, every = 10) {
  const way = [];
  for (let s = from; s <= to; s += every) {
    const p = on(run, s, t);
    way.push([p.x, p.z]);
  }
  return way;
}
const falls = (r) => r.events.filter((e) => e.what === 'falls').map((e) => `${e.X}, ${e.Z}: ${e.more}`);
const airs = (r) => r.events.filter((e) => e.what === 'lands').map((e) => ({ at: e.X, seconds: Number(e.more.match(/([\d.]+) s in/)[1]), far: Number(e.more.match(/([\d.]+) m far/)[1]), drop: Number(e.more.match(/([\d.]+) m drop/)[1]) }));
const clean = (r, what) => assert.deepEqual(falls(r), [], what);

/** Goes for one lip after the other, coming in the way each of them looks. Says which ones it left the snow from. */
function link(pattern, place, run, from, to, speed) {
  const lips = pieces.filter((p) => pattern.test(p.name || '')).map((p) => {
    const s = (p.long || p.net.rows.at(-1)) - 0.3;
    return { x: p.frame.px(s, 0), z: p.frame.pz(s, 0), fx: p.frame.fx, fz: p.frame.fz };
  });
  const got = new Set();
  let n = 0;
  let was = 0;
  const r = ride({
    place, way: along(run, from, to, 0, 12), speed, seconds: 130,
    hands(pad, s) {
      if (s.mode === 1 && was === 0) lips.forEach((l, i) => Math.hypot(s.p.x - l.x, s.p.z - l.z) < 4.5 && got.add(i));
      was = s.mode;
      while (n < lips.length && (s.p.x - lips[n].x) * lips[n].fx + (s.p.z - lips[n].z) * lips[n].fz > -1) n++;
      if (s.mode !== 0 || n === lips.length) return;
      const l = lips[n];
      const before = -((s.p.x - l.x) * l.fx + (s.p.z - l.z) * l.fz);
      if (before > 62) return;
      const back = Math.min(before * 0.62, before - Math.max(6, s.speed * 0.4));
      const x = l.x - l.fx * back - s.p.x;
      const z = l.z - l.fz * back - s.p.z;
      const most = pad.ly < 0 ? 0.6 : 1;
      pad.lx = Math.max(-most, Math.min(most, 3.2 * Math.atan2(s.v.x * z - s.v.z * x, s.v.x * x + s.v.z * z)));
    },
  });
  return { r, got: got.size, of: lips.length };
}

test('every place starts on the ground, clear of trees, looking downhill, with something to do', () => {
  const g = makeSample();
  for (const key of MINE) {
    const p = PLACES[key];
    assert.ok(p, `${key} has a start`);
    assert.ok(p.lines.length >= 3 && p.lines.length <= 5, `${key} has lines`);
    assert.equal(treeAt(p.x, p.z, 2), null, `${key} starts clear of trees`);
    sample(p.x, p.z, g);
    assert.ok(g.ny > 0.85, `${key} starts on a slope you can stand on`);
    assert.ok(height(p.x + p.fx * 15, p.z + p.fz * 15) < height(p.x, p.z) - 0.4, `${key} looks downhill`);
  }
});

test('Pressed Shirt is 2.1 km long and never slow', () => {
  const { shirt } = made.runs;
  assert.ok(shirt.length > 2080 && shirt.length < 2150, `${shirt.length} m`);
  let slowest = 99;
  const r = ride({ place: 'shirt', way: along(shirt, 20, 2080), speed: 25, seconds: 120, hands: (pad, s, t) => { if (t > 8) slowest = Math.min(slowest, s.speed); } });
  clean(r);
  assert.ok(mapX(r.s.p.x) < 1000, 'it gets to the bottom');
  assert.ok(slowest * KMH > 50, `slowest ${slowest * KMH} km/h`);
});

test('the other two runs keep you going too', () => {
  for (const [run, to] of [['past', 1470], ['iron', 900]]) {
    const p = on(made.runs[run], 6);
    let slowest = 99;
    const r = ride({ from: [p.x, p.z, p.faces, 5], way: along(made.runs[run], 20, to), speed: 15, seconds: 110, hands: (pad, s, t) => { if (t > 14) slowest = Math.min(slowest, s.speed); } });
    clean(r, run);
    assert.ok(slowest * KMH > 25, `${run}: slowest ${slowest * KMH} km/h`);
  }
});

test('Collar and Cuffs: all fourteen can be linked, and every one lands on the run', () => {
  const { r, got, of } = link(/^Cuff/, 'collar', made.runs.shirt, 545, 1960, 15);
  assert.equal(of, 14);
  assert.equal(got, 14);
  clean(r);
  for (const p of pieces.filter((q) => /^Cuff/.test(q.name || ''))) {
    const s = p.long - 0.1;
    const over = height(p.frame.px(s, 0), p.frame.pz(s, 0)) - height(p.frame.px(s + 0.4, 0), p.frame.pz(s + 0.4, 0));
    assert.ok(over > 0.5 && over < 2.3, `${p.name} is ${over} m high`);
  }
});

test('Spin Cycle: eight hits if you keep your speed, and then The Lint Trap', () => {
  const { r, got, of } = link(/^Spin Cycle \d/, 'spincycle', made.gully, 14, 440, 15);
  assert.equal(of, 8);
  assert.equal(got, 8);
  clean(r);
  const d = Math.hypot(r.s.p.x - gx(1504), r.s.p.z - gz(1582));
  assert.ok(d < 45, `it ends ${d} m from the middle of the bowl`);
  // Four to six meters from the floor to the top of the banks (p.35).
  for (const s of [120, 220, 320]) {
    const y = (t) => { const p = on(made.gully, s, t); return height(gx(p.x), gz(p.z)); };
    const bank = Math.min(Math.max(y(16), y(19), y(22)), Math.max(y(-16), y(-19), y(-22))) - y(0);
    assert.ok(bank > 3.8 && bank < 7, `${bank} m at ${s}`);
  }
});

test('The Lint Trap: straight out over the lip at several speeds, or round the wall first', () => {
  const out = [[1480, 1582], [1412, 1584], [1375, 1612]];
  for (const speed of [9, 15, 20]) clean(ride({ place: 'trap', way: [[1530, 1584], ...out], speed, seconds: 30 }), `${speed} m/s`);
  const wall = [];
  for (let a = 35; a >= -50; a -= 15) wall.push([1504 + 17 * Math.sin((a * Math.PI) / 180), 1582 - 17 * Math.cos((a * Math.PI) / 180)]);
  clean(ride({ place: 'trap', way: [[1524, 1572], ...wall, ...out], speed: 12, seconds: 30 }), 'the wall');
});

test('The Ironing Board: 50 km/h gets you across, 22 does not', () => {
  const p = on(made.board, 80);
  const drop = (a, b) => { const [q, w] = [on(made.board, a), on(made.board, b)]; return (Math.atan((height(gx(q.x), gz(q.z)) - height(gx(w.x), gz(w.z))) / (b - a)) * 180) / Math.PI; };
  assert.ok(drop(90, 250) > 2 && drop(90, 250) < 3, `${drop(90, 250)} degrees`);
  const across = (v) => ride({ from: [p.x, p.z, p.faces, v / KMH], way: along(made.board, 90, 330), seconds: 60, hands: (pad) => { pad.push = 0; } });
  const fast = across(50);
  clean(fast);
  assert.ok(fast.s.speed * KMH > 15 && fast.s.speed * KMH < 32, `${fast.s.speed * KMH} km/h at the far end`);
  assert.ok(across(22).s.speed * KMH < 14, `${across(22).s.speed * KMH} km/h: the slow one has to pole`);
});

test('Steam goes over the Board, and short or long both end well', () => {
  const on_ = [[2046, 2335], [1940, 2335], [1912, 2335], [1852, 2320], [1792, 2290]];
  for (const v of [7, 10, 14, 18]) {
    const r = ride({ from: [2150, 2335, 270, v], way: on_, seconds: 16 });
    clean(r, `${v} m/s`);
    const a = airs(r)[0];
    if (v >= 10) assert.ok(a.at < 2022 && a.seconds > 1.5, `${v} m/s lands at ${a.at} after ${a.seconds} s`);
  }
});

test('Delicates: the lane with its three air bumps, and the moguls beside it', () => {
  const end = [[2000, 1712], [1930, 1714]];
  const stop = (s) => s.p.x < gx(1960);
  const lane = ride({ place: 'delicates', way: [[2158, 1715.6], [2126, 1718.4], [2034, 1726.4], ...end], speed: 12, seconds: 40, stop });
  clean(lane);
  assert.ok(lane.events.filter((e) => e.what === 'leaves').length >= 3, 'three bumps');
  for (const t of [-7, 7]) clean(ride({ place: 'delicates', way: [[2158, 1715.6 + t], [2126, 1718.4 + t], [2034, 1726.4 + t], ...end], speed: 9, seconds: 45, stop }), `${t} m beside the lane`);
});

test('The Fold: rolls away to 28 degrees, and flat out still lands on the slope', () => {
  const o = [];
  for (let s = 0; s < 60; s += 2) o.push((height(gx(1985) - s, gz(2051.5 + s * 0.24)) - height(gx(1985) - s - 2, gz(2052 + s * 0.24))) / 2.056);
  const steep = (Math.atan(Math.max(...o)) * 180) / Math.PI;
  assert.ok(steep > 26 && steep < 31, `${steep} degrees`);
  clean(ride({ place: 'fold', way: [[2030, 2047], [1979, 2054], [1931, 2067], [1850, 2088]], speed: 14, seconds: 20 }));
  const r = ride({ from: [2165, 2015, 256.5, 24], way: [[2030, 2047], [1979, 2054], [1931, 2067], [1850, 2088]], seconds: 20 });
  clean(r, 'flat out');
  assert.ok(Math.max(...airs(r).map((a) => a.far)) > 20, 'and it flies');
});

test('Under the Wringer: both sides, and the middle', () => {
  const line = (x) => 1945 + (2330 - x) * (20 / 1350);
  for (const t of [-9, 0, 9]) {
    const way = [];
    for (let x = 2220; x > 1470; x -= 40) way.push([x, line(x) + t]);
    way.push([1400, 1938], [1330, 1930], [1217, 1935]);
    const r = ride({ place: 'wringer', way, speed: 13, seconds: 75 });
    clean(r, `${t} m off the line`);
    if (t) assert.ok(airs(r).length >= 6, 'it is one drop after another');
  }
});

test('Lost Property: a clear line through close trees, both ways', () => {
  const start = [[1840, 2470], [1800, 2466], [1752, 2477]];
  const end = [[1512, 2498], [1464, 2511], [1430, 2513], [1400, 2519], [1350, 2530], [1322, 2530]];
  for (const middle of [[[1704, 2474], [1656, 2488], [1608, 2486], [1560, 2499]], [[1712, 2474], [1680, 2466], [1640, 2461], [1595, 2465], [1555, 2480]]]) {
    clean(ride({ place: 'lostproperty', way: [...start, ...middle, ...end], speed: 10, help: 'cruise', seconds: 70 }));
  }
});

test('Tumble Dry: six turns without a push, neither slow nor wild', () => {
  for (const help of ['cruise', 'session']) {
    let slowest = 99;
    let fastest = 0;
    const r = ride({
      place: 'tumble', way: along(made.tumble, 74, 640, 0, 8), help, seconds: 70,
      hands(pad, s, t) {
        pad.push = 0;
        if (t > 5) [slowest, fastest] = [Math.min(slowest, s.speed), Math.max(fastest, s.speed)];
      },
    });
    clean(r, help);
    assert.ok(r.seconds < 60, 'it gets to the end');
    assert.ok(slowest * KMH > 25 && fastest * KMH < 70, `${slowest * KMH} to ${fastest * KMH} km/h`);
  }
});

test('Matching Pair: the lanes are the same, slow and flat out', () => {
  const { pair } = made;
  for (let s = 80; s < 310; s += 7) {
    const [a, b] = [on(pair, s, -7.6), on(pair, s, 7.6)];
    assert.ok(Math.abs(height(gx(a.x), gz(a.z)) - height(gx(b.x), gz(b.z))) < 0.7, `level at ${s} m`);
  }
  for (const t of [-7.6, 7.6]) for (const speed of [13, Infinity]) clean(ride({ place: 'pair', way: along(pair, 60, 330, t), speed, seconds: 40 }), `lane ${t} at ${speed}`);
});

test('the ways from one place to the next', () => {
  const WAYS = {
    'Canteen to Pressed Shirt': [[2346, 1972, 225, 2], [[2322, 1992], [2285, 2012], [2200, 2014], [2126, 2018]]],
    'Canteen to Starch': [[2300, 2016, 265, 6], [[2250, 2014], [2170, 2050], [2105, 2110], [2045, 2172], [2034, 2182]]],
    'to Clothesline': [[2330, 2532, 270, 10], [[2200, 2548], [2110, 2568], [2010, 2574], [1962, 2570]]],
    'Delicates to Spin Cycle': [[2034, 1715, 268, 8], [[1990, 1708], [1965, 1684], [1935, 1660], [1880, 1636]]],
    'the Trap to the bottom': [[1470, 1582, 270, 10], [[1412, 1584], [1375, 1612], [1345, 1680], [1315, 1770], [1275, 1850], [1228, 1926], [1120, 1932]]],
    'the Trap to the forest road': [[1470, 1582, 270, 10], [[1420, 1581], [1365, 1572], [1290, 1566], [1215, 1552], [1150, 1528]]],
    'Tumble Dry to the bottom': [[1888, 2474, 340, 10], [[1868, 2442], [1835, 2408], [1777, 2347], [1722, 2291], [1668, 2240], [1560, 2150], [1500, 2138]]],
    'off the Board': [[2085, 2420, 280, 9], [[2070, 2420], [2030, 2412], [1950, 2408], [1862, 2424]]],
    'Lost Property to town': [[1400, 2519, 270, 8], [[1350, 2530], [1288, 2508], [1232, 2448], [1185, 2340], [1120, 2200], [1060, 2090], [1000, 2046]]],
    'Lost Property to the park road': [[1400, 2519, 270, 8], [[1350, 2530], [1300, 2528], [1180, 2560], [1040, 2580], [890, 2590]]],
  };
  for (const [name, [from, way]] of Object.entries(WAYS)) {
    const [x, z] = way.at(-1);
    const r = ride({ from, way, speed: 14, seconds: 75, stop: (s) => Math.hypot(s.p.x - gx(x), s.p.z - gz(z)) < 14 });
    clean(r, name);
    assert.ok(Math.hypot(r.s.p.x - gx(x), r.s.p.z - gz(z)) < 14.5, `${name}: gets there, not to ${mapX(r.s.p.x)}, ${mapZ(r.s.p.z)}`);
  }
});

test('the boxes and logs can be reached: they begin right above the snow, with room before them', () => {
  const mine = rails.filter((r) => ['sleeve', 'log'].includes(r.name) && mapX(r.x[0]) < 2900 && mapX(r.x[0]) > 950 && mapZ(r.z[0]) > 1700 && mapZ(r.z[0]) < 2800);
  assert.ok(mine.length >= 6, `${mine.length} of them`);
  for (const r of mine) {
    const up = r.y[0] - height(r.x[0], r.z[0]);
    assert.ok(up > 0.05 && up < 0.2, `${r.name} begins ${up} m up`);
    const l = Math.hypot(r.x[1] - r.x[0], r.z[1] - r.z[0]);
    for (const d of [3, 8, 14]) {
      const x = r.x[0] - ((r.x[1] - r.x[0]) / l) * d;
      const z = r.z[0] - ((r.z[1] - r.z[0]) / l) * d;
      assert.equal(treeAt(x, z, 1), null, `nothing stands before the ${r.name}`);
    }
  }
});
