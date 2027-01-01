// The Sock Drawer (p.41): every place can be skied, and every place does what its text says. Each test is a real run.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { curve } from '../src/sim/land/frames.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import { WAY } from '../src/sim/land/regions/sock-apron.js';
import { spot } from '../src/sim/land/regions/sock-ground.js';
import { LOST } from '../src/sim/land/regions/sock-hidden.js';
import { lace, LIPS } from '../src/sim/land/regions/sock-lace.js';
import * as Overtime from '../src/sim/land/regions/sock-overtime.js';
import { LEFT, RIGHT } from '../src/sim/land/regions/sock-pair.js';
import { END, ODD, THREAD } from '../src/sim/land/regions/sock-thread.js';
import * as W from '../src/sim/world.js';
import { ride } from '../tools/try.mjs';

const KEYS = ['leftsock', 'rightsock', 'lostsock', 'needle', 'costume', 'apron', 'overtime', 'shoelace', 'loosethread', 'patch'];
const NEW = ['shoelace', 'loosethread', 'patch'];

/** On sand a turn arrives late, so a good rider steers little. Above `most` m/s he stops hard, left and right in turn, until map x `until`. */
function rider(most = Infinity, until = 0) {
  let side = 1;
  let braking = false;
  return (pad, s) => {
    if (s.mode !== 0) return;
    if (s.sand) pad.lx = Math.max(-1, Math.min(1, pad.lx * 0.4 - s.lean * 1.1));
    else if (mapX(s.p.x) < until && (s.speed > most || (braking && s.speed > most * 0.75))) {
      if (!braking) side = Math.abs(pad.lx) > 0.05 ? Math.sign(pad.lx) : -side;
      pad.ly = -1;
      pad.lx = side * 0.9;
      braking = true;
      return;
    }
    braking = false;
  };
}

/** Points along a path from `from` meters on, `t` to the right of it. */
function along(path, from = 0, t = 0, step = 15) {
  const c = curve(path, 5);
  const out = [];
  for (let s = from; s < c.length; s += step) {
    const p = spot(c, s, t);
    out.push([p.x, p.z]);
  }
  out.push(path.at(-1).slice(0, 2));
  return out;
}

const go = (o) => ride({ seconds: 60, hands: rider(o.most, o.until), ...o });
const fell = (r) => r.events.filter((e) => e.what === 'falls').map((e) => `${e.X}, ${e.Z}: ${e.more}`);
const flights = (r, least = 0.8) => r.events.filter((e) => e.what === 'lands' && parseFloat(e.more.split(', ')[1]) >= least);
const air = (e) => parseFloat(e.more.split(', ')[1]);
const far = (e) => parseFloat(e.more.split(', ')[2]);
const near = (r, X, Z, m) => r.run.some(([x, z]) => Math.hypot(mapX(x) - X, mapZ(z) - Z) < m);
const over = (s, t = 0) => Overtime.point(s, t);
const DOWN = [...along(LEFT, 30).slice(0, -3), ...WAY.slice(2), over(0), over(425)];

test('ten places, each with a start on the ground and three things to do', () => {
  const g = W.makeSample();
  for (const key of KEYS) {
    const p = W.PLACES[key];
    assert.ok(p, `${key} has no start`);
    assert.ok(p.lines.length >= 3, `${key} has too few lines`);
    W.sample(p.x, p.z, g);
    assert.ok(g.y - W.height(p.x + p.fx * 12, p.z + p.fz * 12) > 2, `${key} does not face down the hill`);
    assert.equal(W.treeAt(p.x, p.z, 1), null, `${key} starts in a tree or a post`);
  }
  for (const key of NEW) assert.equal(W.PLACES[key].kind, 'extra');
});

test('the Handshake runs from The Bell to the pond without a stop', () => {
  const at = {};
  let last = 0;
  const r = go({
    place: 'leftsock', way: DOWN, most: 18, until: 3560, seconds: 90,
    stop(s) {
      const X = mapX(s.p.x);
      for (const x of [3650, 3800, 4000]) if (last < x && X >= x) at[x] = s.speed * 3.6;
      last = X;
      return X > 4474;
    },
  });
  assert.deepEqual(fell(r), []);
  assert.ok(r.seconds > 50 && r.seconds < 85, `${r.seconds.toFixed(0)} s`);
  assert.ok(at[3650] > 100 && at[3650] < 145, `${at[3650]} km/h onto the sand`);
  assert.ok(at[3800] > 65 && at[4000] > 65, `the apron carries you: ${at[3800]} and ${at[4000]} km/h`);
  assert.equal(flights(r, 1.3).length, 5, 'five steps, five jumps');
  assert.ok(r.s.speed * 3.6 > 60, 'and the pond wants more than 45 km/h');
});

