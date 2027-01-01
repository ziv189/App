// Hollis (p.34): does everything stand where you can reach it, and does it do what its text says?

import assert from 'node:assert/strict';
import test from 'node:test';
import { ride } from '../tools/try.mjs';
import { gx, gz } from '../src/sim/land/map.js';
import { GARDEN, HEDGE, LANE, LAUNDRY, PLOW, ROOFS, SALE, SOAP, STATION } from '../src/sim/land/regions/hollis-streets.js';
import * as W from '../src/sim/world.js';

const SPOTS = ['spool', 'dentist', 'sender', 'roofs', 'stationwall', 'hedge', 'plowgap', 'chute'];
const OWN = ['clotheslines', 'banister', 'yardsale'];
const sea = (p) => W.height(gx(p.x), gz(p.z)) + 2260;
const P = (a, s, t = 0) => [a.at(s, t).x, a.at(s, t).z];
const falls = (r) => r.events.filter((e) => e.what === 'falls').map((e) => `${e.more} at ${e.X}, ${e.Z}`);
const flights = (r) => r.events.filter((e) => e.what === 'lands').map((e) => ({ x: e.X, far: Number(/([\d.]+) m far/.exec(e.more)?.[1] ?? 0), air: Number(/([\d.]+) s in/.exec(e.more)?.[1] ?? 0) }));
const from = (a, s, t, speed) => [...P(a, s, t), a.faces, speed];
const railOf = (name) => W.rails.filter((r) => r.name === name);

test('every place has a start on the ground, three lines or more, and a run-in without a wall in it', () => {
  for (const key of [...SPOTS, ...OWN]) {
    const p = W.PLACES[key];
    assert.ok(p, `${key} has a start`);
    assert.ok(p.lines.length >= 3 && p.text.length > 10, `${key} says what to do`);
    assert.equal(W.treeAt(p.x, p.z, 1), null, `${key}: nothing stands on the start`);
    for (let s = 0; s < 10; s += 0.5) {
      const step = W.height(p.x + p.fx * (s + 0.5), p.z + p.fz * (s + 0.5)) - W.height(p.x + p.fx * s, p.z + p.fz * s);
      assert.ok(Math.abs(step) < 0.4, `${key}: the first 10 m are smooth, ${step.toFixed(2)} at ${s}`);
    }
  }
});

test('a careful rider gets past every spot', () => {
  const ways = {
    spool: [GARDEN, [[0, 0], [14, -4], [62, -4], [72, 0], [90, 0], [104, 0]]],
    dentist: [SOAP, [[119, 0], [150, -6.5], [185, -6.5], [215, 0]]],
    sender: [SOAP, [[245, 0], [270, -5.5], [300, -5.5]]],
    roofs: [ROOFS, [[-17, 0], [-2, 9], [60, 9]]],
    hedge: [HEDGE, [[72, 0], [96, 4], [108, 14]]],
    plowgap: [PLOW, [[196, 0], [270, 10.5], [330, 10.5], [370, 0]]],
    chute: [LAUNDRY, [[4, 0], [126, 0]]],
    banister: [STATION, [[192, 0], [235, -9], [300, -9], [330, 0]]],
    yardsale: [SALE, [[1, 0], [16, -7.5], [135, -7.5]]],
    clotheslines: [SOAP, [[2, 25], [14, 12], [60, 9], [110, 0]]],
  };
  for (const [key, [a, way]] of Object.entries(ways)) {
    const r = ride({ place: key, way: way.slice(1).map(([s, t]) => P(a, s, t)), speed: key === 'plowgap' ? 9 : 10, seconds: 32 });
    assert.deepEqual(falls(r), [], key);
    const [x, z] = P(a, ...way.at(-1));
    const end = r.events.at(-1);
    assert.ok(Math.hypot(end.X - x, end.Z - z) < 9, `${key}: arrives below, ${end.X}, ${end.Z}`);
  }
});

test('the street under Station Wall can be ridden as a fast corner', () => {
  const r = ride({ place: 'stationwall', way: [P(LANE, 70, -2), [838, 2155], [824, 2160], [806, 2175], [790, 2195], [768, 2204], P(SALE, 60, -7.5)], seconds: 24 });
  assert.deepEqual(falls(r), []);
  const top = Math.max(...Array.from({ length: 40 }, (_, i) => W.height(gx(830), gz(2140 + i * 0.5))));
  const floor = W.height(gx(830), gz(2166));
  assert.ok(top - floor > 4.5 && top - floor < 6, `5 m high, ${(top - floor).toFixed(1)}`);
});

test('14 stairs, 11 m of rail with two kinks, and room to jump all of it', () => {
  const [r] = railOf('The Dentist');
  assert.equal(r.count, 5);
  assert.ok(r.length > 10 && r.length < 11.5, `${r.length.toFixed(1)} m`);
  const steps = [];
  for (let s = 164; s < 176; s += 0.05) if (sea(SOAP.at(s, 0)) - sea(SOAP.at(s + 0.05, 0)) > 0.12) steps.push(s);
  assert.equal(steps.length, 14);
  const gap = ride({ from: from(SOAP, 119, 1.7, 11), pop: true, seconds: 9 });
  assert.deepEqual(falls(gap), []);
  assert.ok(flights(gap).some((f) => f.far > 8.4), 'over all the stairs');
});

