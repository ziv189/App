// The body you see on top of the skiing: how it stands before a spin and folds after a landing, that nothing in
// it ever snaps (p.12 "nothing snaps into a pose"), and that arms and legs stay as long as they are.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, DEG, DOWN, dot, GROUND, len, list, over, ride, rolling, round, startAt, under } from './coach.js';
import { hit } from './bots.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { height, SHIFT } from '../src/sim/world.js';
import { makePose } from '../src/view/body/pose.js';
import { SIZE } from '../src/view/body/skeleton.js';

const minus = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const apart = (a, b) => len(minus(a, b));
const copy = (p) => ({ x: p.x, y: p.y, z: p.z });
const between = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
/** Degrees between the line from a to b and straight up, and in the corner a-b-c. */
const fromPlumb = (a, b) => Math.acos((b.y - a.y) / apart(a, b)) * DEG;
const corner = (a, b, c) => Math.acos(dot(minus(a, b), minus(c, b)) / apart(a, b) / apart(c, b)) * DEG;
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
          [`ski${side}`]: copy(feet[i].ski.a),
          [`shoulder${side}`]: copy(arms[i].root), [`elbow${side}`]: copy(arms[i].elbow), [`fist${side}`]: copy(arms[i].fist),
        });
      }
      pictures.push({ t, mode: s.mode, lipIn: s.lipIn, snow: copy(s.n), v: copy(s.v), big: s.mode === AIR && s.flight.lands > 1, from: copy(s.p), j });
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

/** Spinning on the tips where the dune ends, until the sand lets go. */
const butter = {
  place: 'shift',
  seconds: 3,
  setup: (s) => startAt(s, { x: SHIFT.brinkX + 2, speed: 3.2 }),
  player: (pad, t, s) => {
    if (s.mode === GROUND && t < 2) Object.assign(pad, { lb: 1, ly: 0.9 });
    if (s.mode === AIR && s.landIn < 0.2) pad.lt = pad.rt = 0.4;
  },
};
/** A hand goes down, the skis swing round it, and then backward over the other hand. */
const around = {
  seconds: 3.6,
  setup: (s) => startAt(s, { x: -440, z: -16, speed: 10 }),
  player: (pad, t, s) => {
    if (s.mode !== GROUND) return;
    if (t > 0.3 && t < 2.3) Object.assign(pad, { lx: -0.7, rx: -0.7, lt: 1 });
    if (t > 0.7 && t < 1.2) pad.lb = 1;
    if (t > 2 && t < 2.1) pad.push = 1;
  },
};
/** Both sticks to one side and back again. */
const shifty = off({}, (pad, t, s) => {
  if (s.mode === AIR && s.airTime > 0.4 && s.airTime < 1.5) pad.lx = pad.rx = -1;
});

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
  'butter on the crest of the dune': butter,
  'hand spin, and backward over the other hand': around,
  shifty,
};
const films = new Map();
const filmed = (name) => {
  if (!films.has(name)) films.set(name, film(RUNS[name]));
  return films.get(name);
};

