// The body you see on top of the skiing: how it stands before a spin and folds after a landing, that nothing in
// it ever snaps (p.12 "nothing snaps into a pose"), and that arms and legs stay as long as they are.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, GROUND, len, over, ride, rolling, round, startAt, under } from './coach.js';
import { hit } from './bots.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { makePose } from '../src/view/body/pose.js';
import { SIZE } from '../src/view/body/skeleton.js';

const minus = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const apart = (a, b) => len(minus(a, b));
const copy = (p) => ({ x: p.x, y: p.y, z: p.z });
const LIMBS = [['hip', 'knee', SIZE.thigh], ['knee', 'ankle', SIZE.shin], ['shoulder', 'elbow', SIZE.upperArm], ['elbow', 'fist', SIZE.forearm + SIZE.palm]];

/** Sixty pictures a second of one run, from the start until `until` or the end. */
function film({ seconds = 7, ...o }) {
  const shot = makeShot();
  const body = makePose();
  const pictures = [];
  let step = 0;
  const r = ride({
    seconds,
    ...o,
    watch: (s, t) => {
      if (step++ % 4 !== 0) return;
      takeShot(shot, s);
      body.update(shot, step === 1 ? 0 : 1 / 60);
      const { at, hipJoint, legs, arms, feet } = body;
      const j = { hips: copy(at.hips), neck: copy(at.neck), head: copy(at.head) };
      for (const [i, side] of ['L', 'R'].entries()) {
        Object.assign(j, {
          [`hip${side}`]: copy(hipJoint[i]), [`knee${side}`]: copy(legs[i].mid), [`ankle${side}`]: copy(feet[i].ankle), [`foot${side}`]: copy(feet[i].at),
          [`shoulder${side}`]: copy(arms[i].root), [`elbow${side}`]: copy(arms[i].elbow), [`fist${side}`]: copy(arms[i].fist),
        });
      }
      pictures.push({ t, mode: s.mode, lipIn: s.lipIn, big: s.mode === AIR && s.flight.lands > 1, from: copy(s.p), j });
    },
  });
  return { r, pictures };
}

/** The bot of the filming tools: off Pour with everything in its hands. */
const off = (o, more) => {
  const bot = hit({ pushes: 0, crouchAt: 0.1, ...o });
  const memory = {};
  return {
    seconds: 5.5,
    setup: (s) => startAt(s, rolling('pour', 2)),
    player: (pad, t, s) => {
      bot(pad, s, memory, t);
      more?.(pad, t, s, memory);
    },
  };
};
const mute = (pad, t, s) => {
  if (s.mode !== AIR || s.airTime < 0.4 || s.airTime > 1.5) return;
  Object.assign(pad, { lt: 0, rt: 1, lx: 0.9, ly: 0.2, rx: -0.9, ry: 0 });
};
/** Over the jump without touching anything, and then a hand plant at full speed on the slope below it. */
const plant = (side) => ({
  seconds: 8.6,
  setup: (s) => s.goTo('pour', true),
  player: (pad, t, s) => {
    if (t < 6.2 || t > 8 || s.mode !== GROUND) return;
    pad.lx = pad.rx = 0.9 * side;
    pad[side < 0 ? 'lt' : 'rt'] = 1;
    if (t > 7 && t < 7.1) pad.push = 1;
  },
});
const layback = {
  seconds: 2.5,
  setup: (s) => startAt(s, { x: -300, z: 0, speed: 8 }),
  player: (pad, t) => {
    if (t > 0.2 && t < 0.45) pad.lt = pad.rt = 0.95;
    if (t > 0.5) Object.assign(pad, { ly: -1, ry: -1, lt: 1, rt: 1 });
  },
};

const RUNS = {
  'straight air': off({}),
  '360 to the left': off({ hold: 0.27 }),
  '720 to the right': off({ hold: 0.4, dir: -1, tuck: [0.2, 0.9, 0.8] }),
  'double back flip': off({ y: -1, tuck: [0.3, 0.9, 1] }),
  'left double cork, mute': off({ hold: 0.9, x: -0.35, y: -0.55, tuck: [0.25, 0.4, 0.8] }, mute),
  'right double cork, open': off({ hold: 0.9, dir: -1, x: 0.35, y: -0.55, tuck: [0.25, 1.35, 0.8] }),
  'a little pop into a layback': layback,
  'hand plant on the left': plant(-1),
  'hand plant on the right': plant(1),
};
const films = new Map();
const filmed = (name) => {
  if (!films.has(name)) films.set(name, film(RUNS[name]));
  return films.get(name);
};

describe('The body', () => {
  test('p.12 nothing snaps: no joint ever changes its speed by more than a quick kick does', (t) => {
    for (const name in RUNS) {
      const { r, pictures } = filmed(name);
      assert.equal(r.heard('fall').length, 0, `${name}: ${r.s.why}`);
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

  test('a big spin is braced: tall, one ski far out until the last tenth of a second, and feet together right after', (t) => {
    for (const name of ['left double cork, mute', 'right double cork, open']) {
      const { pictures } = filmed(name);
      const leaves = pictures.find((p) => p.big).t;
      const wide = (from, to) => pictures.filter((p) => p.t - leaves >= from && p.t - leaves <= to).map((p) => apart(p.j.footL, p.j.footR));
      const set = wide(-0.35, -0.12);
      const after = wide(0.15, 0.35);
      t.diagnostic(`${name}: boots ${round(Math.min(...set))} to ${round(Math.max(...set))} m apart, then ${round(Math.max(...after))} m`);
      over(Math.min(...set), 0.9, `${name}: meters between the boots while it is braced`); // 1.2 at the most in two clips
      under(Math.max(...after), 0.45, `${name}: and in the air`);
    }
  });

  test('a landing goes on for a third of a second, and standing up again takes longer', (t) => {
    const { pictures } = filmed('straight air');
    const flight = pictures.findIndex((p) => p.big);
    const touch = pictures.findIndex((p, i) => i > flight && p.mode === GROUND);
    const high = pictures.slice(touch - 1, touch + 80).map((p) => ({ t: p.t - pictures[touch].t, up: apart(p.j.hips, { x: (p.j.footL.x + p.j.footR.x) / 2, y: (p.j.footL.y + p.j.footR.y) / 2, z: (p.j.footL.z + p.j.footR.z) / 2 }) }));
    const low = high.reduce((a, b) => (b.up < a.up ? b : a));
    const at = (time) => high.reduce((a, b) => (Math.abs(b.t - time) < Math.abs(a.t - time) ? b : a)).up;
    t.diagnostic(`hips ${round(at(0))} m over the skis at touchdown, ${round(at(0.13))} at 0.13 s, lowest ${round(low.up)} at ${round(low.t)} s, ${round(at(0.6))} at 0.6 s, ${round(at(1))} at 1 s`);
    over(low.t, 0.28, 'seconds from touchdown to the lowest point'); // 0.35 in Video 1, 0.4 in the later clips
    under(low.t, 0.45, 'seconds from touchdown to the lowest point');
    under(low.up, 0.5, 'hips over the skis at the lowest point, m'); // 0.40 and 0.42
    under(at(0.6), 0.65, 'still low after 0.6 seconds, m'); // 0.47
    over(at(1), 0.7, 'up again after a second, m'); // 0.80
  });
});