test('whoever points Left Sock from the top still gets down', () => {
  const r = go({ place: 'leftsock', way: DOWN, seconds: 80 });
  assert.deepEqual(fell(r), []);
  assert.ok(r.seconds < 62);
});

test('the gap in the rib leads from Left Sock into the open snow above Right Sock’s mouth', () => {
  for (const speed of [12, 24]) {
    const r = go({ from: [3355, 1965, 125, speed], way: [[3376, 1987], [3384, 1994], [3470, 2080], [3550, 2165], [3625, 2210]], seconds: 20 });
    assert.deepEqual(fell(r), [], `at ${speed} m/s`);
    const jump = flights(r, 1.5)[0];
    assert.ok(far(jump) > 35 && far(jump) < 65, `${far(jump)} m`);
  }
});

test('Right Sock leads to the low end of Overtime', () => {
  const r = go({ place: 'rightsock', way: [...along(RIGHT, 25).slice(0, -1), [3700, 2250], [3800, 2285], [3900, 2300], over(-60, 45), over(420, 45)], most: 15, until: 3480, seconds: 90 });
  assert.deepEqual(fell(r), []);
  assert.ok(mapX(r.s.p.x) > 4400, `stopped at ${mapX(r.s.p.x)}`);
});

test('Lost Sock: rock in the way, and a way through', () => {
  const top = W.height(gx(3254.5), gz(2572));
  assert.ok(top > W.height(gx(3249.5), gz(2572)) + 6, 'the curtain stands above the snow you come from');
  const r = go({ place: 'lostsock', way: along(LOST, 20), seconds: 40 });
  assert.deepEqual(fell(r), []);
  assert.ok(near(r, 3240, 2611, 9) && mapX(r.s.p.x) > 3520);
  const folds = go({ from: [3320, 2640, 90, 12], way: [[3370, 2628], [3425, 2657], [3478, 2630], [3530, 2650], [3640, 2655], [3700, 2646]], seconds: 30 });
  assert.deepEqual(fell(folds), []);
  assert.ok(flights(folds).length >= 2);
});

test('the Darning Needle is 2.2 m wide and lets you go at 100 km/h', () => {
  let eye = 0;
  const r = go({ place: 'needle', way: [[3680, 1541]], seconds: 15, stop(s) { if (!eye && mapX(s.p.x) > 3497) eye = s.speed * 3.6; return false; } });
  assert.deepEqual(fell(r), []);
  assert.ok(eye > 90 && eye < 115, `${eye} km/h`);
  const rise = (z) => W.height(gx(3497), gz(z)) - W.height(gx(3497), gz(1541));
  assert.ok(Math.abs(rise(1540.1)) < 0.2 && Math.abs(rise(1541.9)) < 0.2, 'room for two skis');
  assert.ok(rise(1538.6) > 1.5 && rise(1543.4) > 1.5, 'and for nothing else');
  const top = go({ from: [3420, 1533, 90, 6], way: [[3440, 1531.5], [3468, 1533.5], [3500, 1535.5], [3680, 1541]], seconds: 15 });
  assert.deepEqual(fell(top), [], 'over the left wall');
  const thimble = go({ from: [3530, 1552, 90, 12], way: [[3680, 1552]], seconds: 12 });
  assert.deepEqual(fell(thimble), []);
  assert.ok(flights(thimble, 1.4).length === 1);
});

test('Costume Change and the Long Apron: smooth in the middle, something to do at the sides', () => {
  const middle = go({ place: 'costume', way: [...along(WAY, 40), over(-40)], seconds: 30 });
  assert.deepEqual(fell(middle), []);
  assert.equal(flights(middle, 0.3).length, 0, 'nothing throws you down the middle');
  for (const [from, t] of [[75, 30], [165, -27]]) {
    const way = along(WAY, from, t);
    const p = spot(curve(WAY, 5), from, t);
    const side = go({ from: [p.x, p.z, p.faces, 16], way: way.slice(1, 9), seconds: 14 });
    assert.deepEqual(fell(side), []);
    assert.ok(flights(side, 1).length >= 1);
  }
  const g = W.makeSample();
  const c = curve(WAY, 5);
  for (const s of [150, 250, 350]) {
    const p = spot(c, s);
    W.sample(gx(p.x), gz(p.z), g);
    const steep = (Math.acos(g.ny) * 180) / Math.PI;
    assert.ok(g.surface.kind === 'sand' && steep > 28 && steep < 32, `${steep} degrees after ${s} m`);
  }
});

