// The skier you see on a rail (p.54): the skis lie on the steel and not in it or over it, nothing in the body ever snaps,
// and it stands the way the man in the later clip does. What you hear and feel of it is checked at the end, and that
// nothing throws snow or leaves a track up there.

import { slide, RAIL } from './railride.js';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, DEG, dot, GROUND, len, over, round, under } from './coach.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { makePlace, nearestOn } from '../src/sim/railline.js';
import { makeTicks } from '../src/sim/railtick.js';
import { makePose } from '../src/view/body/pose.js';
import { SIZE } from '../src/view/body/skeleton.js';

const minus = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const apart = (a, b) => len(minus(a, b));
const copy = (p) => ({ x: p.x, y: p.y, z: p.z });
const fromPlumb = (a, b) => Math.acos((b.y - a.y) / apart(a, b)) * DEG;
const bentBy = (a, b, c) => 180 - Math.acos(dot(minus(a, b), minus(c, b)) / apart(a, b) / apart(c, b)) * DEG;
const LIMBS = [['hip', 'knee', SIZE.thigh], ['knee', 'ankle', SIZE.shin], ['shoulder', 'elbow', SIZE.upperArm], ['elbow', 'fist', SIZE.forearm + SIZE.palm]];

/** Sixty pictures a second of one slide in the rail yard. */
function film(o) {
  const shot = makeShot();
  const body = makePose();
  const pictures = [];
  let step = 0;
  const r = slide({
    help: 'cruise', after: 1.5, ...o,
    watch: (s, t) => {
      if (step++ % 4 !== 0) return;
      takeShot(shot, s);
      body.update(shot, step === 1 ? 0 : 1 / 60);
      const { at, hipJoint, legs, arms, feet } = body;
      const j = { hips: copy(at.hips), neck: copy(at.neck), head: copy(at.head) };
      for (const [i, side] of ['L', 'R'].entries()) {
        Object.assign(j, {
          [`hip${side}`]: copy(hipJoint[i]), [`knee${side}`]: copy(legs[i].mid), [`ankle${side}`]: copy(feet[i].ankle), [`foot${side}`]: copy(feet[i].at),
          [`ski${side}`]: copy(feet[i].ski.a), [`up${side}`]: copy(feet[i].ski.u),
          [`shoulder${side}`]: copy(arms[i].root), [`elbow${side}`]: copy(arms[i].elbow), [`fist${side}`]: copy(arms[i].fist),
        });
      }
      pictures.push({ t, mode: s.mode, rail: s.slide.rail, on: s.slide.time, swing: s.swing, turn: s.slide.turn, tip: s.slide.tip, from: copy(s.p), v: copy(s.v), j });
    },
  });
  return { r, pictures };
}

const swaps = (pad, s, t) => {
  if (t > 0.5 && t < 0.6) pad.lb = 1;
  if (t > 1.3 && t < 1.4) pad.rb = 1;
};
const lean = (x) => (pad, s, t) => { if (t > 0.3) pad.lx = x; };
const RUNS = {
  'a flat bar': { lane: 'flat' },
  'a kinked pipe': { lane: 'kinked' },
  'a kinked pipe, fast': { lane: 'kinked', speed: 12 },
  'a box': { lane: 'box' },
  'a log': { lane: 'log' },
  'a wire': { lane: 'wire' },
  'a ledge': { lane: 'ledge' },
  'a curve': { lane: 'curve' },
  'onto a box from the snow': { lane: 'rideon' },
  'over a gap': { lane: 'gap' },
  'high up': { lane: 'high' },
  'two swaps': { lane: 'long', hands: swaps },
  'popped off': { lane: 'long', hands: (pad, s, t) => { if (t > 0.5 && t < 0.9) pad.lt = pad.rt = 1; } },
  'off the right side': { lane: 'long', help: 'feet', hands: lean(0.8) },
  'off the left side': { lane: 'long', help: 'feet', hands: lean(-0.8) },
  'off the side of a box': { lane: 'box', help: 'feet', hands: lean(0.8) },
  'a glove on it': { lane: 'long', help: 'session', hands: (pad, s, t) => { if (t > 0.5 && t < 1.6) Object.assign(pad, { lt: 1, lx: -0.6 }); } },
  'spun onto it': { lane: 'flat', wind: 0.35 },
  'spun onto it the other way': { lane: 'long', wind: -0.35 },
  'spun off it': { lane: 'flat', hands: (pad, s, t) => { if (t > 0.45) pad.lb = 1; } },
  'coming in crooked': { lane: 'kinked', off: -0.15, turned: 2 },
  'coming in backward': { lane: 'flat', switched: true },
};
const films = new Map();
const filmed = (name) => {
  if (!films.has(name)) films.set(name, film(RUNS[name]));
  return films.get(name);
};