test('the rails at the post office are 8 m long and 3 m apart', () => {
  const [a] = railOf('Return');
  const [b] = railOf('Sender');
  for (const r of [a, b]) assert.ok(r.length > 7.6 && r.length < 8.9, `${r.length.toFixed(1)} m`);
  assert.ok(Math.abs(Math.hypot(a.x[0] - b.x[0], a.z[0] - b.z[0]) - 3) < 0.05);
});

test('three roofs, every landing a takeoff, with and without a pop', () => {
  const at = (s) => sea(ROOFS.at(s));
  assert.ok(Math.abs(at(12.9) - at(13.1) - 2.5) < 0.2 && Math.abs(at(25.9) - at(26.1) - 3) < 0.25, 'steps of 2.5 and 3 m');
  for (const speed of [7.5, 10]) for (const pop of [false, true]) {
    const r = ride({ from: from(ROOFS, -17, 0, speed), pop, seconds: 12 });
    assert.deepEqual(falls(r), [], `${speed} m/s`);
    assert.ok(flights(r).filter((f) => f.air > 0.6).length >= 3, 'three flights');
  }
});

test('the wires, the long handrail and all the garden rails can be reached', () => {
  const reach = [['Spool 2', GARDEN], ['Spool 3', GARDEN], ['Spool 4', GARDEN], ['Spool 5', GARDEN], ['Spool 6', GARDEN], ['Spool 7', GARDEN], ['Spool 8', GARDEN], ['The Dentist', SOAP], ['Return', SOAP], ['Sender', SOAP], ['The Banister', STATION], ['the long dinner table', SALE], ['the sofa', SALE], ['the wardrobe', SALE], ['the garden fence', HEDGE], ['the water main', PLOW]];
  for (const [name, a] of reach) {
    const [r] = railOf(name);
    const [fx, fz] = [Math.sin((a.faces * Math.PI) / 180), -Math.cos((a.faces * Math.PI) / 180)];
    let over = -9;
    const speed = name === 'the water main' ? 12 : 9;
    ride({
      from: [r.x[0] - fx * 14 + 2140, r.z[0] - fz * 14 + 3240, a.faces, speed], seconds: 5,
      stop: (s) => {
        if ((s.base.x - r.x[0]) * fx + (s.base.z - r.z[0]) * fz < 0.5) return false;
        over = s.base.y - r.y[0];
        return true;
      },
    });
    assert.ok(over > -0.12 && over < 0.6, `${name}: boots ${over.toFixed(2)} m over its start`);
  }
  assert.ok(railOf('The Banister')[0].length > 57, 'the longest handrail in town');
  assert.equal(railOf('Clothesline').length, 4);
});

test('the flights of the great staircase can be jumped one by one', () => {
  const r = ride({ from: from(STATION, 192, 3, 11), pop: true, seconds: 13 });
  assert.deepEqual(falls(r), []);
  assert.ok(flights(r).filter((f) => f.far > 5).length >= 3);
});

test('the clotheslines end soft if you miss them', () => {
  const r = ride({ from: from(SOAP, 2, 23.7, 11), seconds: 7.5 }); // between two wires
  assert.deepEqual(falls(r), []);
  assert.ok(r.events.some((e) => e.what === 'lands'));
});

test('12 m over the plow, rolling in from the start, with and without a pop', () => {
  for (const pop of [false, true]) {
    const r = ride({ place: 'plowgap', pop, seconds: 14 });
    assert.deepEqual(falls(r), []);
    assert.ok(flights(r)[0].far > 11.9, `${flights(r)[0].far} m`);
  }
  const small = ride({ from: from(PLOW, 196, -16, 11), seconds: 13 });
  assert.deepEqual(falls(small), []);
  assert.ok(flights(small)[0].far > 8);
});

test('off the lid of the piano, into the bed', () => {
  const r = ride({ place: 'yardsale', seconds: 9 });
  assert.deepEqual(falls(r), []);
  assert.ok(flights(r)[0].far > 5);
});

test('the chute is 40 m long, finds everybody who comes through the door, and ends on the dock', () => {
  for (const t of [-2.4, 0, 2.4]) {
    const r = ride({ from: from(LAUNDRY, 4, t, 11), way: [P(LAUNDRY, 50, t), P(LAUNDRY, 64), P(LAUNDRY, 120, -2)], seconds: 26 });
    assert.deepEqual(falls(r), [], `${t} m beside the middle`);
  }
  assert.ok(sea(LAUNDRY.at(100)) > 1900.9 && LAUNDRY.at(129).x > 300, 'the dock is dry, and far from the river');
});

test('Quick Wash in one run: Spool, The Dentist, Return to Sender, the roofs, Laundry Chute (p.8)', () => {
  const r = ride({
    place: 'spool', seconds: 110,
    way: [P(GARDEN, 90, -3), P(SOAP, 8), P(SOAP, 160, 2), P(SOAP, 300), [535, 1974], [524, 2000], [527, 2030], P(ROOFS, 0), P(ROOFS, 60), P(LAUNDRY, 6), P(LAUNDRY, 120)],
  });
  assert.deepEqual(falls(r), []);
  assert.ok(r.seconds < 105, `${r.seconds.toFixed(0)} s`);
  const [x] = P(LAUNDRY, 110);
  assert.ok(r.events.at(-1).X < x, 'arrives on the dock');
});