describe('The body', () => {
  test('whatever happens, there is a body: crashes, bailing out, riding backward, every grab, sand', () => {
    const grabs = [[0, 0, 0, 0], [0.9, 0.2, -0.9, 0], [0, -0.7, 0, -0.7], [0, -1, 0, -1], [0, 0, 0, 0.9], [-0.8, -0.8, 0, 0], [0, 0.9, 0, 0], [0, 0.9, 0, 0.9], [-0.9, -0.9, -0.9, -0.9]];
    const runs = grabs.flatMap((feet) => [['lt'], ['rt'], ['lt', 'rt']].map((keys) => off({}, (pad, t, s) => {
      if (s.mode !== AIR || s.airTime < 0.3 || s.airTime > 1.6) return;
      for (const k of keys) pad[k] = 1;
      [pad.lx, pad.ly, pad.rx, pad.ry] = feet;
    })));
    const crash = { ...off({ hold: 0.33, y: -1 }), seconds: 9 }; // over and round, and nowhere near finished
    const bail = off({}, (pad, t, s) => { if (s.mode === AIR && s.airTime > 0.8 && s.airTime < 0.9) pad.bail = 1; });
    const backward = off({ hold: 0.5, tuck: [0.2, 0.9, 0.8] });
    const sand = { place: 'shift', seconds: 9, player: ((bot, memory) => (pad, t, s) => bot(pad, s, memory, t))(hit({ pushes: 1, hold: 0.8 }), {}) };
    const seen = new Set();
    for (const run of [...runs, crash, bail, backward, sand]) {
      const { r, pictures } = film(run);
      for (const e of r.heard('fall')) seen.add(e.b);
      for (const { t, mode, j } of pictures) {
        seen.add(`mode ${mode}`);
        for (const k in j) assert.ok(len(j[k]) < 1e5, `${k} is nowhere at ${round(t)} s, mode ${mode}`); // also catches what is not a number
      }
    }
    assert.ok(seen.has(`mode ${DOWN}`), 'nobody fell, so falling was not looked at');
  });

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

  test('a crash tumbles and slides, it never shakes', (t) => {
    const said = [];
    for (const [name, o] of [['720 that never got small', { hold: 0.85 }], ['back flip let go too late', { y: -1, tuck: [0.3, 1.9, 1] }], ['front flip', { y: 1 }], ['loop', { x: -1, y: 0 }]]) {
      const { r, pictures } = film({ ...off(o), seconds: 8 });
      if (r.heard('fall').length === 0) continue;
      const high = pictures.filter((p) => p.mode === DOWN).map((p) => p.j.hips.y - p.from.y);
      let flicks = 0; // the hips up and straight back again, by more than five centimeters
      for (let i = 2; i < high.length; i++) {
        const a = high[i - 1] - high[i - 2];
        const b = high[i] - high[i - 1];
        if (a * b < 0 && Math.min(Math.abs(a), Math.abs(b)) > 0.05) flicks++;
      }
      said.push(`${name} ${flicks}`);
      under(flicks, 5, `${name}: times the hips flick up and straight back`); // 13 before, until the trip back to the marker
    }
    t.diagnostic(`flicks: ${said.join(', ')}`);
    over(said.length, 2, 'crashes to look at');
  });

  test('out of a cork the chest is up at the touch, and then it gives more than the knees do', (t) => {
    const { pictures } = film(off({ hold: 0.9, x: -0.35, y: -0.55, tuck: [0.25, 1.3, 0.8] }));
    const touch = pictures.findIndex((p, i) => p.mode === GROUND && i > pictures.findIndex((q) => q.big));
    const at = (later) => pictures.find((p) => p.t >= pictures[touch].t + later);
    const bent = ({ j, snow }) => Math.acos(dot(minus(j.neck, j.hips), snow) / apart(j.neck, j.hips)) * DEG;
    const level = bent(at(-0.5));
    const first = bent(at(0.05));
    const later = bent(at(0.33));
    t.diagnostic(`chest from the slope's up: ${round(level, 0)} half a second before, ${round(first, 0)} at the touch, ${round(later, 0)} a third of a second later`);
    under(first, 42, 'degrees the chest is bent at the touch'); // 14 to 43 in eleven corks out of thirteen
    over(later, 38, 'degrees it is bent a third of a second later'); // 24 to 75, mostly 54
  });

  test('p.12 in a straight air the skis stay side by side, in a big spin and a cork they hardly ever do', (t) => {
    const said = [];
    for (const [name, o, least, most] of [['straight air', {}, 0, 10], ['720', { hold: 0.4 }, 10, 60], ['double cork', { hold: 0.9, x: -0.35, y: -0.55, tuck: [0.25, 1.3, 0.8] }, 14, 60]]) {
      const { pictures } = film(off(o));
      const air = pictures.filter((p) => p.big);
      const middle = air.slice(Math.round(air.length * 0.3), Math.round(air.length * 0.65));
      const open = middle.reduce((sum, { j }) => sum + Math.acos(Math.min(1, dot(j.skiL, j.skiR))) * DEG, 0) / middle.length;
      said.push(`${name} ${round(open, 0)}`);
      over(open, least, `degrees between the skis in the middle of a ${name}`); // 23 to 39 in the later clips...
      under(open, most, `degrees between the skis in the middle of a ${name}`); // ...and next to nothing in Video 4
    }
    t.diagnostic(`degrees between the skis: ${said.join(', ')}`);
  });

  test('p.2 when a spin is judged crooked you can see it: the skis never come down looking straight', (t) => {
    let falls = 0;
    let least = 90;
    for (const dir of [1, -1]) {
      for (const hold of [0.35, 0.45]) {
        for (const until of list(0.3, 1.5, 0.04)) {
          const { r, pictures } = film(off({ hold, dir, tuck: [0.2, until, 0.8] }));
          const end = r.told.find((e) => e.t > 2 && (e.type === 'fall' || e.type === 'land'));
          if (end?.type !== 'fall' || !/too far|short/.test(end.why)) continue;
          falls++;
          const { j, v } = pictures.filter((p) => p.t < end.t).at(-1);
          const way = Math.atan2(v.z, v.x) - Math.atan2(j.skiL.z, j.skiL.x);
          least = Math.min(least, Math.abs(Math.asin(Math.sin(way))) * DEG); // forward or backward, both are straight
        }
      }
    }
    t.diagnostic(`${falls} falls, and in the last picture the skis were at least ${round(least, 0)} degrees off`);
    over(falls, 8, 'spins that came down crooked');
    over(least, 12, 'degrees off in the last picture');
  });

  test('down backward you bow over long legs, you do not sit down', (t) => {
    const { r, pictures } = film(off({ hold: 0.5, tuck: [0.2, 0.9, 0.8] }));
    assert.match(r.heard('land').find((e) => e.c).c, /900/);
    const touch = pictures.findIndex((p, i) => p.mode === GROUND && i > pictures.findIndex((q) => q.big));
    const at = pictures.find((p) => p.t >= pictures[touch].t + 0.3).j;
    const bow = fromPlumb(at.hips, at.neck);
    const long = apart(at.hips, between(at.footL, at.footR));
    t.diagnostic(`0.3 s after the touch: chest ${round(bow, 0)} degrees from plumb, hips ${round(long)} m over the skis`);
    over(bow, 45, 'degrees the chest is folded'); // 59 to 80 in five landings of three clips
    over(long, 0.8, 'meters from the skis to the hips'); // 0.85 to 0.93
  });

  test('over one hand the arm is straight and the head stays off the snow', (t) => {
    const { pictures } = film(RUNS['hand plant on the left']);
    const start = pictures.find((p) => p.t > 7 && p.mode === AIR).t;
    const on = pictures.filter((p) => p.t >= start + 0.08 && p.t <= start + 0.42);
    const bent = on.map(({ j }) => 180 - corner(j.shoulderL, j.elbowL, j.fistL));
    const low = Math.min(...on.map(({ j }) => j.head.y - height(j.head.x, j.head.z)));
    t.diagnostic(`elbow bent by ${round(Math.max(...bent), 0)} degrees at the most, head never under ${round(low)} m`);
    under(Math.max(...bent), 50, 'degrees in the elbow that carries you'); // 0 to 19 in the film
    over(low, 0.5, 'meters from the head to the snow'); // 0.7
  });

  test('p.51 brink butter: stretched out over the tips, not crouching on them', (t) => {
    const pressed = [];
    const { r, pictures } = film({
      place: 'shift',
      seconds: 3,
      setup: (s) => startAt(s, { x: SHIFT.brinkX + 2, speed: 3.2 }),
      player: (pad, now, s) => {
        if (s.mode === GROUND) Object.assign(pad, { lb: 1, ly: 0.9 });
        pressed.push(s.butter !== 0 && s.buttered > 0.35);
      },
    });
    const { j } = pictures[Math.floor(pressed.lastIndexOf(true) / 4) - 12];
    const long = apart(j.hips, between(j.ankleL, j.ankleR));
    const chest = fromPlumb(j.hips, j.neck);
    t.diagnostic(`hips ${round(long)} m from the boots, chest ${round(chest, 0)} degrees from plumb; ${r.heard('land').find((e) => e.b)?.c ?? ''}`);
    over(long, 0.82, 'meters from the boots to the hips'); // 0.92 to 0.98 in the clip, in taller boots
    over(chest, 50, 'degrees the chest lies over');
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

test('every pose the body asks for exists', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const folder = new URL('../src/view/body/', import.meta.url);
  const poses = await import('../src/view/body/poses.js');
  for (const file of readdirSync(folder)) {
    for (const [, name] of readFileSync(new URL(file, folder), 'utf8').matchAll(/\bP\.([A-Z_]+)\b/g)) assert.ok(name in poses, `${file} wants the pose ${name}`);
  }
});
