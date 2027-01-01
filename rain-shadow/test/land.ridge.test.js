// The Ridge: every place can be skied, and does what its text says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import { extras } from '../src/sim/land/places.js';
import { BELL } from '../src/sim/land/regions/ridge-top.js';
import * as W from '../src/sim/world.js';

const KEYS = ['bell', 'hungout', 'hem', 'loudmouth', 'static', 'pegs', 'deadair', 'longwave', 'crosstalk'];
const named = (name) => W.pieces.filter((p) => p.name === name);
const middle = (p) => [mapX(p.frame.x), mapZ(p.frame.z)];
const line = (piece, every) => piece.curve.x.map((x, i) => [mapX(x), mapZ(piece.curve.z[i])]).filter((_, i) => i % every === 0);
const flights = (r) => r.events.filter((e) => e.what === 'lands').map((e) => ({ ...e, air: Number(e.more.match(/([\d.]+) s in/)[1]), far: Number(e.more.match(/([\d.]+) m far/)[1]), drop: Number(e.more.match(/([-\d.]+) m drop/)[1]) }));
const fine = (r, what) => assert.ok(!r.events.some((e) => e.what === 'falls'), `${what}: ${JSON.stringify(r.events.find((e) => e.what === 'falls'))}`);
const over = (a, b, what) => assert.ok(a > b, `${what}: ${a.toFixed(2)} should be over ${b}`);

// A careful way through every place, in map points.
const ROPE = named('Hung Out to Dry');
const PEGS = named('peg').map(middle);
/** Meters down the straight line over all nine pegs, from the first. */
function onRow(s) {
  const [a, b] = [PEGS[0], PEGS[8]];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l];
}
const WAYS = {
  bell: [[3290, 1938]],
  hem: [[3224, 1802], [3240, 1790], [3262, 1783], [3330, 1778]],
  static: [[3073, 437], [3068, 457], [3062, 484], [3050, 502]],
  loudmouth: [[3139, 923], [3160, 965], [3195, 980], [3235, 986], [3320, 975]],
  deadair: [[3118, 914], [3136, 940], [3155, 975], [3190, 984], [3235, 986]],
  longwave: [[3010, 560], [2987, 600], [2971, 640], [2963, 680], [2962, 720], [2969, 760], [2981, 800], [2995, 840]],
  crosstalk: [[3119, 2025], [3117, 2070], [3124, 2120], [3140, 2170], [3152, 2215], [3152, 2240]],
  hungout: ROPE.flatMap((p) => line(p, 4)),
  pegs: [onRow(-20), onRow(-12), onRow(0), onRow(95)],
};

test('every place has a start on the ground that faces the fun, and three lines or more', () => {
  for (const key of KEYS) {
    const p = W.PLACES[key];
    assert.ok(p, `${key} has a start`);
    assert.ok(p.lines.length >= 3, `${key} has lines`);
    const g = W.sample(p.x, p.z, W.makeSample());
    over(g.ny, 0.85, `${key}: level enough to stand`);
    assert.equal(W.treeAt(p.x, p.z, 2), null, `${key}: nothing in the way`);
    const [X, Z] = WAYS[key][0];
    const d = Math.hypot(gx(X) - p.x, gz(Z) - p.z);
    over(((gx(X) - p.x) * p.fx + (gz(Z) - p.z) * p.fz) / d, 0.8, `${key}: faces the way on`);
  }
  for (const key of ['deadair', 'longwave', 'crosstalk']) assert.ok(extras.find((e) => e.key === key && e.region === 'ridge'), key);
});

test('a careful rider gets through every place without falling', () => {
  for (const key of KEYS) {
    const [X, Z] = WAYS[key].at(-1);
    let near = Infinity;
    const arrived = (s) => (near = Math.min(near, Math.hypot(s.p.x - gx(X), s.p.z - gz(Z)))) < 15;
    const quiet = key === 'pegs' ? (pad, s) => { if (s.base.z > gz(PEGS[0][1]) - 2) pad.ly = 0; } : null;
    fine(ride({ place: key, way: WAYS[key], speed: key === 'hungout' ? 8 : 11, seconds: key === 'hungout' ? 100 : 40, stop: arrived, hands: quiet }), key);
    over(25, near, `${key}: meters from the end of the line`);
  }
});

test('The Bell hangs where you fly past it', () => {
  let near = 9;
  const r = ride({ place: 'bell', pop: true, seconds: 8, hands: (pad, s) => { near = Math.min(near, Math.hypot(s.p.x - gx(BELL.x), s.p.y + 0.7 - (BELL.up - 2260), s.p.z - gz(BELL.z))); } });
  fine(r, 'bell');
  over(1.6, near, 'meters from your head to the bell');
  over(flights(r)[0].air, 0.9, 'seconds in the air');
});

