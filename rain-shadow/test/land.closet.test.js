// The Linen Closet: every place can be skied by somebody careful, and every one does what its text says.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ride } from '../tools/try.mjs';
import { curve } from '../src/sim/land/frames.js';
import { ground } from '../src/sim/land/mountain.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import * as low from '../src/sim/land/regions/closet-low.js';
import * as mid from '../src/sim/land/regions/closet-mid.js';
import * as top from '../src/sim/land/regions/closet-top.js';
import * as ways from '../src/sim/land/regions/closet-ways.js';
import * as W from '../src/sim/world.js';

const KEYS = ['sheet', 'thread', 'duvet', 'corners', 'mattress', 'bed', 'sleeve', 'bunks', 'fight', 'rod', 'drawstring'];
const { sheet, bed, fight } = top.parts;
const { duvet, sleeve } = mid.parts;
const { thread, CREEK, TRUNK, ROD } = low.parts;
const at = (on, s, t = 0) => on.point(s, t).slice(0, 2);
const high = ([x, z]) => W.height(gx(x), gz(z)) + 2260;
const bare = ([x, z]) => ground(gx(x), gz(z)) + 2260;
const named = (name) => W.pieces.filter((p) => p.name === name);
const nose = (p) => [mapX(p.frame.x), mapZ(p.frame.z)];
const rod = (s) => [ROD.x + Math.sin((ROD.faces * Math.PI) / 180) * s, ROD.z - Math.cos((ROD.faces * Math.PI) / 180) * s];
const line = (path, step = 6) => {
  const c = curve(path, step);
  return Array.from(c.x, (x, i) => [mapX(x), mapZ(c.z[i])]);
};

/** Somebody careful: snowplows above `cap` m/s while on the line, and steers as hard as it takes when off it. */
function careful(path, cap) {
  const p = path.map(([x, z]) => [gx(x), gz(z)]);
  let leg = 1;
  return (pad, s) => {
    if (s.mode !== 0) return;
    while (leg < p.length - 1 && (s.p.x - p[leg][0]) * (p[leg][0] - p[leg - 1][0]) + (s.p.z - p[leg][1]) * (p[leg][1] - p[leg - 1][1]) > 0) leg++;
    const dx = p[leg][0] - p[leg - 1][0];
    const dz = p[leg][1] - p[leg - 1][1];
    const l = Math.hypot(dx, dz) || 1;
    const right = ((s.p.z - p[leg - 1][1]) * dx - (s.p.x - p[leg - 1][0]) * dz) / l;
    const turned = Math.atan2(s.v.z * dx - s.v.x * dz, s.v.x * dx + s.v.z * dz);
    if (Math.hypot(s.v.x, s.v.z) < 2) return;
    const want = -turned * 2.2 - right * 0.16;
    pad.ly = 0;
    pad.lx = Math.max(-1, Math.min(1, want));
    if (s.speed > cap && s.lipIn > 0.6 && Math.abs(want) < 0.3) {
      pad.ly = -1;
      pad.lx = Math.max(-0.24, Math.min(0.24, want));
    }
  };
}

/** Ski a line from a place and come out at its end. Returns the airs, in seconds, and how deep each one went. */
function ski(place, way, { cap = 11, seconds = 40 } = {}) {
  const [a, b] = [way.at(-2), way.at(-1)];
  const past = (s) => s.mode === 0 && Math.hypot(mapX(s.p.x) - b[0], mapZ(s.p.z) - b[1]) < 30 && (mapX(s.p.x) - b[0]) * (b[0] - a[0]) + (mapZ(s.p.z) - b[1]) * (b[1] - a[1]) > 0;
  let leaves = 0;
  const airs = [];
  const r = ride({ place, way, seconds, hands: careful(way, cap), stop: past });
  for (const e of r.events) {
    assert.notEqual(e.what, 'falls', `${place} at ${cap} m/s: ${e.more} at ${e.X}, ${e.Z}`);
    if (e.what === 'leaves') leaves = e;
    if (e.what === 'lands') airs.push({ time: e.t - leaves.t, far: Math.hypot(e.X - leaves.X, e.Z - leaves.Z), down: leaves.up - e.up });
  }
  assert.ok(r.seconds < seconds - 0.1, `${place} at ${cap} m/s never came to the end, stopped at ${r.events.at(-1).X}, ${r.events.at(-1).Z}`);
  return airs;
}
/** The tallest edge between two places, in meters. */
function stepDown(on, from, to, t) {
  let most = 0;
  for (let s = from; s < to; s += 0.2) most = Math.max(most, high(at(on, s, t)) - high(at(on, s + 0.2, t)));
  return most;
}
const longest = (airs) => airs.reduce((a, b) => (b.time > a.time ? b : a), { time: 0, far: 0, down: 0 });
const big = (airs) => airs.filter((a) => a.time > 0.4).length;