test('Overtime works at every speed, and every landing feeds the next step', () => {
  for (const pop of [false, true]) {
    for (const speed of [12, 32]) {
      for (const t of [0, 15, -45]) {
        const r = ride({ from: [...over(-85, t), Overtime.AT.faces, speed], way: [over(425, t)], pop, seconds: 45 });
        assert.deepEqual(fell(r), [], `${speed} m/s, ${t} m beside the middle`);
        assert.ok(mapX(r.s.p.x) > 4400 && mapX(r.s.p.x) < 4485, 'and it ends before the pond');
        if (t === 0) for (const e of flights(r, 1).slice(1)) assert.ok(air(e) > 1.6 && far(e) > 33, e.more);
      }
    }
  }
});

test('Shoelace: four gaps, clean when jumped and soft when rolled', () => {
  for (const speed of [12, 16, Infinity]) {
    const r = go({ place: 'shoelace', way: [...along(lace.x.map((x, i) => [mapX(x), mapZ(lace.z[i])]), 15, 0, 8), ...END.slice(1)], speed, seconds: 90 });
    assert.deepEqual(fell(r), [], `held at ${speed} m/s`);
    for (const s of LIPS) assert.ok(near(r, spot(lace, s + 12).x, spot(lace, s + 12).z, 6));
    if (speed === 16) for (const e of flights(r).slice(0, 4)) assert.ok(far(e) > 13, e.more);
  }
});

test('the threads carry you across the sand, where bare sand would stop you', () => {
  const r = go({ place: 'loosethread', way: [...along(THREAD, 25), over(60, -45), over(420, -40)], seconds: 110 });
  assert.deepEqual(fell(r), []);
  assert.ok(mapX(r.s.p.x) > 4400, 'from the needle to the pond');
  const other = go({ from: [3541, 2652, 90, 12], way: along(ODD, 15), seconds: 80 });
  assert.deepEqual(fell(other), []);
  assert.ok(mapX(other.s.p.x) > 4360);
});

test('The Patch: take off white, land gold', () => {
  const c = curve(THREAD, 5);
  const g = W.makeSample();
  for (const speed of [10, 24]) {
    const a = spot(c, 190, -2);
    const r = go({ from: [a.x, a.z, a.faces, speed], way: [[220, 0], [255, 3.4], [276, 3.6], [300, 6], [330, 4], [400, 0]].map(([s, t]) => { const p = spot(c, s, t); return [p.x, p.z]; }), seconds: 20 });
    assert.deepEqual(fell(r), []);
    const off = r.events.find((e) => e.what === 'leaves');
    const down = flights(r, 1)[0];
    W.sample(gx(off.X), gz(off.Z), g);
    assert.equal(W.sample(gx(off.X) - 0.3, gz(off.Z) - 1.5, g).surface.kind, 'snow');
    assert.equal(W.sample(gx(down.X), gz(down.Z), g).surface.kind, 'sand');
  }
});

test('the rails lie where you can roll onto them', () => {
  const c = curve(THREAD, 5);
  for (const name of ['the fence rail', 'the sleeper', 'the aglet']) {
    const r = W.rails.find((a) => a.name === name);
    assert.ok(r && r.length > 12);
    assert.ok(r.y[0] - W.height(r.x[0], r.z[0]) < 0.2);
  }
  // Fast enough to slide all of it when you get there.
  const rail = W.rails.find((a) => a.name === 'the fence rail');
  let speed = 0;
  const a = spot(c, 440, -3);
  go({ from: [a.x, a.z, a.faces, 14], way: [[470, -3], [500, -3], [538, -3]].map(([s, t]) => { const p = spot(c, s, t); return [p.x, p.z]; }), seconds: 12, stop(s) { speed = s.speed; return Math.hypot(s.p.x - rail.x[0], s.p.z - rail.z[0]) < 2.5; } });
  assert.ok(speed > 9, `${speed} m/s`);
});