test('The Hem is 600 m long and 2 to 7 m high, and can be dropped where it is highest', () => {
  const [hem] = named('The Hem');
  over(hem.curve.length, 590, 'meters long');
  const steps = [];
  const c = hem.curve;
  for (let i = 20; i < c.count - 20; i++) {
    const at = (t) => W.height(c.x[i] - c.fz[i] * t, c.z[i] + c.fx[i] * t);
    steps.push(at(-0.1) - at(0.3));
  }
  over(Math.max(...steps), 6.5, 'the highest step');
  over(Math.min(...steps), 1.3, 'the lowest step');
  const r = ride({ from: [3250, 1572, 30, 9], way: [[3262, 1562], [3275, 1553], [3340, 1545]], seconds: 12 });
  fine(r, 'the 7 m');
  over(flights(r)[0].air, 1.1, 'seconds in the air');
});

test('Loudmouth: both rows of lips fly, and the lane between them does not', () => {
  const left = flights(ride({ place: 'loudmouth', way: [[3158, 937], [3182, 949], [3228, 960], [3320, 955]] }));
  const right = flights(ride({ place: 'loudmouth', way: [[3131, 920], [3147, 967], [3165, 991], [3186, 999], [3216, 1002], [3320, 975]] }));
  assert.equal(left.length, 2);
  assert.equal(right.length, 2);
  over(left[1].air, 1.1, 'the 4 m lip, seconds');
  over(right[1].air, 0.9, 'the 3 m lip, seconds');
  assert.equal(flights(ride({ place: 'loudmouth', way: WAYS.loudmouth })).length, 0);
});

test('Static: down the iced roof, over the gap, onto the shed, and off', () => {
  const r = flights(ride({ place: 'static', way: WAYS.static }));
  assert.equal(r.length, 2);
  const shed = named('battery shed')[0].frame;
  over(5, Math.hypot(r[0].X - mapX(shed.x), r[0].Z - mapZ(shed.z)), 'meters from the middle of the shed');
  over(r[1].drop, 1.8, 'meters down from the shed');
});

test('The Pegs: nine in a row, at any speed from 25 to 40 km/h', () => {
  const nine = named('peg').slice(0, 9);
  for (let i = 1; i < 9; i++) {
    const gap = Math.hypot(nine[i].frame.x - nine[i - 1].frame.x, nine[i].frame.z - nine[i - 1].frame.z) - 3;
    assert.ok(gap > 1.95 && gap < 4.05, `${gap} m between them`);
  }
  for (const speed of [6.5, 8, 9, 10, 11.5]) {
    const hit = new Set();
    let snow = 0;
    const r = ride({ place: 'pegs', way: WAYS.pegs, speed, seconds: 30, hands: (pad, s) => {
      if (s.base.z < nine[0].z0 || s.base.z > nine[8].z1) return;
      pad.ly = 0; // brake before them, not on them
      if (s.mode !== 0) return;
      const on = nine.findIndex((p) => Math.abs(p.frame.s(s.base.x, s.base.z)) < 1.55 && Math.abs(p.frame.t(s.base.x, s.base.z)) < 1.65);
      if (on >= 0) hit.add(on);
      if (s.base.y - W.bare(s.base.x, s.base.z) < 0.5) snow++;
    } });
    fine(r, `pegs at ${speed} m/s`);
    assert.equal(hit.size, 9, `pegs touched at ${speed} m/s`);
    assert.equal(snow, 0, 'steps on the snow between them');
  }
});

test('Hung Out to Dry is a good 600 m long and 1 to 3 m wide on top', () => {
  assert.equal(ROPE.length, 3);
  over(ROPE.reduce((sum, p) => sum + p.curve.length, 0), 590, 'meters long');
  const wide = ROPE.map((p) => {
    const c = p.curve;
    const i = Math.round(c.count / 2);
    const at = (t) => W.height(c.x[i] - c.fz[i] * t, c.z[i] + c.fx[i] * t);
    let t = 0;
    while (at(0) - at(t) < 0.35 && t < 5) t += 0.05;
    return 2 * t;
  });
  over(wide[0], 2, 'the wide part');
  over(wide[1], wide[2], 'it gets narrower');
});

test('Long Wave and Crosstalk throw you again and again', () => {
  over(flights(ride({ place: 'longwave', way: WAYS.longwave, seconds: 30 })).length, 5.5, 'airs on Long Wave');
  const cross = flights(ride({ place: 'crosstalk', way: WAYS.crosstalk, speed: 15 }));
  over(cross.length, 2.5, 'airs over the spine');
});

test('the rails can be reached', () => {
  // Skis over the start of the rail: not under it, and not more than a good hop above it.
  const reach = (name, from, way) => {
    const r = W.rails.find((q) => q.name === name);
    let best = 9;
    ride({ from, way, seconds: 9, hands: (pad, s) => {
      if (Math.hypot(s.base.x - r.x[0], s.base.z - r.z[0]) > 1.2) return;
      best = Math.min(best, Math.abs((s.mode === 1 ? s.p.y - 0.92 : s.base.y) - r.y[0]));
    } });
    over(0.45, best, `${name}: meters from the skis to its start`);
  };
  reach('Dead Air', [3104, 888, 155, 13], [[3118, 920], [3125, 933], [3147, 972]]);
  reach('washing line', [3042, 2442, 196, 11], [[3034.5, 2466], [3033, 2480], [3030, 2512]]);
  reach('driftwood', [3012, 3126, 213, 9], [[3004, 3143], [2998, 3155]]);
});