describe('The Linen Closet', () => {
  test('every start stands on the snow, faces downhill, and has its lines', () => {
    for (const key of KEYS) {
      const p = W.PLACES[key];
      assert.ok(p, `${key} has no start`);
      assert.ok(p.lines.length >= 3, `${key} has fewer than three lines`);
      assert.equal(W.treeAt(p.x, p.z, 1.5), null, `${key} starts in a tree`);
      assert.ok(Math.abs(W.height(p.x, p.z) - ground(p.x, p.z)) < 0.3, `${key} starts on top of something`);
      assert.ok(W.height(p.x, p.z) > W.height(p.x + p.fx * 20, p.z + p.fz * 20), `${key} faces uphill`);
    }
  });

  test('p.37 Fitted Sheet: eleven pillows, 62 m, three ways down', () => {
    const pillows = named('Fitted Sheet');
    assert.equal(pillows.length, 11);
    for (const p of pillows) assert.ok(p.front >= 2 && p.front <= 5);
    const drop = pillows[0].top - bare(at(sheet, 204));
    assert.ok(drop > 57 && drop < 68, `${drop} m from top to bottom`);
    for (const cap of [9, 99]) assert.ok(big(ski('sheet', [at(sheet, 20), ...pillows.map(nose), at(sheet, 220), at(sheet, 245)], { cap })) >= 8);
    ski('sheet', [at(sheet, 20, 4), ...named('the bolsters').map(nose), at(sheet, 185, 13), at(sheet, 245, 4)]);
    ski('sheet', [at(sheet, 20, -4), ...sheet.along(50, 210, -14), at(sheet, 245, -10)]);
  });

  test('p.37 The Mattress: 11 m in the middle, 6 on the right, 3 on the left, and soft at any speed', () => {
    const edge = (t) => stepDown(bed, 157, 167, t);
    for (const [t, want] of [[0, 11], [24, 6], [-29, 3]]) assert.ok(Math.abs(edge(t) - want) < 1.1, `${edge(t)} m at ${t}`);
    for (const t of [0, 24, -29]) {
      for (const cap of [7, 99]) {
        const a = longest(ski('mattress', [at(bed, 125, t / 2), at(bed, 160, t), at(bed, 200, t), at(bed, 250, t / 3), at(bed, 262)], { cap }));
        assert.ok(a.time > (t === 0 ? 1.6 : 1), `${a.time} s in the air`);
      }
    }
  });

  test('Bunk Beds: 4 m off the top one, 2 m off the bottom one', () => {
    const lanes = [[-5, 3.6, 4.8], [4, 1.6, 2.6]];
    for (const [t, least, most] of lanes) {
      const up = stepDown(bed, 300, 310, t);
      assert.ok(up > least && up < most, `${up} m`);
      for (const cap of [8, 99]) assert.ok(longest(ski('bunks', [at(bed, 262, t), at(bed, 285, t), at(bed, 306, t), at(bed, 325, t), at(bed, 395)], { cap })).time > 0.6);
    }
  });

  test('Pillow Fight: three stacks of the same height, and nobody gets there much sooner', () => {
    const times = [-15, 0, 15].map((t) => {
      const way = [at(fight, 8, t * 0.8), at(fight, 18, t), at(fight, 95, t), at(fight, 130, t / 3)];
      ski('fight', way);
      return ride({ place: 'fight', way, seconds: 30, hands: careful(way, 99) }).seconds;
    });
    assert.ok(Math.max(...times) - Math.min(...times) < 2.5, `${times}`);
  });

  test('p.37 The Duvet: 6 m tall, and long enough in the air for two front flips', () => {
    const [p] = named('The Duvet');
    assert.ok(Math.abs(p.top - bare(at(duvet, 77)) - 6) < 0.3);
    assert.ok(longest(ski('duvet', [at(duvet, 30), at(duvet, 110), at(duvet, 150)], { cap: 99 })).time > 1.5);
    for (const t of [0, -17, 15]) ski('duvet', [at(duvet, 40, t * 0.9), at(duvet, 77, t), at(duvet, 110, t * 0.7), at(duvet, 150)]);
  });

  test('p.37 Hospital Corners: off one wall, onto the other', () => {
    const hip = [[1660, 832], [1639, 864], [1603, 881], [1575, 894]];
    for (const cap of [11, 99]) {
      const a = longest(ski('corners', hip, { cap }));
      assert.ok(a.time > 0.7 && a.far > 7, `${a.time} s, ${a.far} m`);
    }
  });

  test('p.37 Long Sleeve: 24 m of log, 0.4 to 1.5 m up, and the snow leads onto it', () => {
    const r = W.rails.find((q) => q.name === 'Long Sleeve');
    assert.ok(Math.abs(r.length - 24.5) < 1, `${r.length} m`);
    const up = (i) => r.y[i] - ground(r.x[i], r.z[i]);
    assert.ok(Math.abs(up(0) - 0.4) < 0.1 && Math.abs(up(r.count - 1) - 1.5) < 0.1);
    const way = [at(sleeve, 40), at(sleeve, 90), at(sleeve, 140)];
    let speed = 0;
    let foot = 0;
    ride({
      place: 'sleeve', way, seconds: 20, hands: careful(way, 11),
      stop: (s) => {
        if (s.p.x > r.x[0] + 0.2) return false;
        speed = s.speed;
        foot = s.base.y - r.y[0];
        return true;
      },
    });
    assert.ok(speed > 7 && speed < 14, `${speed} m/s at the log`);
    assert.ok(Math.abs(foot) < 0.25, `skis ${foot} m over the end of the log`);
    for (const t of [-8, 7]) ski('sleeve', [at(sleeve, 40, t), at(sleeve, 90, t), at(sleeve, 140)]);
  });

  test('p.37 Under the Bed: room to ski under the spruce, and a creek to follow to the cellar and out', () => {
    const r = W.rails.find((q) => q.name === 'the fallen spruce');
    const way = line(CREEK);
    const [x, z] = low.parts.trunkMiddle;
    assert.ok((r.y[0] + r.y[r.count - 1]) / 2 + 2260 - high([x, z]) > 2.6, 'the trunk is too low');
    assert.ok(TRUNK > 60);
    for (const cap of [9, 99]) ski('bed', way, { cap });
  });

  test('p.37 Thread Count: 400 m of trees with gaps of 3 to 4 m, and one line to read', () => {
    let trunks = 0;
    for (let s = 20; s < thread.long - 20; s += 2) {
      for (let t = 6; t < 30; t += 2) {
        const p = thread.at(s, t);
        if (W.treeAt(gx(p.x), gz(p.z), 1)) trunks++;
      }
    }
    assert.ok(trunks > 400, `${trunks} trunks beside the thread`);
    // 9 m/s is a careful speed in there, and it is 430 m long.
    ski('thread', thread.line.along(0, thread.line.length - 6), { cap: 9, seconds: 60 });
  });

  test('Curtain Rod: five planks and a drop, at more than one speed', () => {
    const heights = [30, 55, 78, 98, 115].map((s) => high(rod(s)) - bare(rod(s)));
    assert.ok(Math.max(...heights) > 2.4 && Math.max(...heights) < 4, `${heights}`);
    // Snow lies under the planks now, so that they are no wall for whoever crosses them. Slowly you roll through the gaps
    // and only the end is a drop. Fast you fly over them as before.
    const way = [rod(0), rod(60), rod(110), rod(150)];
    assert.ok(longest(ski('rod', way, { cap: 8 })).down > 2.5);
    assert.ok(ski('rod', way, { cap: 99 }).length >= 4);
  });

  test('The Drawstring: three kickers on the right, and the speed lasts to the end', () => {
    const { road } = ways.parts;
    const way = [];
    for (let s = 10; s < road.length - 5; s += 10) {
      const p = road.point(s, 4.5);
      way.push([mapX(p.x), mapZ(p.z)]);
    }
    assert.ok(big(ski('drawstring', way, { cap: 99, seconds: 130 })) >= 3);
  });

  test('from the hut to Hollis in one go, without falling and without pushing', () => {
    const way = line([...bed.along(110, 230), ...bed.along(245, 307, -5), ...bed.along(320, 400), ...ways.parts.WAYS[4].path, ...sleeve.along(10, 120), ...ways.parts.TRACK, ...ways.parts.ROAD.slice(2)]
      .filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 4));
    ski('mattress', way, { cap: 99, seconds: 170 });
  });
});