describe('The body on a rail', () => {
  test('skis lie on the steel: never more than 2 cm in it or over it', (t) => {
    const place = makePlace();
    const said = [];
    for (const name in RUNS) {
      let most = 0;
      let seen = 0;
      const { r, pictures } = filmed(name);
      const swapped = r.told.filter((e) => e.type === 'swap').map((e) => e.t);
      for (const { t: now, mode, rail, on, j } of pictures) {
        // The first moments the feet are still on their way, and in the middle of a swap both skis are in the air.
        if (mode !== RAIL || on < 0.1 || swapped.some((w) => now > w && now < w + 0.45)) continue;
        for (const side of ['L', 'R']) {
          // Right under the boot, where the ski crosses the rail.
          const f = j[`foot${side}`];
          const a = j[`ski${side}`];
          const p = { x: f.x + a.x * 0.045, y: f.y + a.y * 0.045, z: f.z + a.z * 0.045 };
          nearestOn(rail, p.x, p.z, place);
          if (place.past !== 0) continue;
          seen++;
          const off = (p.y - place.y) * j[`up${side}`].y;
          if (Math.abs(off) > Math.abs(most)) most = off;
          under(Math.abs(place.t), rail.wide / 2 + 0.06, `${name}: meters the boot stands beside the middle of it`);
        }
      }
      said.push(`${name} ${round(most * 100, 1)}`);
      over(seen, 20, `${name}: skis looked at`);
      under(Math.abs(most), 0.02, `${name}: meters between a ski and the top of the rail`);
    }
    t.diagnostic(`centimeters off at the most: ${said.join(', ')}`);
  });

  test('p.12 nothing snaps: no joint ever changes its speed by more than a quick kick does', (t) => {
    for (const name in RUNS) {
      const { pictures } = filmed(name);
      let worst = { by: 0 };
      let was = null;
      for (let i = 1; i < pictures.length; i++) {
        const a = pictures[i - 1];
        const b = pictures[i];
        const speeds = {};
        for (const k in b.j) speeds[k] = minus(minus(b.j[k], a.j[k]), minus(b.from, a.from));
        if (was) {
          for (const k in speeds) {
            const by = apart(speeds[k], was[k]) * 60;
            if (by > worst.by) worst = { by, k, t: b.t };
          }
        }
        was = speeds;
      }
      t.diagnostic(`${name}: ${worst.k} by ${round(worst.by, 1)} m/s at ${round(worst.t)} s`);
      under(worst.by, 22, `${name}: the ${worst.k} at ${round(worst.t)} s, m/s from one picture to the next`);
    }
  });

  test('arms and legs are always as long as they are', () => {
    for (const name in RUNS) {
      for (const { t, j } of filmed(name).pictures) {
        for (const [a, b, long] of LIMBS) {
          for (const side of ['L', 'R']) {
            const is = apart(j[a + side], j[b + side]);
            assert.ok(Math.abs(is - long) < 0.02, `${name} at ${round(t)} s: ${a} to ${b} on side ${side} is ${round(is, 3)} m, not ${long}`);
          }
        }
      }
    }
  });

  test('down on it tall, low a third of a second later, boots apart and the front leg long', (t) => {
    const { pictures } = filmed('a flat bar');
    const first = pictures.findIndex((p) => p.mode === RAIL);
    const at = (later) => pictures.find((p) => p.t >= pictures[first].t + later);
    const see = ({ j, turn }) => {
      const [back, front] = turn > 0 ? ['L', 'R'] : ['R', 'L']; // skis turned to the left: the right foot goes first
      return {
        chest: fromPlumb(j.hips, j.neck),
        boots: apart(j.ankleL, j.ankleR),
        behind: bentBy(j[`hip${back}`], j[`knee${back}`], j[`ankle${back}`]),
        ahead: bentBy(j[`hip${front}`], j[`knee${front}`], j[`ankle${front}`]),
      };
    };
    const touch = see(at(0.05));
    const low = see(at(0.38));
    t.diagnostic(`at the touch: chest ${round(touch.chest, 0)} degrees from plumb, boots ${round(touch.boots)} m apart, knees bent ${round(touch.behind, 0)} and ${round(touch.ahead, 0)}`);
    t.diagnostic(`0.38 s later: chest ${round(low.chest, 0)}, boots ${round(low.boots)}, knees ${round(low.behind, 0)} and ${round(low.ahead, 0)}`);
    under(touch.chest, 30, 'degrees the chest is over at the touch'); // 6 to 14 in the clip
    under(touch.boots, 0.5, 'meters between the boots at the touch'); // 0.39
    over(low.chest, 45, 'degrees the chest is over a third of a second later'); // 52 to 61
    over(low.boots, 0.58, 'meters between the boots then'); // 0.65 to 0.73
    over(low.behind, 70, 'degrees the knee behind is bent'); // 74 to 82
    under(low.ahead, 62, 'degrees the knee ahead is bent'); // 10 to 24
  });

  test('swaps are done in the air, and both skis come down again', () => {
    const { r, pictures } = filmed('two swaps');
    assert.equal(r.told.filter((e) => e.type === 'swap').length, 2);
    const place = makePlace();
    let highest = 0;
    for (const { mode, rail, swing, j } of pictures) {
      if (mode !== RAIL || Math.abs(swing) < 8) continue;
      nearestOn(rail, j.footL.x, j.footL.z, place);
      highest = Math.max(highest, j.footL.y - place.y);
    }
    over(highest, 0.06, 'meters the skis are off the steel in the middle of a swap');
    under(highest, 0.25, 'and no more than a hop');
  });

  test('about to fall off, the arms go the other way', (t) => {
    // Skis turned to the left: the right side of the rail is behind you, the left one is in front of your toes.
    const ahead = (name) => {
      const { pictures } = filmed(name);
      const last = pictures.filter((p) => p.mode === RAIL).at(-1);
      const way = last.turn > 0 ? 1 : -1;
      const { j } = last;
      const reach = (k) => dot(minus(j[`fist${k}`], j[`shoulder${k}`]), j.skiL);
      return { way, tip: last.tip, fists: (reach('L') + reach('R')) / 2 };
    };
    const right = ahead('off the right side');
    const left = ahead('off the left side');
    t.diagnostic(`fists ${round(right.fists)} m ahead of the shoulders falling back over the heels, ${round(left.fists)} m falling over the tips`);
    over(right.tip * right.way, 0.8);
    under(left.tip * left.way, -0.8);
    over(right.fists, 0.15, 'meters the fists are thrown ahead when you fall back');
    under(left.fists, 0.05, 'and when you fall forward they are not');
  });
});

describe('A rail for ears and hands', () => {
  test('every kink gives two ticks, one for each ski, and nothing else does', (t) => {
    const count = (o) => {
      const shot = makeShot();
      const ticks = makeTicks();
      const heard = [];
      let step = 0;
      const r = slide({
        help: 'cruise', ...o,
        watch: (s, time) => {
          if (step++ % 4 !== 0) return;
          takeShot(shot, s);
          const k = ticks(shot);
          if (k !== 0) heard.push([time, k]);
        },
      });
      assert.ok(r.on, 'never got onto it');
      return heard;
    };
    const kinked = count({ lane: 'kinked' });
    t.diagnostic(`ticks at ${kinked.map(([time, k]) => `${round(time)} s (${round(k)})`).join(', ')}`);
    assert.equal(kinked.length, 4, 'ticks on a pipe with two kinks');
    assert.ok(kinked[0][1] > 0 && kinked[3][1] < 0, 'the first bends up, the last one falls away');
    assert.equal(count({ lane: 'flat' }).length, 0, 'ticks on a straight bar');
    assert.equal(count({ lane: 'curve' }).length, 0, 'ticks in a soft curve');
  });
});
