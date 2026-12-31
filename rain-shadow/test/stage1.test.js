// Acceptance tests for stage 1 of Rain Shadow: one jump on snow (Pour), one dune (Short Shift).
// They hold the skiing to what the bible promises. The page is in every name (p.NN), and the expected
// numbers were written down from the bible before anyone looked at how the skiing works.
// A red test means the game and the bible disagree. Fix the skiing or ask Ziv, never bend the test.
//
// Run all:       node --test test/stage1.test.js        (under a minute)
// Run one part:  node --test --test-name-pattern=grab test/stage1.test.js
// The lines that start with an "i" in the output are the measured numbers.
//
// First come the tools: ride() skis with any hands, startAt() puts you anywhere, hit() is one jump told the
// way a coach would tell it. Then the promises, in this order: the two spots, the pop, in the air, the wind-up,
// trick names, grabs, landing, crashing, the marker, on the ground, Short Shift, it holds up.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import { Skier } from '../src/sim/skier.js';
import { makePad } from '../src/sim/hands.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { height, POUR, SHIFT } from '../src/sim/world.js';
import { SKIS, SURFACES } from '../src/sim/numbers.js';

const HZ = 240; // p.22 and p.74: physics runs at 240 steps a second
const G = 9.81; // p.46
const DEG = 180 / Math.PI;
const KMH = 3.6;
const GROUND = 0;
const AIR = 1;
const DOWN = 2;
const PLACES = ['pour', 'shift'];
const LIMITS = ['real', 'pushed', 'unreal'];
const HELPS = ['cruise', 'session', 'feet'];
const LIMIT = { // p.46, the table "Three physics limits"
  real: { pop: 1.5, spin: 760, save: 15 },
  pushed: { pop: 3, spin: 850, save: 25 },
  unreal: { pop: 5.5, spin: 950, save: 35 },
};
const BUTTONS = ['lx', 'ly', 'rx', 'ry', 'lt', 'rt', 'lb', 'rb', 'push', 'bail', 'drop', 'back'];
const LANDING_HELP = { cruise: 25, session: 10, feet: 0 }; // p.45, the table "Control help"

// ---------------------------------------------------------------- small maths

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a) => Math.hypot(a.x, a.y, a.z);
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const list = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const round = (v, n = 2) => +v.toFixed(n);

/** Where a direction of the body (right, up, back) points in the world. */
function turnBy(q, x, y, z) {
  const tx = 2 * (q.y * z - q.z * y);
  const ty = 2 * (q.z * x - q.x * z);
  const tz = 2 * (q.x * y - q.y * x);
  return {
    x: x + q.w * tx + q.y * tz - q.z * ty,
    y: y + q.w * ty + q.z * tx - q.x * tz,
    z: z + q.w * tz + q.x * ty - q.y * tx,
  };
}

/** The turn between two orientations as an axis times an angle in degrees, in world directions. */
function turned(a, b) {
  const w = b.w * a.w + b.x * a.x + b.y * a.y + b.z * a.z;
  const x = -b.w * a.x + b.x * a.w - b.y * a.z + b.z * a.y;
  const y = -b.w * a.y + b.y * a.w - b.z * a.x + b.x * a.z;
  const z = -b.w * a.z + b.z * a.w - b.x * a.y + b.y * a.x;
  const size = Math.hypot(x, y, z);
  const angle = size < 1e-12 ? 0 : (2 * Math.atan2(size, Math.abs(w)) * DEG * Math.sign(w || 1)) / size;
  return { x: x * angle, y: y * angle, z: z * angle };
}

/** The ground's normal, from the shape of the ground alone. */
function normalAt(x, z, h = 0.05) {
  const n = { x: height(x - h, z) - height(x + h, z), y: 2 * h, z: height(x, z - h) - height(x, z + h) };
  const l = len(n);
  return { x: n.x / l, y: n.y / l, z: n.z / l };
}

/** How crooked the skis are to the way you travel. yaw: + is turned left. tilt: + is tips up. Degrees. */
function crooked(s) {
  const n = normalAt(s.p.x, s.p.z);
  const nose = turnBy(s.q, 0, 0, -1);
  const up = turnBy(s.q, 0, 1, 0);
  const along = dot(s.v, n);
  const way = { x: s.v.x - n.x * along, y: s.v.y - n.y * along, z: s.v.z - n.z * along };
  const lift = dot(nose, n);
  const flat = { x: nose.x - n.x * lift, y: nose.y - n.y * lift, z: nose.z - n.z * lift };
  return { yaw: Math.atan2(dot(cross(way, flat), n), dot(way, flat)) * DEG, tilt: Math.atan2(lift, dot(up, n)) * DEG };
}

/** The same angle seen from the nearest clean landing. 180 is clean too: you just ride away switch. */
const fromClean = (yaw, every = 180) => yaw - every * Math.round(yaw / every);

/** A dice that always rolls the same numbers, so a red test stays red. */
function dice(seed) {
  let a = seed >>> 0;
  const flat = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    flat,
    bell: (mean = 0, sigma = 1) =>
      mean + sigma * Math.sqrt(-2 * Math.log(1 - flat())) * Math.cos(2 * Math.PI * flat()),
    between: (lo, hi) => lo + (hi - lo) * flat(),
    chance: (p) => flat() < p,
    pick: (choices) => choices[Math.floor(flat() * choices.length)],
  };
}

// ---------------------------------------------------------------- a player made of plain instructions

/**
 * Skis for some seconds. player(pad, t, s) fills an empty pad 240 times a second. heard(type) lists what the
 * game told, plus 'clear': the end of a trip to the marker.
 */
function ride({ place = 'pour', help = 'session', limit = 'real', seconds = 10, setup, player, watch, until }) {
  const s = new Skier();
  s.help = help;
  s.limit = limit;
  const told = [];
  let t = 0;
  s.on = (type, a, b, c) => told.push({ t, type, a, b, c, why: s.why });
  s.goTo(place);
  if (setup) setup(s);
  told.length = 0;
  const pad = makePad();
  let veil = 0;
  for (let i = 0; i < seconds * HZ; i++) {
    t = i / HZ;
    for (const k in pad) pad[k] = 0;
    if (player) player(pad, t, s, told);
    s.step(pad);
    if (veil > 0 && s.veil === 0) told.push({ t, type: 'clear' }); // the picture is back and you can ski again
    veil = s.veil;
    if (watch) watch(s, t + 1 / HZ, told);
    if (until && until(s, t, told)) break;
  }
  return { s, told, heard: (type) => told.filter((e) => e.type === type) };
}

/** Puts the skier anywhere, at any speed, with the game's own rolling marker. Ends when the picture is clear. */
function startAt(s, { x, z = s.marker.z, speed = 0, way = [-1, 0], switched = false }) {
  const slope = (height(x + way[0] * 0.05, z + way[1] * 0.05) - height(x - way[0] * 0.05, z - way[1] * 0.05)) / 0.1;
  const flat = speed / Math.hypot(1, slope);
  const nose = switched ? -1 : 1;
  Object.assign(s.marker, { x, y: height(x, z), z, fx: way[0] * nose, fz: way[1] * nose, rolling: speed > 0, set: true });
  Object.assign(s.marker, { vx: way[0] * flat, vy: slope * flat, vz: way[1] * flat });
  const pad = makePad();
  let there = false;
  const on = s.on;
  s.on = (type) => (there ||= type === 'arrive');
  for (let i = 0; i < 3 * HZ && !(there && s.veil === 0); i++) {
    pad.back = i < 10 ? 1 : 0;
    s.step(pad);
  }
  s.on = on;
  assert.ok(there, 'the marker never brought the skier back');
}

const runs = new Map();

/**
 * How you get to the lip: push once, crouch for the last two seconds. lip is when the skis cross it if
 * nobody ever lets go. Everything a player does is timed from there. `from` starts you somewhere else.
 */
function runIn(place, from, hands = {}) {
  const { help = 'session', wind = 0, lean, leanFor = 0 } = hands;
  const key = [place, JSON.stringify(from ?? ''), help, wind, lean, leanFor].join();
  if (!runs.has(key)) {
    const crossing = (crouchAt, lipAt) => {
      let at = NaN;
      ride({
        place,
        help,
        seconds: 15,
        setup: from && ((s) => startAt(s, from)),
        player: (pad, t) => {
          if (!from && t > 0.2 && t < 0.3) pad.push = 1;
          if (t > crouchAt) pad.lt = pad.rt = 1;
          if (wind && t > lipAt - Math.abs(wind)) pad[wind > 0 ? 'lb' : 'rb'] = 1;
          if (lean && t > lipAt - leanFor) [pad.lx, pad.ly, pad.rx, pad.ry] = [...lean, ...lean];
        },
        watch: (s, t) => {
          if (Number.isNaN(at) && s.mode === AIR) at = t;
        },
        until: () => !Number.isNaN(at),
      });
      assert.ok(at > 0, `one push never gets you off the lip of ${place}`);
      return at;
    };
    const plain = help === 'session' && !wind && !lean;
    const crouchAt = plain ? Math.max(0.3, crossing(Infinity, Infinity) - 2) : runIn(place, from).crouchAt;
    runs.set(key, { crouchAt, lip: crossing(crouchAt, plain ? Infinity : runIn(place, from).lip) });
  }
  return runs.get(key);
}
const lipTime = (place) => runIn(place).lip;

const starts = new Map();

/** The usual run-in, picked up some seconds before the lip: what a player keeps on a rolling marker. */
function rolling(place, before = 2.4) {
  const key = place + before;
  if (starts.has(key)) return starts.get(key);
  const { lip, crouchAt } = runIn(place);
  const speedAtLip = (from, spot) => {
    let v = 0;
    ride({
      place,
      seconds: lip + 1,
      setup: from && ((s) => startAt(s, from)),
      player: (pad, t) => {
        if (!from && t > 0.2 && t < 0.3) pad.push = 1;
        if (t > (from ? 0.3 : crouchAt)) pad.lt = pad.rt = 1;
      },
      watch: (s, t) => {
        if (spot && spot.x === undefined && t > lip - before) Object.assign(spot, { x: s.base.x, speed: len(s.v) });
        v = len(s.v);
      },
      until: (s) => s.mode === AIR,
    });
    return v;
  };
  // You come back standing up, so a touch faster makes it the same jump.
  const from = {};
  const wanted = speedAtLip(null, from);
  for (let i = 0; i < 3; i++) from.speed = Math.sqrt(from.speed ** 2 + wanted ** 2 - speedAtLip({ ...from }) ** 2);
  starts.set(key, from);
  return from;
}

const names = new Map(); // every trick name the game said in this file, with one flight that earned it
const reasons = new Map(); // and every reason it gave for a crash

/**
 * One hit, told the way a coach would. Times are seconds from the lip.
 * letGo: when the triggers open (+ late). wind: seconds of wind-up before the lip, + is left, - is right.
 * lean: [x, y] of both sticks for the last leanFor seconds. air(pad, airTime, s): what you do up there.
 * close: start from a rolling marker 1.6 seconds before the lip, like anybody who is practising a trick.
 * flat: there is no lip here, hop off the level ground after 0.6 seconds.
 */
function hit(o = {}) {
  const { place = 'pour', help = 'session', limit = 'real', letGo = 0, squeeze = 1, wind = 0, windLetGo = letGo } = o;
  const { lean, leanFor = 0.25, air, knees = 0.4, after = 1, close, flat, setup, gust } = o;
  const from = close ? rolling(place, 1.6) : o.from;
  const { lip, crouchAt } = flat ? { lip: 0.6, crouchAt: 0 } : runIn(place, from, { help, wind, lean, leanFor });
  const still = { spun: 0, flipped: 0, twisted: 0, whole: 0, dips: 0, fastest: 0, L1: 0 };
  const out = { ...still, air: 0, high: -Infinity, speed: 0, fell: false, L0: 0 };
  let off = NaN;
  let down = NaN;
  let last = null;
  let side = null;
  let edge = 1; // the highest or lowest the head has been since it last changed direction
  let sinking = true;
  const run = ride({
    place,
    help,
    limit,
    seconds: lip + 12,
    setup: (s) => {
      if (from) startAt(s, from);
      if (setup) setup(s);
    },
    player: (pad, t, s) => {
      const e = t - lip;
      if (!from && t > 0.2 && t < 0.3) pad.push = 1;
      if (!Number.isNaN(down)) return;
      if (t > crouchAt && e < letGo) pad.lt = pad.rt = squeeze;
      if (wind && e > -Math.abs(wind) && e < windLetGo) pad[wind > 0 ? 'lb' : 'rb'] = 1;
      if (lean && e > -leanFor && e < letGo) {
        pad.lx = pad.rx = lean[0];
        pad.ly = pad.ry = lean[1];
      }
      if (s.mode !== AIR || Number.isNaN(off)) return;
      if (air && e >= letGo + 0.03) air(pad, t - off, s); // a hand has to open before it can close again
      if (knees && e > letGo + 0.1 && t - off > 0.25 && s.landIn < 0.2) pad.lt = pad.rt = knees;
    },
    watch: (s, t) => {
      if (s.mode === AIR && Number.isNaN(down)) {
        const past = place === 'shift' || s.p.x < POUR.lipX + 3 || out.high > -Infinity;
        if (Number.isNaN(off)) {
          off = t;
          out.speed = len(s.v) * KMH;
          side = turnBy(s.q, 1, 0, 0);
          out.L0 = len(s.flight.L);
          out.ahead = crooked(s).yaw; // skis that already came round on the ramp
        }
        if (past) out.high = Math.max(out.high, s.p.y - (place === 'pour' ? POUR.lipY : SHIFT.brinkY));
        if (last) {
          const d = turned(last, s.q);
          const twist = dot(d, turnBy(s.q, 0, 1, 0));
          out.whole += len(d); // every degree the body turned, about whatever axis
          out.spun += d.y;
          out.flipped += dot(d, side); // + is heels over head backward, a back flip
          out.twisted += twist;
          if (t - off > 0.25 && s.landIn > 0.3) out.fastest = Math.max(out.fastest, len(d) * HZ);
          // What the landing help does: the turn in the last half second beyond what the spin did anyway.
          if (s.landIn < 0.55 && t - off > 0.3 && !out.late) out.late = { t, turn: out.twisted, rate: twist * HZ };
          if (out.late) out.helped = out.twisted - out.late.turn - out.late.rate * (t - out.late.t);
        }
        if (t - off > 0.1) out.L1 = Math.max(out.L1, len(s.flight.L));
        // p.76: "a double cork dips twice". A dip is the body tipping past 45 degrees and coming up again.
        const up = turnBy(s.q, 0, 1, 0).y;
        if (sinking ? up > edge + 0.12 : up < edge - 0.12) {
          if (sinking && edge < 0.7) out.dips++;
          sinking = !sinking;
          edge = up;
        } else edge = sinking ? Math.min(edge, up) : Math.max(edge, up);
        last = { ...s.q };
        out.crooked = crooked(s);
        out.impact = Math.max(0, -dot(s.v, normalAt(s.p.x, s.p.z)));
        out.air = t - off;
        if (gust) gust(s, t - off);
      } else if (!Number.isNaN(off) && Number.isNaN(down)) {
        // A pop on the ramp can touch the ramp again before the lip. The flight that counts is the long one.
        if (s.mode === GROUND && t - off < 0.4 && t < lip + 0.05) {
          off = NaN;
          last = null;
          edge = 1;
          sinking = true;
          Object.assign(out, still);
        } else {
          down = t;
          out.fell = s.mode === DOWN;
        }
      }
      if (s.mode === DOWN) out.fell = true;
      out.after = t - down;
    },
    until: () => out.after > after,
  });
  const land = run.heard('land').find((e) => Math.abs(e.t - down) < 0.01); // not a little hop on the ramp
  const fall = run.heard('fall')[0];
  Object.assign(out, { s: run.s, told: run.told, heard: run.heard, flew: !Number.isNaN(off), lip });
  Object.assign(out, { name: land?.c ?? '', grade: land?.b ?? '', drop: land?.a ?? NaN });
  out.why = fall ? fall.why || run.s.why : '';
  if (out.name) names.set(out.name, out);
  if (out.fell) reasons.set(out.why, out);
  return out;
}

/** Tuck from a to b seconds after take-off, then stand up tall. */
const tuck = (a, b, size = 0.8) => (pad, t) => {
  if (t > a && t < b) pad.lt = pad.rt = size;
};

/** The first of these flights that is ridden away from, or null. */
function firstLanded(plans, wanted = () => true) {
  for (const plan of plans) {
    const r = hit(plan);
    if (!r.fell && r.name && wanted(r)) return r;
  }
  return null;
}

const near = (value, wanted, slack, what) => assert.ok(
  Math.abs(value - wanted) <= slack,
  `${what}: the bible says ${wanted}, the game gives ${round(value, 3)} (allowed ± ${slack})`,
);
const under = (value, most, what) => assert.ok(value <= most, `${what}: ${round(value, 3)} is more than ${most}`);
const over = (value, least, what) => assert.ok(value >= least, `${what}: ${round(value, 3)} is less than ${least}`);

// ================================================================ the two spots

describe('The two spots', () => {
  test('p.47 Pour is a 22 m gap off a 31 degree lip', (t) => {
    const gap = POUR.lipX - POUR.knuckleX;
    let steepest = 0;
    for (let x = POUR.lipX + 6; x > POUR.lipX + 0.1; x -= 0.05) {
      steepest = Math.max(steepest, Math.atan((height(x - 0.05, 0) - height(x, 0)) / 0.05) * DEG);
    }
    t.diagnostic(`gap ${round(gap)} m, lip ${round(steepest, 1)} degrees`);
    near(gap, 22, 0.5, 'gap');
    near(steepest, 31, 1, 'lip angle');
  });

  test('p.42 and p.49 Short Shift is a 25 m dune and nowhere steeper than dry sand can stand (34 degrees)', (t) => {
    let top = -Infinity;
    let steepest = 0;
    for (let x = SHIFT.toeX - 5; x < SHIFT.x + 25; x += 0.25) {
      for (let z = SHIFT.z - 10; z <= SHIFT.z + 10; z += 2) {
        top = Math.max(top, height(x, z));
        steepest = Math.max(steepest, Math.acos(normalAt(x, z).y) * DEG);
      }
    }
    const tall = top - height(SHIFT.toeX - 20, SHIFT.z);
    t.diagnostic(`${round(tall, 1)} m tall, steepest ${round(steepest, 1)} degrees`);
    near(tall, 25, 1.5, 'height of the dune');
    under(steepest, 35, 'steepest dry sand');
  });

  test('p.42 and p.47 one push from the gate is enough: about 52 km/h at the lip of Pour', (t) => {
    for (const crouchAt of [3, 5, 6.5, 99]) {
      const seen = { speed: 0 };
      const r = ride({
        seconds: 14,
        player: (pad, now) => {
          if (now > 0.2 && now < 0.3) pad.push = 1;
          if (now > crouchAt) pad.lt = pad.rt = 1;
        },
        watch: (s) => {
          if (!seen.speed && s.mode === AIR) seen.speed = len(s.v) * KMH;
        },
        until: () => seen.speed > 0,
      });
      t.diagnostic(`crouching from ${crouchAt} s: ${round(seen.speed, 1)} km/h`);
      assert.equal(r.heard('push').length, 1);
      near(seen.speed, 52, crouchAt > 9 ? 4 : 2, `speed at the lip, crouching from ${crouchAt} s`);
    }
  });

  test('p.36 hammering Push at the gate does not throw you past the landing', (t) => {
    for (const place of PLACES) {
      for (const limit of LIMITS) {
        const speeds = [];
        for (const pushes of [1, 4, 10]) {
          const lipX = place === 'pour' ? POUR.lipX : SHIFT.brinkX;
          let speed = 0;
          const r = ride({
            place,
            limit,
            help: 'cruise',
            seconds: 14,
            player: (pad, now, s) => {
              if (now > 0.2 && now < 0.2 + pushes * 0.4 && (now - 0.2) % 0.4 < 0.1) pad.push = 1;
              const ahead = (s.base.x - lipX) / Math.max(0.5, -s.v.x); // seconds to the lip, by eye
              if (ahead > 0 && ahead < 1.5) pad.lt = pad.rt = 1;
            },
            watch: (s) => {
              if (!speed && s.mode === AIR) speed = len(s.v) * KMH;
            },
          });
          speeds.push(round(speed, 0));
          assert.equal(r.heard('fall').length, 0, `${place}, ${limit}, ${pushes} pushes: ${r.s.why}`);
        }
        t.diagnostic(`${place}, ${limit}: ${speeds.join(', ')} km/h just after the lip with 1, 4 and 10 pushes`);
      }
    }
  });

  test('p.45 and p.73 beginners start on Cruise: one push, hands off, and you ride away from a small air', () => {
    for (const place of PLACES) {
      for (const limit of LIMITS) {
        let air = 0;
        const r = ride({
          place,
          limit,
          help: 'cruise',
          seconds: 16,
          player: (pad, now) => {
            if (now > 0.2 && now < 0.3) pad.push = 1;
          },
          watch: (s) => {
            if (s.mode === AIR) air += 1 / HZ;
          },
        });
        assert.equal(r.heard('fall').length, 0, `${place}, ${limit}: hands off and you crash: ${r.s.why}`);
        over(air, place === 'pour' ? 1.4 : 0.35, `${place}, ${limit}: air with hands off`);
      }
    }
  });

  test('p.44 never letting go of the crouch costs you the pop, not a crash', () => {
    for (const place of PLACES) {
      const held = hit({ place, letGo: 9, knees: 0 });
      const popped = hit({ place });
      assert.ok(!held.fell, `${place}: crashed: ${held.why}`);
      over(popped.air - held.air, 0.1, `${place}: seconds of air a pop is worth`);
    }
  });
});

// ================================================================ the pop

describe('The pop', () => {
  test('p.47 air on Pour: 2.22 seconds on Real', (t) => {
    const r = hit();
    t.diagnostic(`${round(r.air, 3)} s at ${round(r.speed, 1)} km/h`);
    near(r.air, 2.22, 0.1, 'air on Real');
  });

  test('p.47 the biggest spin that fits on Pour stays 1800 / 2340 / 3240 (seconds x top spin + 180)', (t) => {
    const table = { real: [2.22, 1800], pushed: [2.6, 2340], unreal: [3.23, 3240] };
    const wrong = [];
    for (const limit of LIMITS) {
      const { air } = hit({ limit });
      const fits = Math.floor((air * LIMIT[limit].spin + 180) / 180) * 180;
      const [seconds, biggest] = table[limit];
      t.diagnostic(`${limit}: ${round(air, 3)} s (bible ${seconds}), room for a ${fits} (bible ${biggest})`);
      if (fits !== biggest) wrong.push(`${limit}: ${round(air, 3)} s fits a ${fits}, not a ${biggest}`);
    }
    assert.deepEqual(wrong, []);
  });

  test('p.46 the legs push you off at 1.5 / 3 / 5.5 metres a second', (t) => {
    for (const limit of LIMITS) {
      const speeds = [0, 9].map((letGo) => {
        let v = null;
        hit({ limit, letGo, knees: 0, gust: (s, now) => (v ??= now > 0.3 ? { ...s.v } : null) });
        return v;
      });
      const kick = Math.hypot(speeds[0].x - speeds[1].x, speeds[0].y - speeds[1].y, speeds[0].z - speeds[1].z);
      t.diagnostic(`${limit}: ${round(kick)} m/s`);
      near(kick, LIMIT[limit].pop, 0.1 * LIMIT[limit].pop, `${limit} pop`);
    }
  });

  // One sweep, shared by the next four tests: let go of the crouch from 0.35 s early to 0.35 s late.
  const errors = list(-84, 84, 1).map((n) => n / HZ);
  const sweeps = new Map();
  const sweep = (limit) => {
    if (!sweeps.has(limit)) {
      const none = hit({ close: true, limit, letGo: 9, knees: 0, after: 0 });
      const best = hit({ close: true, limit, after: 0 });
      const every = limit === 'real' ? 1 : 3;
      const tried = errors.filter((_, i) => i % every === 0);
      const runs = tried.map((e) => ({ e, r: hit({ close: true, limit, letGo: e, after: 0 }) }));
      sweeps.set(limit, { none, best, gain: best.high - none.high, runs, every });
    }
    return sweeps.get(limit);
  };

  test('p.44 within 50 milliseconds is perfect', (t) => {
    for (const limit of LIMITS) {
      const { gain, best, runs } = sweep(limit);
      const inside = runs.filter(({ e }) => Math.abs(e) < 0.0495);
      const worst = inside.reduce((a, b) => (a.r.high < b.r.high ? a : b));
      const ms = Math.round(worst.e * 1000);
      const lost = best.high - worst.r.high;
      t.diagnostic(`${limit}: a pop is worth ${round(gain)} m, the worst perfect one (${ms} ms) loses ${round(lost)} m`);
      under(lost / gain, 0.08, `${limit}: share of the pop lost inside 50 ms (at ${ms} ms)`);
      const said = inside.map(({ r }) => r.heard('pop').at(-1));
      assert.ok(said.every((p) => p && Math.abs(p.b) < 0.05), `${limit}: a pop inside 50 ms was not told as perfect`);
    }
  });

  for (const [word, sign] of [['late', 1], ['early', -1]]) {
    test(`p.44 letting go ${word} costs height: the later the worse, without a cliff`, (t) => {
      for (const limit of LIMITS) {
        const { gain, best, runs, every } = sweep(limit);
        const side = runs.filter(({ e }) => e * sign > -1e-9).sort((a, b) => Math.abs(a.e) - Math.abs(b.e));
        const at = (ms) => side.find(({ e }) => Math.abs(e) * 1000 >= ms).r.high;
        const share = (ms) => (best.high - at(ms)) / gain;
        const costs = [75, 100, 150, 250].map((ms) => `${ms} ms costs ${round(100 * share(ms), 0)}%`);
        t.diagnostic(`${limit}: ${costs.join(', ')} of ${round(gain)} m`);
        over(share(100), 0.1, `${limit}: share of the pop lost at 100 ms ${word}`);
        over(share(200), 0.5, `${limit}: share of the pop lost at 200 ms ${word}`);
        for (let i = 1; i < side.length; i++) {
          const step = (side[i - 1].r.high - side[i].r.high) / gain;
          const ms = Math.round(Math.abs(side[i].e) * 1000);
          // Past 200 ms early it is another thing, a hop on the ramp and then a jump without a pop.
          over(step, ms > 200 ? -0.15 : -0.02, `${limit}: ${ms} ms ${word} flies higher than a better pop, share`);
          under(step, 0.1 * every, `${limit}: a cliff at ${ms} ms ${word}, share lost in ${round(4.17 * every, 1)} ms`);
        }
        assert.ok(side.every(({ r }) => !r.fell), `${limit}: a badly timed straight air crashed`);
      }
    });
  }

  test('p.44 early costs direction: you leave flatter than off the very end of the lip', (t) => {
    const angle = (letGo) => {
      let a = null;
      hit({ letGo, gust: (s) => (a ??= s.p.x < POUR.lipX - 0.5 ? Math.atan2(s.v.y, -s.v.x) * DEG : null) });
      return a;
    };
    const perfect = angle(0);
    const early = angle(-0.12);
    t.diagnostic(`on time ${round(perfect, 1)} degrees, 120 ms early ${round(early, 1)} degrees`);
    over(perfect - early, 1, 'degrees of climb lost by a pop 120 ms early');
  });

  test('p.68 the game knows to the hundredth how late or early you were', () => {
    for (const letGo of [-0.12, -0.07, 0, 0.04, 0.09, 0.15]) {
      const r = hit({ letGo });
      const pop = r.heard('pop').at(-1);
      assert.ok(pop, `no pop was told for ${letGo * 1000} ms`);
      near(pop.b * 1000, letGo * 1000, 15, 'milliseconds the game says you were off');
    }
  });
});

// ================================================================ in the air

describe('In the air', () => {
  test('p.46 gravity is 9.81 on every setting, nothing floats', () => {
    for (const place of PLACES) {
      for (const limit of LIMITS) {
        for (const air of [null, tuck(0.05, 9, 1)]) {
          const pulls = [];
          let last = null;
          hit({ place, limit, air, knees: 0, gust: (s, now) => {
            // Only where you hardly move up or down, so air drag has nothing to say about it.
            if (last && now > 0.3 && Math.abs(s.v.y) < 2.5) pulls.push((last - s.v.y) * HZ);
            last = s.v.y;
          } });
          over(pulls.length, 5, `${place}, ${limit}: steps near the top`);
          for (const pull of pulls) near(pull, G, 0.12, `${place}, ${limit}: gravity near the top`);
        }
      }
    }
  });

  test('p.46 a full tuck turns a flip more than twice as fast as a stretched body', (t) => {
    const small = hit({ lean: [0, -1], air: tuck(0.05, 9, 1), knees: 0, help: 'feet' });
    const long = hit({ lean: [0, -1], knees: 0, help: 'feet' });
    const usual = long.flipped / long.air;
    const times = small.fastest / usual;
    t.diagnostic(`tucked ${round(small.fastest, 0)} degrees a second, stretched ${round(usual, 0)}, ${round(times)} times`);
    over(times, 2, 'times faster in a full tuck');
  });

  test('p.46 top spin speed: 760 / 850 / 950 degrees a second, and you can get there', (t) => {
    for (const limit of LIMITS) {
      const r = hit({ limit, wind: 0.8, air: tuck(0.02, 9, 1), knees: 0, help: 'feet' });
      t.diagnostic(`${limit}: ${round(r.fastest, 0)} degrees a second`);
      under(r.fastest, LIMIT[limit].spin * 1.02, `${limit}: fastest spin`);
      over(r.fastest, LIMIT[limit].spin * 0.92, `${limit}: fastest spin`);
    }
  });

  test('p.47 the biggest spins of the table can really be landed on Pour', (t) => {
    const missing = [];
    for (const [limit, wanted] of [['real', 1800], ['pushed', 2340], ['unreal', 3240]]) {
      let best = 0;
      for (const open of list(0, 0.6, 0.05)) {
        // 0.9 is as small as you get. Open up in time to let go of the skis.
        const air = (pad, now, s) => (pad.lt = pad.rt = s.landIn > open ? 0.9 : 0);
        const r = hit({ close: true, limit, wind: 0.8, air });
        if (!r.fell) best = Math.max(best, +(r.name.match(/\d+/) ?? [0])[0]);
      }
      t.diagnostic(`${limit}: biggest upright spin landed ${best} (bible ${wanted})`);
      if (best < wanted) missing.push(`${limit}: ${best}, not ${wanted}`);
    }
    assert.deepEqual(missing, []);
  });

  test('p.46 you leave the lip with all the spin you will ever have', (t) => {
    // Every kind of throw, with everything a hand can do in the air. Nothing may add momentum.
    const wild = dice(7);
    let most = 0;
    for (let i = 0; i < 60; i++) {
      const wind = wild.pick([0, 0.35, 0.8, -0.8]);
      const lean = wild.pick([null, [0, -1], [0, 1], [-0.7, -0.7], [1, 0], [0.4, -0.5]]);
      if (!wind && !lean) continue;
      let hold = makePad();
      const air = (pad, now) => {
        if (Math.round(now * HZ) % 36 === 0) {
          hold = makePad();
          for (const k of ['lx', 'ly', 'rx', 'ry']) hold[k] = wild.between(-1, 1);
          for (const k of ['lt', 'rt']) hold[k] = wild.pick([0, 0.6, 1]);
          for (const k of ['lb', 'rb']) hold[k] = wild.chance(0.3) ? 1 : 0;
        }
        Object.assign(pad, hold);
      };
      const r = hit({ close: true, limit: wild.pick(LIMITS), help: 'feet', wind, lean, air, knees: 0, after: 0 });
      over(r.L0, 1e-6, 'momentum of a real throw');
      most = Math.max(most, r.L1 / r.L0);
      under(r.L1 / r.L0, 1.005, `momentum in the air against momentum at the lip (wind ${wind}, lean ${lean})`);
    }
    t.diagnostic(`most momentum seen in the air: ${round(most, 4)} of what left the lip`);
  });

  test('p.46 small, tall, small, tall: the same shape always turns at the same speed', (t) => {
    const speeds = [];
    let last = null;
    const pumping = (pad, now) => {
      if (now % 0.6 < 0.3) pad.lt = pad.rt = 0.8;
    };
    hit({
      limit: 'unreal', help: 'feet', lean: [0, -1], knees: 0, air: pumping, after: 0.1,
      gust: (s, now) => {
        if (last && now % 0.6 > 0.27 && now % 0.6 < 0.3) speeds.push([Math.floor(now / 0.6), len(turned(last, s.q)) * HZ]);
        last = { ...s.q };
      },
    });
    const rounds = [0, 1, 2, 3].map((n) => speeds.filter(([k]) => k === n).map(([, v]) => v)).filter((a) => a.length);
    const means = rounds.map((a) => a.reduce((x, y) => x + y, 0) / a.length);
    t.diagnostic(`tucked speeds, one tuck after another: ${means.map((v) => round(v, 0)).join(', ')} degrees a second`);
    over(means.length, 3, 'tucks in one flight');
    for (const v of means) under(v, means[0] * 1.03, 'a later tuck against the first');
  });

  test('p.53 get small to finish a spin, open up to slow down', () => {
    const open = hit({ wind: 0.7, knees: 0, help: 'feet' });
    const small = hit({ wind: 0.7, knees: 0, help: 'feet', air: tuck(0.05, 1.2) });
    over(Math.abs(small.spun) / Math.abs(open.spun), 1.25, 'turn with a tuck against without');
  });

  test('p.46 and p.53 dropping a shoulder turns a flip into a twist, and adds nothing', (t) => {
    const flip = { lean: [0, -1], help: 'feet', knees: 0, limit: 'pushed' };
    const plain = hit(flip);
    const twist = (key) => hit({ ...flip, air: (pad, now) => (now > 0.4 && now < 1.6 ? (pad[key] = 1) : 0) });
    const left = twist('lb');
    const right = twist('rb');
    const [none, l, r] = [plain, left, right].map((one) => round(one.twisted, 0));
    t.diagnostic(`turn about the body's own length: ${none} without, ${l} left, ${r} right`);
    under(Math.abs(plain.twisted), 25, 'twist of a plain flip');
    over(Math.abs(left.twisted), 180, 'twist from a dropped left shoulder');
    over(left.twisted, 180, 'a left shoulder twists to the left');
    under(right.twisted, -180, 'a right shoulder twists to the right');
    for (const one of [left, right]) near(one.L1 / one.L0, 1, 0.01, 'momentum with the shoulder down, against the lip');
  });

  test('p.46 a shoulder has nothing to turn in a straight air', () => {
    const r = hit({ air: (pad, now) => (now > 0.3 && now < 1.6 ? (pad.lb = 1) : 0) });
    under(Math.abs(r.spun), 20, 'degrees of spin out of nothing');
    assert.ok(!r.fell, r.why);
  });

  test('p.46 and p.69 heavier skis spin slower', (t) => {
    const spin = (ski) => Math.abs(hit({ wind: 0.7, help: 'feet', knees: 0, setup: (s) => (s.ski = ski) }).spun);
    const light = spin(SKIS.no4);
    const heavy = spin(SKIS.countertop);
    t.diagnostic(`No. 4: ${round(light, 0)} degrees, Countertop: ${round(heavy, 0)} degrees`);
    under(heavy / light, 0.99, 'the heavier ski against the lighter one');
  });
});

// ================================================================ the wind-up

describe('The wind-up', () => {
  test('p.44 a full wind takes 0.7 seconds', (t) => {
    const shot = makeShot();
    const at = {};
    ride({
      seconds: 5,
      setup: (s) => startAt(s, { x: -60, speed: 11 }),
      player: (pad, now) => (pad.lb = now > 0.5 ? 1 : 0),
      watch: (s, now) => {
        takeShot(shot, s);
        for (const ms of [350, 600, 700]) if (at[ms] === undefined && now - 0.5 >= ms / 1000 - 1e-9) at[ms] = shot.wind;
      },
    });
    t.diagnostic(`wound up: ${JSON.stringify(at, (k, v) => (typeof v === 'number' ? round(v) : v))}`);
    over(at[700], 0.97, 'wound up after 0.7 s');
    under(at[600], 0.96, 'wound up after 0.6 s');
    const spin = (wind) => Math.abs(hit({ wind, help: 'feet', knees: 0 }).spun);
    const [half, full, longer] = [spin(0.35), spin(0.7), spin(1.05)];
    t.diagnostic(`held 0.35 / 0.7 / 1.05 s: ${round(half, 0)} / ${round(full, 0)} / ${round(longer, 0)} degrees`);
    under(half / full, 0.75, 'half a wind-up against a full one');
    near(longer / full, 1, 0.05, 'holding a full wind-up longer');
  });

  test('p.44 past 1.2 seconds your edges start to slip, and p.46 the ski goes loose a moment before', (t) => {
    const shot = makeShot();
    const seen = [];
    ride({
      seconds: 4,
      setup: (s) => startAt(s, { x: -60, speed: 11 }),
      player: (pad, now) => (pad.lb = now > 0.5 ? 1 : 0),
      watch: (s, now) => {
        takeShot(shot, s);
        const slip = Math.max(Math.abs(shot.slipL), Math.abs(shot.slipR));
        seen.push({ t: now - 0.5, slip, loose: Math.max(shot.looseL, shot.looseR) });
      },
    });
    const most = (key, a, b) => Math.max(...seen.filter((e) => e.t > a && e.t < b).map((e) => e[key]));
    const first = (key, v) => seen.find((e) => e.t > 0 && e[key] > v)?.t ?? Infinity;
    t.diagnostic(`slide before 1.2 s: ${round(most('slip', 0, 1.2))} m/s, by 2.2 s: ${round(most('slip', 1.2, 2.2))} m/s`);
    t.diagnostic(`loose at ${round(first('loose', 0.25))} s, sliding at ${round(first('slip', 0.5))} s`);
    under(most('slip', 0, 1.18), 0.25, 'slide with less than 1.2 s of wind-up, m/s');
    over(most('slip', 1.2, 2.2), 0.4, 'slide after 1.2 s of wind-up, m/s');
    over(first('slip', 0.5) - first('loose', 0.25), 0.05, 'seconds of warning before the ski slides');
  });

  test('p.53 and p.68 let go of the wind-up before the lip and it is a safe straight air', () => {
    for (const early of [0.15, 0.25, 0.4]) {
      for (const lean of [null, [0, -0.5], [-0.5, -0.5]]) {
        const r = hit({ wind: 0.9, windLetGo: -early, lean, leanFor: early + 0.2, letGo: -early });
        const label = `let go ${early * 1000} ms early${lean ? ' while leaning' : ''}`;
        assert.ok(!r.fell, `${label}: crashed: ${r.why}`);
        assert.match(r.name, /^straight air/i, label);
        under(Math.abs(r.spun), 30, `${label}: degrees of spin left`);
      }
    }
  });

  test('p.68 courage is a button you keep holding: the wind-up has to last through the lip', () => {
    const held = hit({ wind: 0.8 });
    const dropped = hit({ wind: 0.8, windLetGo: -0.25 });
    over(Math.abs(held.spun), 500, 'spin with the wind-up held to the lip');
    under(Math.abs(dropped.spun), 30, 'spin with the bumper let go 250 ms early and the crouch held');
    assert.ok(!dropped.fell, dropped.why);
  });

  test('p.44 left bumper spins left, right bumper spins right, and they are mirror images', () => {
    const left = hit({ wind: 0.8 });
    const right = hit({ wind: -0.8 });
    over(left.spun, 360, 'left spin');
    under(right.spun, -360, 'right spin');
    near(left.spun + right.spun, 0, 5, 'difference between left and right');
    assert.match(left.name + left.why, /left|short|far/i);
  });

  test('p.44 Auto Crouch bends your knees whenever you wind up', () => {
    const crouched = { most: 0 };
    ride({
      seconds: 3,
      setup: (s) => {
        s.autoCrouch = true;
        startAt(s, { x: -60, speed: 11 });
      },
      player: (pad, now) => (pad.lb = now > 0.5 && now < 1.3 ? 1 : 0),
      watch: (s) => (crouched.most = Math.max(crouched.most, s.crouch)),
    });
    over(crouched.most, 0.6, 'crouch while winding up with Auto Crouch on');
    const lip = lipTime('pour');
    let spun = 0;
    let last = null;
    const r = ride({
      seconds: 14,
      setup: (s) => (s.autoCrouch = true),
      player: (pad, now) => {
        if (now > 0.2 && now < 0.3) pad.push = 1;
        if (now > lip - 0.9 && now < lip) pad.lb = 1;
      },
      watch: (s) => {
        if (s.mode === AIR && last) spun += turned(last, s.q).y;
        last = { ...s.q };
      },
    });
    assert.ok(r.heard('pop').length > 0, 'letting go of the bumper alone has to pop you on Auto Crouch');
    over(spun, 360, 'spin on Auto Crouch with one finger');
  });
});

// ================================================================ names

describe('Trick names', () => {
  const lands = (plan) => list(0, 1.8, 0.08).map((open) => ({ close: true, after: 0.1, ...plan, air: tuck(0.05, open) }));

  // p.53, the picture "Wind-up and lean pick the trick". Wind-up 0, half or full; lean read off the chart.
  const chart = [
    ['Front flip', 0, [0, 1], /front flip/i],
    ['Straight air', 0, null, /^straight air$/i],
    ['Back flip', 0, [0, -1], /back flip/i],
    ['Misty', 0.35, [0, 0.9], /misty/i],
    ['Flatspin', 0.35, [0, -0.5], /flatspin/i],
    ['Rodeo', 0.35, [0, -0.9], /rodeo/i],
    ['Bio', 0.7, [0, 0.45], /bio/i],
    ['Upright spin', 0.7, null, /^(left|right) \d+$/i],
    ['Cork', 0.7, [0, -0.45], /cork/i],
    ['Lincoln loop', 0, [1, 0], /lincoln loop/i],
    ['Lincoln loop, other side', 0, [-1, 0], /lincoln loop/i],
  ];
  for (const [trick, wind, lean, wanted] of chart) {
    test(`p.53 wind-up and lean pick the trick: ${trick}`, (t) => {
      const seen = new Set();
      for (const limit of ['real', 'pushed']) {
        for (const plan of lands({ wind, lean, limit, help: 'session' })) {
          const r = hit(plan);
          if (!r.fell) seen.add(r.name);
        }
      }
      t.diagnostic(`landed: ${[...seen].join(', ') || 'nothing'}`);
      over(seen.size, 1, `${trick}: ways to land it on Pour, Real or Pushed`);
      for (const name of seen) assert.match(name, wanted);
    });
  }

  /** Tries plans until one lands the wanted trick. Tells what else landed on the way. */
  const reach = (t, plans, wanted) => {
    const seen = new Map();
    const r = firstLanded(plans, (one) => {
      seen.set(one.name, (seen.get(one.name) ?? 0) + 1);
      return wanted.test(one.name);
    });
    const others = [...seen].map(([name, n]) => `${name} x${n}`).join(', ') || 'nothing';
    t.diagnostic(r ? `"${r.name}", ${r.grade}` : `not in ${plans.length} tries. Landed instead: ${others}`);
    return r;
  };
  /** Crossed skis and the right hand on the left one, small until `open` seconds before the landing. */
  const mute = (open, other = 0) => (pad, now, s) => {
    if (now < 0.1 || s.landIn < open) return;
    [pad.lx, pad.rx, pad.rt, pad.lt] = [0.8, -0.8, 1, other];
  };
  /** Every wind-up with every lean, and every moment to open up again. */
  const grid = (winds, leans, opens, air) => winds.flatMap((wind) => leans.flatMap((lean) => (
    opens.map((open) => ({ close: true, after: 0.1, wind, lean, air: air(open) })))));

  test('p.44 one trick from start to finish: a left double cork 1080 mute, by the book', (t) => {
    // A full wind-up, both sticks back and to the left for the last metre or two, let go of everything at the
    // lip, cross the sticks, right trigger, open up near the end, soft knees.
    const leans = [[-0.7, -0.7], [-0.5, -0.5], [-0.35, -0.6], [-0.9, -0.4], [-0.25, -0.9]];
    const ways = grid([0.75], leans, list(0.15, 1.15, 0.05), (open) => mute(open));
    const plans = [0.07, 0.2].flatMap((leanFor) => ways.map((way) => ({ ...way, leanFor })));
    const r = reach(t, plans, /^left double cork 1080 mute$/i);
    assert.ok(r, 'nobody who follows the recipe on p.44 lands a left double cork 1080 mute on Real');
  });

  // p.67, the steps of the ladder that name Pour, and p.55, insane trick number 1. Back and left are minus.
  const safety = (pad, now) => (now > 0.3 && now < 1.2 ? (pad.lt = 1) : 0);
  const open = (from) => tuck(0.05, from);
  const ladder = [
    ['p.67 step 3: 360 safety', /^left 360 safety$/i,
      () => list(0.14, 0.5, 0.01).map((wind) => ({ close: true, wind, air: safety }))],
    ['p.67 step 8: misty 900 or bio 900', /^left (misty|bio) 900$/i,
      () => grid([0.45, 0.6, 0.7], [[0, 0.45], [0, 0.95]], list(0.05, 1.5, 0.05), open)],
    ['p.67 step 10: double cork 1080', /^left double cork 1080$/i,
      () => grid([0.7, 0.55], [[-0.7, -0.7], [-0.9, -0.4], [0, -0.7], [0, -0.45]], list(0.3, 1.8, 0.05), open)],
    ['p.55 number 1 and p.67 step 11: triple cork 1440 mute', /^left triple cork 1440 mute$/i,
      () => grid([0.7, 0.5, 0.3], [[-0.7, -0.7], [0, -1], [0, -0.65]], list(0, 0.6, 0.04), (end) => mute(end, 0.85))],
  ];
  for (const [name, wanted, plans] of ladder) {
    test(`${name} can be done on Pour on Real`, (t) => {
      assert.ok(reach(t, plans(), wanted), `${name}: no way found`);
    });
  }

  test('p.58 a name counts what the body really did: degrees and dips', () => {
    const flips = { double: 2, triple: 3, quad: 4, quint: 5, sextuple: 6, septuple: 7 };
    let checked = 0;
    const throws = [
      [0.2, null], [0.45, null], [0.7, null], [0, [0, -1]], [0, [0, 1]], [0.7, [0, -0.45]], [0.35, [0, -0.9]],
    ];
    for (const [wind, lean] of throws) {
      for (const plan of lands({ wind, lean, help: 'feet', limit: 'pushed' })) {
        const r = hit(plan);
        if (r.fell) continue;
        checked++;
        const degrees = +(r.name.match(/\d+/) ?? [0])[0];
        const said = Object.entries(flips).find(([word]) => r.name.toLowerCase().includes(word));
        const dips = said ? said[1] : /cork|flip|misty|rodeo|bio|flatspin|loop/i.test(r.name) ? 1 : 0;
        if (!lean) near(degrees, r.whole + Math.abs(r.ahead), 90, `${r.name}: degrees turned`);
        if (!wind && lean) near(dips, Math.abs(r.flipped) / 360, 0.5, `${r.name}: flips turned`);
        near(dips, r.dips, 0.1, `${r.name}: dips counted`);
      }
    }
    over(checked, 12, 'landings to compare');
  });

  test('p.58 riding in backward is called switch, and comes first', (t) => {
    const from = { x: -290, speed: 8.5, switched: true };
    const seen = new Set();
    for (const wind of [0, 0.3, 0.5, 0.7]) {
      for (const lean of [null, [0, -1], [0, 1]]) {
        for (const plan of list(0, 1.6, 0.2).map((open) => ({ from, wind, lean, help: 'cruise', air: tuck(0.05, open) }))) {
          const r = hit(plan);
          if (!r.fell && r.name) seen.add(r.name);
        }
      }
    }
    t.diagnostic(`landed: ${[...seen].join(', ')}`);
    over(seen.size, 3, 'switch tricks landed');
    for (const name of seen) assert.match(name, /^switch /i);
  });

  test('p.58 landing backward leaves you riding switch', () => {
    const r = firstLanded(list(0.05, 0.4, 0.01).map((wind) => ({ close: true, wind })), (one) => /\b180\b/.test(one.name));
    assert.ok(r, 'no 180 could be landed');
    assert.equal(r.s.switched, true);
  });
});

// ================================================================ grabs

describe('Grabs', () => {
  // p.53 and p.54, written for the right hand: [left foot x, y, right foot x, y, triggers].
  // x is to the right, y is forward. "Skis crossed": left foot to the right, right foot to the left.
  const table = {
    safety: [0, 0, 0, 0, 'one'],
    mute: [0.8, 0, -0.8, 0, 'one'],
    japan: [0, -0.9, 0, 0, 'one'],
    critical: [0, 0.9, 0, 0, 'one'],
    tail: [0, -0.6, 0, -0.6, 'one'],
    blunt: [0, -1, 0, -1, 'one'],
    nose: [0, 0, 0, 0.9, 'one'],
    'truck driver': [0, 0.9, 0, 0.9, 'both'],
    'bow and arrow': [0, 0.9, 0, -0.7, 'both'],
    stalefish: [0.7, -0.7, 0.7, -0.7, 'one'],
  };
  const reach = (feet, triggers, hand, help, from = 0.35, to = 1.4) => (pad, now) => {
    if (now < from - 0.2 || now > to) return;
    const [lx, ly, rx, ry] = hand === 'right' ? feet : [-feet[2], feet[3], -feet[0], feet[1]];
    Object.assign(pad, { lx, ly, rx, ry });
    if (now < from) return;
    if (triggers === 'both') pad.lt = pad.rt = 1;
    else pad[hand === 'right' ? 'rt' : 'lt'] = 1;
  };
  const grabbed = (r) => r.name.toLowerCase().replace(/^straight air ?/, '');

  for (const [name, [lx, ly, rx, ry, triggers]] of Object.entries(table)) {
    test(`p.54 grab: ${name}, with either hand, and with a thumb that is a bit off`, (t) => {
      const thumb = dice(name.length * 31);
      const wrong = [];
      let right = 0;
      let tries = 0;
      for (const hand of ['right', 'left']) {
        for (const help of ['session', 'feet']) {
          const r = hit({ close: true, help, air: reach([lx, ly, rx, ry], triggers, hand, help), after: 0.1 });
          if (r.fell || grabbed(r) !== name) wrong.push(`${hand} hand, ${help}: "${r.name || r.why}"`);
        }
        for (let i = 0; i < 12; i++) {
          const feet = [lx, ly, rx, ry].map((v) => clamp(v + thumb.bell(0, 0.1), -1, 1));
          const r = hit({ close: true, help: 'feet', air: reach(feet, triggers, hand), after: 0.1 });
          tries++;
          if (grabbed(r) === name) right++;
        }
      }
      t.diagnostic(`${right} of ${tries} sloppy tries are still a ${name}`);
      assert.deepEqual(wrong, []);
      over(right / tries, 0.8, `share of sloppy tries that are still a ${name}`);
    });
  }

  test('p.44 only a full squeeze takes hold of a ski, half a squeeze is just a tuck', () => {
    const r = hit({ air: (pad, now) => (now > 0.3 && now < 1.4 ? (pad.rt = 0.6) : 0) });
    assert.match(r.name, /^straight air$/i);
    assert.equal(r.heard('grab').length, 0);
  });

  test('p.45 Cruise picks a grab for you, with either hand and with both', (t) => {
    const seen = [];
    for (const keys of [['rt'], ['lt'], ['lt', 'rt']]) {
      const r = hit({ help: 'cruise', air: (pad, now) => now > 0.3 && now < 1.4 && keys.forEach((k) => (pad[k] = 1)) });
      assert.ok(!r.fell, r.why);
      seen.push(grabbed(r));
      over(r.heard('grab').length, 1, `grabs with ${keys}`);
      const known = [...Object.keys(table), 'double safety'];
      assert.ok(known.includes(grabbed(r)), `"${r.name}" is not a grab from the table`);
    }
    t.diagnostic(`right, left, both: ${seen.join(', ')}`);
  });

  test('p.53 swap grabs: let go, move your feet, take hold again', (t) => {
    const first = reach(table.safety.slice(0, 4), 'one', 'right', '', 0.3, 0.8);
    const second = reach(table.nose.slice(0, 4), 'one', 'right', '', 1.15, 1.7);
    const r = hit({ air: (pad, now) => (now < 0.9 ? first(pad, now) : second(pad, now)) });
    t.diagnostic(`"${r.name}"`);
    assert.ok(!r.fell, r.why);
    assert.equal(r.heard('grab').length, 2, 'grabs told');
    assert.match(r.name, /safety.*nose/i);
  });

  test('p.44 holding a ski makes you small, so you turn faster', () => {
    const open = hit({ wind: 0.7, help: 'feet', knees: 0 });
    const mute = hit({ wind: 0.7, help: 'feet', knees: 0, air: reach([0.8, 0, -0.8, 0], 'one', 'right', '', 0.2, 1.6) });
    over(Math.abs(mute.spun) / Math.abs(open.spun), 1.1, 'turn while holding a mute against hands free');
  });
});

// ================================================================ landing

describe('Landing', () => {
  // Upright spins of every size with nobody helping: they come down at every angle there is.
  const winds = list(72, 168, 1).map((n) => n / HZ); // one step of the clock is about 4 degrees at the landing
  const spins = new Map();
  const spun = (help, limit) => {
    const key = help + limit;
    const fly = (wind) => ({ wind, r: hit({ close: true, wind, help, limit, after: 0.1 }) });
    if (!spins.has(key)) spins.set(key, winds.map(fly));
    return spins.get(key);
  };
  const offBy = (r) => Math.abs(fromClean(r.crooked.yaw));

  for (const limit of LIMITS) {
    test(`p.46 ${limit}: you can save a landing ${LIMIT[limit].save} degrees off, and not much more`, (t) => {
      const all = spun('feet', limit);
      const saved = Math.max(...all.filter(({ r }) => !r.fell).map(({ r }) => offBy(r)));
      const lost = Math.min(...all.filter(({ r }) => r.fell).map(({ r }) => offBy(r)));
      t.diagnostic(`worst one saved ${round(saved, 1)} degrees, best one lost ${round(lost, 1)} degrees`);
      near(saved, LIMIT[limit].save, 3, 'worst landing you can save, degrees');
      over(lost, LIMIT[limit].save - 3, 'mildest landing that throws you, degrees');
    });
  }

  test('p.46 flips: the same number of degrees holds for landing on your tips or your tails', (t) => {
    for (const limit of LIMITS) {
      const saved = [];
      const lost = [];
      for (const back of [-1, 1]) {
        for (const open of list(0, 1.4, 0.05)) {
          const r = hit({ close: true, limit, help: 'feet', lean: [0, back], air: tuck(0.05, open), after: 0.1 });
          (r.fell ? lost : saved).push(Math.abs(r.crooked.tilt));
        }
      }
      const [worst, mildest] = [Math.max(...saved), Math.min(...lost)];
      t.diagnostic(`${limit}: worst flip saved ${round(worst, 1)} degrees, best one lost ${round(mildest, 1)}`);
      over(mildest, LIMIT[limit].save - 3, `${limit}: mildest flip landing that throws you`);
      under(worst, LIMIT[limit].save + 4, `${limit}: worst flip landing you can save`);
    }
  });

  for (const help of HELPS) {
    const most = LANDING_HELP[help];
    test(`p.45 ${help}: the landing help turns you ${most ? `up to ${most} degrees toward clean` : 'not at all'}`, (t) => {
      let biggest = 0;
      for (const { wind, r } of spun(help, 'real')) {
        const left = r.crooked.yaw - r.helped; // where the spin alone would have put the skis
        const before = Math.abs(fromClean(left));
        biggest = Math.max(biggest, Math.abs(r.helped));
        under(Math.abs(r.helped), most + 2.5, `wound up ${round(wind, 3)} s: degrees of help`);
        // Further off than help and limit together, no help can make it a landing. Closer than that it has to.
        if (before < most + LIMIT.real.save) {
          under(offBy(r), Math.max(0, before - most) + 4, `${round(before, 0)} degrees off by itself, with help still`);
        }
      }
      t.diagnostic(`most help given: ${round(biggest, 1)} degrees`);
      if (most) over(biggest, most * 0.9, 'most help given, degrees');
    });
  }

  test('p.45 help and limits are separate: all nine pairs save the sum of both', (t) => {
    const rows = [];
    const wrong = [];
    for (const limit of LIMITS) {
      for (const help of HELPS) {
        const wanted = LIMIT[limit].save + LANDING_HELP[help];
        const ridden = spun(help, limit).filter(({ r }) => !r.fell);
        const saved = Math.max(...ridden.map(({ r }) => Math.abs(fromClean(r.crooked.yaw - r.helped))));
        rows.push(`${limit} with ${help}: ${round(saved, 0)} of ${wanted}`);
        if (Math.abs(saved - wanted) > 5) wrong.push(rows.at(-1));
      }
    }
    t.diagnostic(rows.join('. '));
    assert.deepEqual(wrong, [], 'worst spin you can still ride away from, degrees');
  });

  test('p.45 Cruise helps your landing, it does not fly the trick for you', (t) => {
    // The table gives Cruise three kinds of help: one stick for both skis, grabs picked for you, and up to 25
    // degrees toward clean. So a throw with nothing done in the air has to end within 25 degrees of where it
    // ends on Both Feet. If Ziv likes it better the way it is, the bible needs a fourth line and this can go.
    const wrong = [];
    for (const [name, lean] of [['back flip', [0, -1]], ['front flip', [0, 1]]]) {
      const [bare, helped] = ['feet', 'cruise'].map((help) => hit({ close: true, help, lean, knees: 0, after: 0.1 }));
      const [a, b] = [round(bare.whole, 0), round(helped.whole, 0)];
      t.diagnostic(`${name}, hands off in the air: ${a} degrees on Both Feet, ${b} on Cruise (${helped.name || helped.why})`);
      if (Math.abs(a - b) > LANDING_HELP.cruise + 10) wrong.push(`${name}: ${Math.abs(a - b)} degrees of help`);
    }
    assert.deepEqual(wrong, []);
  });

  /** Drops onto the ground from many heights and finds the hardest one you ride away from. */
  const hardest = (o, knees) => {
    const rows = [];
    for (const drop of list(0.5, 9, 0.25)) {
      let given = false;
      const r = hit({ ...o, knees, limit: 'real', help: 'feet', after: 0.3, gust: (s, now) => {
        if (given || now < 0.12) return;
        given = true;
        s.v.y = Math.sqrt(2 * G * drop); // thrown straight up: comes down this hard on flat ground
      } });
      rows.push({ fell: r.fell, real: (r.impact * r.impact) / (2 * G), told: r.drop, why: r.why });
    }
    const ok = rows.filter((r) => !r.fell).map((r) => r.real);
    const bad = rows.filter((r) => r.fell).map((r) => r.real);
    return { rows, ok: Math.max(0, ...ok), bad: Math.min(Infinity, ...bad) };
  };
  const flats = {
    'salted snow, 2.5 m': [{ place: 'pour', flat: true, from: { x: -462, speed: 4 } }, 2.5],
    'rippled sand, 3 m': [{ place: 'shift', flat: true, from: { x: 2520, speed: 9 } }, 3],
  };
  for (const [name, [plan, wanted]] of Object.entries(flats)) {
    test(`p.47 and p.50 the hardest drop you can ride away from on Real: ${name}`, (t) => {
      const soft = hardest(plan, 0.4);
      const stiff = hardest(plan, 0);
      t.diagnostic(`soft knees: ${round(soft.ok)} m is fine, ${round(soft.bad)} m is a crash`);
      t.diagnostic(`stiff legs: ${round(stiff.ok)} m is fine, ${round(stiff.bad)} m is a crash`);
      near(soft.ok, wanted, wanted * 0.15, 'hardest drop with soft knees, metres');
      over(soft.bad, soft.ok, 'nothing softer than that may crash, metres');
      under(stiff.ok, soft.ok + 1e-6, 'p.44 "squeeze gently": stiff legs must not take more than soft ones, metres');
      const landed = soft.rows.filter((r) => !r.fell);
      for (const r of landed) near(r.told, r.real, 0.12 * r.real + 0.05, 'drop the game says, measured onto flat');
    });
  }

  test('p.46 a big fall along a steep slope feels like a small one', (t) => {
    const r = hit({ limit: 'unreal' });
    const fallen = r.high + POUR.lipY - r.s.p.y;
    t.diagnostic(`fell ${round(fallen, 1)} m, felt like ${round(r.drop, 1)} m`);
    under(r.drop / fallen, 0.6, 'drop you feel against metres you fell');
  });
});

// ================================================================ crashing

describe('Crashing', () => {
  const where = (off) => (off < 0 ? /short/i : /too far|past|over/i); // - is not there yet, + is past it
  const oneLine = (why) => {
    assert.ok(why && why.length > 8, `no reason given: "${why}"`);
    assert.ok(!why.includes('\n') && why.length <= 90, `not one line: "${why}"`);
    assert.doesNotMatch(why, /NaN|undefined|null|Infinity|\[object/, why);
  };

  test('p.68 a spin that comes down crooked: the reason has the right degrees and the right direction', (t) => {
    let checked = 0;
    const examples = new Set();
    for (const sign of [1, -1]) {
      for (const wind of list(0.08, 0.7, 0.02)) {
        const r = hit({ close: true, wind: wind * sign, help: 'feet', after: 0.1 });
        if (!r.fell) continue;
        oneLine(r.why);
        const off = fromClean(r.crooked.yaw) * sign; // + is past the landing, - is not there yet
        const said = +(r.why.match(/(\d+) degrees/) ?? [])[1];
        assert.ok(said, `no degrees in "${r.why}"`);
        near(said, Math.abs(off), 6, `"${r.why}", degrees`);
        if (Math.abs(off) < 80) assert.match(r.why, where(off), `off by ${round(off, 0)} but "${r.why}"`);
        checked++;
        examples.add(r.why);
      }
    }
    t.diagnostic(`${checked} crashes checked, such as "${[...examples].slice(0, 3).join('", "')}"`);
    over(checked, 12, 'crooked spins to check');
  });

  test('p.68 a flip that is not finished, or too finished: the same', (t) => {
    let checked = 0;
    const examples = new Set();
    for (const back of [-1, 1]) {
      for (const open of list(0, 1.6, 0.08)) {
        const r = hit({ close: true, lean: [0, back], help: 'feet', air: tuck(0.05, open), after: 0.1 });
        if (!r.fell) continue;
        oneLine(r.why);
        const off = r.crooked.tilt * -back; // a back flip turns tips up, so tips up is too far
        checked++;
        if (Math.abs(off) > 90 && /upside down|head/i.test(r.why)) continue; // says it all without a number
        const said = +(r.why.match(/(\d+) degrees/) ?? [])[1];
        assert.ok(said, `off by ${round(off, 0)} degrees, but "${r.why}" has no degrees`);
        near(said, Math.abs(off), 8, `"${r.why}", degrees`);
        if (Math.abs(off) < 150) assert.match(r.why, where(off), `off by ${round(off, 0)} but "${r.why}"`);
        examples.add(r.why);
      }
    }
    t.diagnostic(`${checked} crashes checked, such as "${[...examples].slice(0, 3).join('", "')}"`);
    over(checked, 8, 'crooked flips to check');
  });

  test('p.68 "Popped 90 ms late, landed 40 degrees short": a bad pop is part of the reason, a good one is not', (t) => {
    const crash = (letGo) => {
      for (const wind of list(0.3, 0.7, 0.01)) {
        const r = hit({ close: true, letGo, windLetGo: 0, wind, help: 'feet', after: 0.1 });
        if (r.fell && /short/i.test(r.why)) return r.why; // a bad pop costs air, so it is to blame for coming up short
      }
      return '';
    };
    const [late, early, good] = [crash(0.09), crash(-0.1), crash(0)];
    t.diagnostic(`late: "${late}". early: "${early}". on time: "${good}"`);
    assert.match(late, /late/i);
    near(+(late.match(/(\d+) ms/) ?? [])[1], 90, 10, 'milliseconds late in the reason');
    assert.match(early, /early/i);
    near(+(early.match(/(\d+) ms/) ?? [])[1], 100, 10, 'milliseconds early in the reason');
    assert.doesNotMatch(good, /late|early/i, 'a perfect pop must not be blamed');
  });

  test('p.68 too big a drop is called that, with the metres', (t) => {
    let given = false;
    const r = hit({ flat: true, from: { x: -462, speed: 4 }, after: 0.3, gust: (s, now) => {
      if (given || now < 0.12) return;
      given = true;
      s.v.y = Math.sqrt(2 * G * 5);
    } });
    t.diagnostic(`"${r.why}" for ${round((r.impact * r.impact) / (2 * G), 1)} m`);
    assert.ok(r.fell, 'a 5 m drop onto flat snow has to throw you on Real');
    oneLine(r.why);
    assert.doesNotMatch(r.why, /past|short/i, 'this was a hop on level ground, 120 m after the jump');
    const metres = +(r.why.match(/(\d+(\.\d+)?) ?m/) ?? [])[1];
    near(metres, (r.impact * r.impact) / (2 * G), 0.6, 'metres in the reason');
  });

  test('p.68 you are back at your marker in 1.5 seconds, every time, without pressing anything', (t) => {
    const waits = [];
    const crashes = {
      'half a spin on Pour': list(0.3, 0.5, 0.04).map((wind) => ({ wind })),
      'a lazy flip on Pour': list(0.4, 0.8, 0.1).map((y) => ({ lean: [0, -y] })),
      'half a flip on the dune': list(0.4, 0.8, 0.1).map((y) => ({ place: 'shift', lean: [0, -y] })),
    };
    for (const [name, plans] of Object.entries(crashes)) {
      for (const plan of plans) {
        const r = hit({ ...plan, help: 'feet', after: 3 });
        const [fall] = r.heard('fall');
        if (!fall || r.grade) continue; // landed it after all
        const back = r.heard('clear').find((e) => e.t > fall.t)?.t ?? Infinity;
        waits.push(`${name}: ${round(back - fall.t, 2)} s`);
        under(back - fall.t, 1.5 + 2 / HZ, `${name}: seconds until you ski again`);
        break;
      }
    }
    t.diagnostic(waits.join(', '));
    over(waits.length, 3, 'crashes to watch');
  });
});

// ================================================================ the marker

describe('The marker', () => {
  const press = (pad, key, t, at, long = 0.08) => {
    if (t >= at && t < at + long) pad[key] = 1;
  };
  const LIMIT_BACK = 1.5 + 1.5 / HZ;

  test('p.29 tap: back on the same spot in 1.5 seconds, standing', () => {
    const spot = [];
    const r = ride({
      seconds: 9,
      setup: (s) => startAt(s, { x: -60, speed: 6 }),
      player: (pad, t) => {
        press(pad, 'drop', t, 1);
        press(pad, 'back', t, 4);
      },
      watch: (s, t) => {
        if (t > 0.99 && t < 1.1) spot.push(s.base.x);
      },
      until: (s, t, told) => told.some((e) => e.type === 'clear'),
    });
    const [mark] = r.heard('marker');
    const [back] = r.heard('clear');
    assert.ok(mark && back, 'a marker was dropped and reached');
    under(back.t - 4, LIMIT_BACK, 'seconds from the button to the marker');
    under(r.s.base.x, Math.max(...spot) + 0.3, 'x of the marker');
    over(r.s.base.x, Math.min(...spot) - 0.3, 'x of the marker');
    under(r.s.speed, 0.8, 'a tapped marker leaves you standing, m/s');
  });

  test('p.29 hold: a rolling marker keeps your speed and your direction', (t) => {
    const kept = [];
    const r = ride({
      seconds: 9,
      setup: (s) => startAt(s, { x: -40, speed: 9 }),
      player: (pad, now) => {
        pad.lx = now > 0.2 && now < 0.7 ? 0.5 : 0; // a bit across the slope, so the direction means something
        press(pad, 'drop', now, 1.2, 0.6);
        press(pad, 'back', now, 4);
      },
      watch: (s, now) => {
        if (now > 1.19 && now < 1.85) kept.push({ ...s.v });
      },
      until: (s, now, told) => told.some((e) => e.type === 'clear'),
    });
    const back = r.heard('clear')[0];
    assert.ok(back, 'never came back');
    under(back.t - 4, LIMIT_BACK, 'seconds from the button to skiing again');
    const speeds = kept.map(len);
    const ways = kept.map((v) => Math.atan2(v.z, -v.x) * DEG);
    const v = r.s.v;
    const kmh = [speeds[0], speeds.at(-1), len(v)].map((one) => round(one * KMH, 1));
    t.diagnostic(`left at ${kmh[0]} to ${kmh[1]} km/h, came back at ${kmh[2]}`);
    over(len(v), Math.min(...speeds) * 0.98, 'speed kept, m/s');
    under(len(v), Math.max(...speeds) * 1.02, 'speed kept, m/s');
    const way = Math.atan2(v.z, -v.x) * DEG;
    over(way, Math.min(...ways) - 1.5, 'direction kept, degrees');
    under(way, Math.max(...ways) + 1.5, 'direction kept, degrees');
  });

  test('p.29 and p.68 back in 1.5 seconds from anywhere: gliding, mid-air, crashing, on the way, twice in a row', () => {
    for (const place of PLACES) {
      const { lip, crouchAt } = runIn(place);
      const moments = {
        standing: 0.05,
        gliding: lip - 1,
        'just off the lip': lip + 0.05,
        'mid-air': lip + 0.45,
        'just landed': lip + 2.5,
        'riding out': lip + 4,
      };
      for (const [name, at] of Object.entries(moments)) {
        for (const crash of [false, true]) {
          const r = ride({
            place,
            seconds: at + 6,
            player: (pad, t) => {
              if (t > 0.2 && t < 0.3 && at > 0.3) pad.push = 1;
              if (t > crouchAt && t < lip) pad.lt = pad.rt = 1;
              if (crash && t > lip - 0.4 && t < lip) pad.lb = 1; // half a spin: comes down sideways
              press(pad, 'back', t, at);
              press(pad, 'back', t, at + 0.7); // again on the way
              press(pad, 'back', t, at + 2); // and again just after arriving
            },
          });
          const label = `${place}, ${name}${crash ? ', after a crooked spin' : ''}`;
          const back = r.heard('clear');
          assert.ok(back.length >= 2, `${label}: pressed twice, came back ${back.length} times`);
          under(back[0].t - at, LIMIT_BACK, `${label}: seconds to the marker`);
          under(back.at(-1).t - (at + 2), LIMIT_BACK, `${label}: seconds to the marker the second time`);
          assert.equal(r.s.mode, GROUND, `${label}: not on your feet afterwards`);
          near(r.s.base.x, r.s.marker.x, 1, `${label}: x`);
        }
      }
    }
  });

  test('p.29 leaning on the button does not trap you in a loop', () => {
    const r = ride({ seconds: 12, player: (pad, t) => (pad.back = t > 0.5 && t < 10 ? 1 : 0) });
    under(r.heard('arrive').length, 1, 'arrivals while the button stays down');
    const mash = ride({ seconds: 6, player: (pad, t) => (pad.back = t > 0.5 && t < 5 && t % 0.12 < 0.05 ? 1 : 0) });
    const first = mash.heard('clear')[0]?.t ?? Infinity;
    under(first - 0.5, LIMIT_BACK + 0.01, 'seconds to the marker while hammering the button');
  });

  test('a marker dropped in a silly place never traps you', () => {
    // Mid-air, mid-crash and on the way back. Afterwards one tap of the button has to give you a skier you can use.
    for (const place of PLACES) {
      const { lip, crouchAt } = runIn(place);
      for (const at of [lip + 0.2, lip + 0.6, lip + 1.5, lip + 2.6]) {
        for (const long of [0.08, 0.6]) {
          for (const crash of [false, true]) {
            const r = ride({
              place,
              seconds: at + 9,
              player: (pad, t) => {
                if (t > 0.2 && t < 0.3) pad.push = 1;
                if (t > crouchAt && t < lip) pad.lt = pad.rt = 1;
                if (crash && t > lip - 0.4 && t < lip) pad.lb = 1;
                press(pad, 'drop', t, at, long);
                press(pad, 'back', t, at + 1.5);
                if (t > at + 5 && t % 0.7 < 0.1) pad.push = 1;
              },
            });
            const how = `${long > 0.3 ? 'held' : 'tapped'}${crash ? ', crashing' : ''}`;
            const label = `${place}: marker dropped ${round(at - lip, 1)} s after the lip, ${how}`;
            assert.ok(r.heard('arrive').length > 0, `${label}: never came back`);
            const again = r.heard('fall').filter((e) => e.t > r.heard('arrive')[0].t);
            under(again.length, 1, `${label}: crashes after coming back (${r.s.why})`);
            assert.ok(r.s.mode !== DOWN, `${label}: ends up lying there`);
          }
        }
      }
    }
  });

  test('p.36 "the one place where a jump is the same twice": twenty laps from a rolling marker', (t) => {
    const laps = [];
    let since = Infinity; // seconds since the picture was clear again
    let off = NaN;
    let down = NaN;
    const from = rolling('pour');
    const { lip } = runIn('pour', from);
    const r = ride({
      seconds: 260,
      setup: (s) => {
        startAt(s, from);
        since = 0;
      },
      player: (pad, now, s) => {
        if (Number.isNaN(off) && s.mode === GROUND && since > 0.3) pad.lt = pad.rt = since < lip ? 1 : 0;
        if (now > down + 0.5 && now < down + 0.55) pad.back = 1;
      },
      watch: (s, now, told) => {
        since += 1 / HZ;
        if (down > 0 && told.at(-1)?.type === 'clear') {
          since = 0;
          off = down = NaN;
          told.length = 0;
        }
        if (s.mode === AIR && Number.isNaN(off)) off = now;
        else if (s.mode !== AIR && off > 0 && Number.isNaN(down)) {
          down = now;
          laps.push({ rolled: since - (now - off), air: now - off, x: s.p.x, fell: s.mode === DOWN });
        }
      },
      until: () => laps.length >= 21,
    });
    assert.ok(laps.length >= 21 && laps.every((lap) => !lap.fell), `${laps.length} laps, ${r.s.why}`);
    laps.shift(); // the first one starts without the trip
    const spread = (key) => Math.max(...laps.map((l) => l[key])) - Math.min(...laps.map((l) => l[key]));
    t.diagnostic(`20 laps: ${round(laps[0].rolled, 2)} s of run-in, ${round(laps[0].air, 3)} s of air`);
    t.diagnostic(`they differ by ${round(spread('air'), 4)} s and ${round(spread('x'), 4)} m`);
    under(spread('air'), 1.1 / HZ, 'spread of the air time, seconds');
    under(spread('x'), 0.02, 'spread of the landing spot, metres');
  });
});

// ================================================================ on the ground

describe('On the ground', () => {
  const FLAT_SNOW = { x: -462, speed: 0 }; // 25 m of level snow at the end of Pour
  const RUNOUT = { x: -408, speed: 9 }; // 6 degrees, plain sailing
  const FLAT_SAND = { x: 2535, speed: 0 };
  const shot = makeShot();

  /** Lets the skier glide with these controls and reads the shot after some seconds. */
  const glide = ({ place = 'pour', from, help = 'feet', keys = {}, seconds = 1.5, wait = 0.3 }) => {
    const seen = { edgeL: 0, edgeR: 0, dragL: 0, dragR: 0, plow: 0, spread: 0, weight: 0, lean: 0, at: {} };
    const r = ride({
      place,
      help,
      seconds: wait + seconds,
      setup: (s) => startAt(s, from),
      player: (pad, t) => {
        if (t >= wait - 1e-9) Object.assign(pad, typeof keys === 'function' ? keys(t - wait) : keys);
      },
      watch: (s, t) => {
        takeShot(shot, s);
        const way = Math.atan2(-s.v.z, -s.v.x) * DEG; // + is to the right of straight down the hill
        if (t <= wait) seen.way = way;
        for (const k of ['edgeL', 'edgeR', 'weight', 'lean']) if (Math.abs(shot[k]) > Math.abs(seen[k])) seen[k] = shot[k];
        for (const k of ['dragL', 'dragR', 'plow', 'spread']) seen[k] = Math.max(seen[k], shot[k]);
        if (t > wait) {
          for (const a of [3, 45]) if (Math.abs(way - seen.way) >= a) seen.at[a] ??= t - wait; // when he has turned this far
          for (const k of ['edgeL', 'edgeR', 'lean']) if (Math.abs(shot[k]) > 0.2) seen.at[k] ??= t - wait;
        }
        seen.turn = way - seen.way;
      },
    });
    return { ...seen, speed: len(r.s.v), r };
  };

  /** How flat ground slows you, as a friction and an air drag: a = friction x g + drag x speed squared. */
  const slowing = (place, x) => {
    const rows = [];
    for (const speed of [17, 14, 11, 8, 5, 3, 1.5]) {
      let first = null;
      let last = null;
      ride({ place, seconds: 0.7, setup: (s) => startAt(s, { x, speed }), watch: (s, t) => {
        if (t > 0.1 && !first) first = { t, v: len(s.v) };
        if (t < 0.6 && len(s.v) > 0.3) last = { t, v: len(s.v) };
      } });
      const v = (first.v + last.v) / 2;
      rows.push([v * v, (first.v - last.v) / (last.t - first.t)]);
    }
    const mean = (i) => rows.reduce((a, r) => a + r[i], 0) / rows.length;
    const [mx, my] = [mean(0), mean(1)];
    const drag = rows.reduce((a, [x2, y]) => a + (x2 - mx) * (y - my), 0) / rows.reduce((a, [x2]) => a + (x2 - mx) ** 2, 0);
    return { friction: (my - drag * mx) / G, drag };
  };
  const stopping = (friction, drag, v = 60 / KMH) => Math.log(1 + (drag * v * v) / (friction * G)) / (2 * drag);

  test('p.49 from 60 km/h on the flat: 175 m to stop on snow', (t) => {
    // The 175 m belong to the "about 3 degrees" row above them: snow with a friction of 0.05 (p.47).
    // Salt Lick Park is salted, 0.035 on p.47, so it runs further. Check that number, then the 175.
    const { friction, drag } = slowing('pour', FLAT_SNOW.x);
    const [salted, plain] = [stopping(friction, drag), stopping(0.05, drag)].map((metres) => round(metres, 0));
    t.diagnostic(`salted snow: friction ${round(friction, 4)}, drag ${round(drag, 5)}, ${salted} m to stop`);
    t.diagnostic(`snow with a friction of 0.05: ${plain} m`);
    near(friction, SURFACES.salted.friction, 0.004, 'friction of salted snow (p.47)');
    near(stopping(0.05, drag), 175, 12, 'metres to stop on snow at 0.05');
  });

  test('p.49 from 60 km/h on the flat: 35 m to stop on sand', (t) => {
    let start = NaN;
    const r = ride({
      place: 'shift',
      seconds: 14,
      setup: (s) => {
        startAt(s, { ...FLAT_SAND, speed: 60 / KMH });
        start = s.base.x;
      },
      until: (s) => len(s.v) < 0.05,
    });
    const metres = start - r.s.base.x;
    t.diagnostic(`${round(metres, 1)} m`);
    near(metres, 35, 3, 'metres to stop on sand');
  });

  test('p.49 sand needs about 21 degrees to keep you sliding, snow about 3', (t) => {
    const sand = Math.atan(slowing('shift', FLAT_SAND.x).friction) * DEG;
    const snow = Math.atan(slowing('pour', FLAT_SNOW.x).friction) * DEG;
    t.diagnostic(`sand ${round(sand, 1)} degrees, salted snow ${round(snow, 1)} degrees`);
    near(sand, 21, 1.5, 'slope that keeps you sliding on sand');
    near(snow, 3, 1.5, 'slope that keeps you sliding on snow');
    const gentle = ride({ place: 'shift', seconds: 6, setup: (s) => startAt(s, { x: 2612, speed: 4, way: [1, 0] }) });
    under(len(gentle.s.v), 0.1, 'speed left after gliding down the gentle 13 degree side, m/s');
    const steep = ride({ place: 'shift', seconds: 1.2, setup: (s) => startAt(s, { x: 2580, speed: 3 }) });
    over(len(steep.s.v), 4.5, 'speed after 1.2 s down the steep face from 3 m/s');
  });

  test('p.49 a turn on sand takes about twice as long as on snow: lean first, then wait', (t) => {
    // Like for like: level ground, and Pour's landing against the face of the dune, both about 34 degrees.
    // Each the best way it can be done, because full stick on a steep face is a slash and not a turn.
    const best = (place, from) => {
      const at = { 3: Infinity, 45: Infinity };
      for (const x of [0.55, 0.85, 1]) {
        const seen = glide({ place, from, help: 'session', keys: { lx: x, rx: x }, seconds: 2.8 }).at;
        for (const n of [3, 45]) at[n] = Math.min(at[n], seen[n] ?? Infinity);
      }
      return at;
    };
    const ratios = [];
    const spots = { level: [-462, 2535], steep: [-362.5, SHIFT.brinkX - 3] };
    for (const [where, speed] of [['level', 10], ['steep', 8], ['steep', 11]]) {
      const [a, b] = ['pour', 'shift'].map((place, i) => best(place, { x: spots[where][i], speed }));
      const times = b[45] / a[45];
      ratios.push(times);
      const took = `${round(a[45])} s on snow, ${round(b[45])} s on sand, ${round(times, 1)} times`;
      t.diagnostic(`${where}, ${speed} m/s: 45 degrees in ${took}`);
      t.diagnostic(`    it starts after ${round(a[3])} and ${round(b[3])} s`);
      over(b[3], a[3] * 1.5, `${where}: seconds before a sand turn starts, against 1.5 times snow`);
    }
    near(ratios.reduce((x, y) => x + y, 0) / ratios.length, 2, 0.6, 'time for a sand turn against a snow turn');
  });

  test('p.49 on snow you roll the ski onto its edge, on sand you keep it flat, lean and drift', (t) => {
    const snow = glide({ from: RUNOUT, help: 'session', keys: { lx: 1, rx: 1 } });
    const sand = glide({ place: 'shift', from: { x: 2580, speed: 8 }, help: 'session', keys: { lx: 1, rx: 1 } });
    t.diagnostic(`edge ${round(snow.edgeR)} on snow, ${round(sand.edgeR)} on sand. Lean on sand ${round(sand.lean)} rad`);
    over(Math.abs(snow.edgeR), 0.7, 'edge on snow');
    under(Math.abs(sand.edgeR), Math.abs(snow.edgeR) * 0.6, 'edge on sand');
    over(Math.abs(sand.lean), 0.25, 'lean on sand, rad');
  });

  test('p.49 every turn on sand costs speed', () => {
    const from = { ...FLAT_SAND, speed: 14 };
    const straight = glide({ place: 'shift', from, help: 'session', seconds: 1.6 });
    const curve = glide({ place: 'shift', from, help: 'session', keys: { lx: 1, rx: 1 }, seconds: 1.6 });
    under(curve.speed, straight.speed - 0.7, 'speed after a turn against straight on, m/s');
  });

  test('p.43 Both Feet: every ski has its own stick', (t) => {
    const go = (lx, rx) => glide({ from: RUNOUT, help: 'feet', keys: { lx, rx } });
    const all = { none: go(0, 0), both: go(1, 1), left: go(1, 0), right: go(0, 1), plow: go(1, -1), apart: go(-1, 1) };
    const { none, both, left, right, plow, apart } = all;
    for (const [name, r] of Object.entries(all)) {
      const edges = `${round(r.edgeL, 1)}/${round(r.edgeR, 1)}`;
      t.diagnostic(`${name}: edges ${edges}, turned ${round(r.turn, 0)} degrees, ${round(r.speed, 1)} m/s`);
    }
    over(left.edgeL, 0.6, 'left stick rolls the left ski');
    under(Math.abs(left.edgeR), 0.15, 'and leaves the right ski flat');
    over(right.edgeR, 0.6, 'right stick rolls the right ski');
    under(Math.abs(right.edgeL), 0.15, 'and leaves the left ski flat');
    over(both.turn, left.turn + 3, 'two skis on edge turn harder than one, degrees');
    over(Math.min(left.turn, right.turn), 5, 'one ski on edge still turns you, degrees');
    over(plow.plow, 0.6, 'tips together is a snowplow');
    under(plow.speed, none.speed - 1, 'a snowplow brakes, m/s');
    under(Math.abs(plow.turn), 10, 'a snowplow goes straight, degrees');
    over(apart.spread, 0.6, 'edges apart and the feet drift apart');
    under(plow.speed, apart.speed, 'a plow brakes more than feet apart, m/s');
    assert.equal(plow.r.heard('fall').length, 0, 'a plow is not a crash');
  });

  test('p.46 in a hard turn the ski goes loose a moment before it slides, the outside one first', (t) => {
    const seen = [];
    ride({
      seconds: 1.2,
      setup: (s) => startAt(s, { x: -408, speed: 16 }),
      player: (pad, now) => (pad.lx = now > 0.2 ? 1 : 0), // to the right, so the left ski is outside
      watch: (s, now) => {
        takeShot(shot, s);
        seen.push({ t: now - 0.2, slide: Math.abs(shot.slipL), left: shot.looseL, right: shot.looseR });
      },
    });
    const first = (key, v) => seen.find((e) => e.t > 0 && e[key] > v)?.t ?? Infinity;
    const [left, right, slide] = [first('left', 0.25), first('right', 0.25), first('slide', 0.5)];
    t.diagnostic(`58 km/h, full stick: loose after ${round(left)} s, sliding after ${round(slide)} s`);
    assert.ok(slide < Infinity, 'at this speed the edge has to give at some point');
    over(slide - left, 0.05, 'seconds of warning');
    under(left, right, 'the outside ski warns first, seconds');
  });

  test('p.45 Cruise and Session: one stick steers both skis', () => {
    for (const help of ['cruise', 'session']) {
      const r = glide({ from: RUNOUT, help, keys: { lx: 0.8 } });
      over(r.edgeL, 0.5, `${help}: left ski`);
      near(r.edgeR, r.edgeL, 0.05, `${help}: right ski like the left`);
      over(r.turn, 8, `${help}: degrees turned to the right`);
    }
  });

  test('p.43 forward weights the tips, back weights the tails', () => {
    over(glide({ from: RUNOUT, keys: { ly: 0.8, ry: 0.8 } }).weight, 0.5, 'weight with the sticks forward');
    under(glide({ from: RUNOUT, keys: { ly: -0.8, ry: -0.8 } }).weight, -0.5, 'weight with the sticks back');
  });

  test('p.44 squeeze one trigger while leaning and that hand drags, the other does not', () => {
    for (const [side, other, key, x] of [['dragL', 'dragR', 'lt', -0.9], ['dragR', 'dragL', 'rt', 0.9]]) {
      const r = glide({ from: RUNOUT, help: 'session', keys: { lx: x, [key]: 1 } });
      over(r[side], 0.6, `${side} while leaning that way with ${key}`);
      under(r[other], 0.1, `${other} at the same time`);
      const upright = glide({ from: RUNOUT, help: 'session', keys: { [key]: 1 } });
      under(upright[side], 0.15, `${side} without a lean`);
    }
  });

  test('p.55 layback: both sticks back and both triggers, and both hands drag', () => {
    const r = glide({ from: RUNOUT, help: 'feet', keys: { ly: -1, ry: -1, lt: 1, rt: 1 } });
    over(r.dragL, 0.5, 'left hand');
    over(r.dragR, 0.5, 'right hand');
    assert.equal(r.r.heard('fall').length, 0, 'a layback is not a crash');
  });

  test('p.55 and p.12 pole vault: crouch, then tap Push as you pop, and both skis leave the snow', (t) => {
    const hop = (push) => {
      let air = 0;
      const r = ride({
        seconds: 3,
        setup: (s) => startAt(s, { ...FLAT_SNOW, speed: 6 }),
        player: (pad, now) => {
          if (now > 0.2 && now < 0.9) pad.lt = pad.rt = 1;
          if (push && now > 0.88 && now < 0.98) pad.push = 1;
        },
        watch: (s) => (air += s.mode === AIR ? 1 / HZ : 0),
      });
      assert.equal(r.heard('fall').length, 0);
      return air;
    };
    const [plain, vault] = [hop(false), hop(true)];
    t.diagnostic(`plain hop ${round(plain)} s, pole vault ${round(vault)} s`);
    over(vault - plain, 0.12, 'seconds more than a plain hop');
    over(vault, 0.6, 'seconds hanging on the pole (the strip on p.12 shows 0.9)');
  });

  test('p.74 thumb to ski in under 80 milliseconds', (t) => {
    const snow = glide({ from: RUNOUT, help: 'session', keys: { lx: 1 } });
    const sand = glide({ place: 'shift', from: { x: 2580, speed: 8 }, help: 'session', keys: { lx: 1 } });
    const [edge, lean] = [snow.at.edgeL, sand.at.lean].map((seconds) => round(seconds * 1000, 0));
    t.diagnostic(`the edge moves after ${edge} ms on snow, the body leans after ${lean} ms on sand`);
    under(snow.at.edgeL, 0.08, 'seconds from the stick to the edge');
    under(sand.at.lean, 0.3, 'seconds from the stick to a clear lean on sand');
  });

  test('p.44 push: tap in rhythm. Hammering the button is not better', (t) => {
    const after = (gap) => ride({
      seconds: 3.6,
      setup: (s) => startAt(s, { x: -484, way: [1, 0] }),
      player: (pad, now) => (pad.push = now > 0.2 && now % gap < 0.05 ? 1 : 0),
    }).s.speed;
    const beat = Math.max(...[0.4, 0.5, 0.6, 0.7, 0.8].map(after));
    const hammer = Math.max(after(0.12), after(0.2));
    t.diagnostic(`after 3.6 s on the flat: the best beat ${round(beat, 1)} m/s, hammering ${round(hammer, 1)} m/s`);
    over(beat, 2.5, 'speed from six pushes in rhythm, m/s');
    under(hammer, beat * 1.1, 'speed from hammering, m/s');
  });
});

// ================================================================ Short Shift

describe('Short Shift', () => {
  const backFlip = (help, open, more) =>
    hit({ place: 'shift', help, lean: [0, -1], air: tuck(0.03, open, 1), after: 2, ...more });

  for (const [help, least] of [['cruise', 0.2], ['session', 0.1], ['feet', 0.04]]) {
    test(`p.42 one push, one back flip, soft landing: ${help}`, (t) => {
      // "Everyone learns to go upside down here", so it has to work over a span of timings, not for one lucky number.
      const good = [];
      for (const open of list(0.2, 1, 0.02)) {
        const r = backFlip(help, open);
        assert.ok(r.heard('push').length === 1 && r.flew);
        if (!r.fell && /^back flip\b/i.test(r.name)) good.push({ open, grade: r.grade, drop: r.drop });
      }
      const [first, last] = [good[0]?.open ?? 0, good.at(-1)?.open ?? 0];
      const grades = [...new Set(good.map((g) => g.grade))].join(', ');
      t.diagnostic(`opening up anywhere from ${round(first)} to ${round(last)} s lands it (${grades})`);
      over(good.length * 0.02, least, 'seconds of room to open up in');
      assert.ok(good.some((g) => /stomped|clean/.test(g.grade)), 'never lands clean');
      under(Math.max(...good.map((g) => g.drop)), 2.5, 'a soft landing, metres onto flat');
    });
  }

  test('p.42 the flip forgives a pop that is 50 ms off either way, on Cruise', () => {
    for (const letGo of [-0.05, 0, 0.05]) {
      const good = list(0.2, 1, 0.04).filter((open) => !backFlip('cruise', open, { letGo }).fell);
      over(good.length * 0.04, 0.16, `letting go ${letGo * 1000} ms off: seconds of room to open up in`);
    }
  });

  test('p.11 a hop on sand lasts about one second', (t) => {
    const r = hit({ place: 'shift' });
    t.diagnostic(`${round(r.air)} s off one push, at ${round(r.speed, 0)} km/h`);
    near(r.air, 1, 0.25, 'air on Short Shift');
  });

  test('p.50 the brink: hit it slowly and it crumbles, hit it fast and it throws you', (t) => {
    const rows = [];
    for (const speed of [1, 1.6, 2.4, 3.5, 5, 6.5, 8]) {
      let air = 0;
      let longest = 0;
      const r = ride({
        place: 'shift',
        seconds: 5,
        setup: (s) => startAt(s, { x: SHIFT.brinkX + 1.2, speed }),
        watch: (s) => {
          air = s.mode === AIR ? air + 1 / HZ : 0;
          longest = Math.max(longest, air);
        },
      });
      rows.push({ speed, crumbled: r.heard('crumble').length / HZ, longest, fell: r.heard('fall').length });
    }
    t.diagnostic(rows.map((r) => `${r.speed} m/s: crumbles ${round(r.crumbled)} s, air ${round(r.longest)} s`).join('. '));
    over(rows[0].crumbled, 0.1, 'seconds of crumbling at 1 m/s');
    under(rows[0].longest, 0.25, 'air at 1 m/s');
    under(rows.at(-1).crumbled, 0.05, 'seconds of crumbling at 8 m/s');
    over(rows.at(-1).longest, 0.6, 'air at 8 m/s, without a pop');
    for (let i = 1; i < rows.length; i++) {
      over(rows[i].longest, rows[i - 1].longest - 0.03, `air at ${rows[i].speed} m/s against slower`);
    }
    assert.ok(rows.every((r) => !r.fell), 'the brink alone must not throw you on your face');
  });

  const atTheBottom = (y, more = {}) => {
    let front = 0;
    let last = null;
    const r = ride({
      place: 'shift',
      seconds: 4,
      help: 'feet',
      setup: (s) => startAt(s, { x: 2574, speed: 8 }),
      player: (pad, t) => (pad.ly = pad.ry = y),
      watch: (s) => {
        if (s.mode === AIR && last) front -= dot(turned(last, s.q), { x: 0, y: 0, z: -1 });
        last = { ...s.q };
      },
      ...more,
    });
    return { r, front, trips: r.heard('trip').length, falls: r.heard('fall').length };
  };

  test('p.49 weight on the tips at the bottom of the face buries them and you go over the front', (t) => {
    const tips = atTheBottom(1);
    const level = atTheBottom(0);
    const tails = atTheBottom(-0.35);
    for (const [name, r] of Object.entries({ tips, level, 'a little back': tails })) {
      t.diagnostic(`weight on the ${name}: ${r.trips} trips, ${r.falls} falls`);
    }
    over(tips.trips + tips.falls, 1, 'buried tips');
    assert.equal(tails.trips + tails.falls, 0, 'weight a little back rides out');
    assert.equal(level.falls, 0, 'standing level must not throw a beginner over the front');
  });

  test('p.52 trip flip: bury both tips on purpose and your speed becomes a front flip', (t) => {
    const seen = [];
    for (const open of list(0, 1, 0.05)) {
      let up = 0;
      const { r, front, trips } = atTheBottom(1, {
        player: (pad, now, s) => {
          pad.ly = pad.ry = s.mode === GROUND ? 1 : 0;
          up = s.mode === AIR ? up + 1 / HZ : 0;
          if (up > 0 && up < open) pad.lt = pad.rt = 0.85;
        },
      });
      seen.push({ open, front, trips, name: r.heard('land')[0]?.c ?? '', why: r.s.why });
    }
    const good = seen.filter((e) => e.name);
    const times = good.map((e) => round(e.open)).join(', ');
    t.diagnostic(good.length ? `staying small for ${times} s lands a ${good[0].name}` : `never lands: ${seen[4].why}`);
    assert.ok(seen.every((e) => e.trips > 0), 'no trip');
    over(Math.max(...seen.map((e) => e.front)), 250, 'degrees over the front');
    assert.ok(seen.some((e) => /trip flip|front flip/i.test(e.name)), 'a trip flip can be landed, and has its name');
  });

  test('p.51 a slab carries you for up to three seconds', (t) => {
    const rides = [];
    for (const plan of [{ limit: 'unreal' }, { limit: 'pushed' }, { limit: 'unreal', letGo: 0.04 }]) {
      const r = hit({ place: 'shift', after: 5, ...plan });
      const start = r.heard('slab').find((e) => e.a === 1);
      const end = start && r.heard('slab').find((e) => e.a === 0 && e.t > start.t);
      if (start && end) rides.push(end.t - start.t);
    }
    t.diagnostic(`slab rides: ${rides.map((v) => round(v, 1)).join(', ')} s`);
    over(rides.length, 1, 'slabs kicked loose by a big landing on the face');
    under(Math.max(...rides), 3.02, 'seconds a slab lasts');
  });

  test('p.50 the steep face absorbs a 5 m drop, over and over', (t) => {
    const plan = { place: 'shift', flat: true, from: { x: SHIFT.brinkX - 4, speed: 4 }, help: 'feet', after: 0.2 };
    const rows = [];
    for (const lift of list(3, 12, 0.5)) {
      let given = false;
      const r = hit({ ...plan, gust: (s, now) => {
        if (given || now < 0.08) return;
        given = true;
        s.v.y = lift;
        s.v.x = -3;
      } });
      if (normalAt(r.s.p.x, r.s.p.z).y < 0.88) rows.push({ real: (r.impact * r.impact) / (2 * G), fell: r.fell });
    }
    const ok = Math.max(0, ...rows.filter((r) => !r.fell).map((r) => r.real));
    const bad = Math.min(Infinity, ...rows.filter((r) => r.fell).map((r) => r.real));
    t.diagnostic(`${rows.length} landings on the face: ${round(ok, 1)} m is fine, ${round(bad, 1)} m is a crash`);
    over(ok, 4.2, 'hardest drop the face takes, metres');
    over(bad, 4.2, 'mildest drop that throws you, metres');
  });
});

// ================================================================ it holds up

describe('It holds up', () => {
  /** Buttons pressed by a cat: every stick, trigger and key on its own clock. */
  const cat = (seed) => {
    const wild = dice(seed);
    const keys = BUTTONS;
    const now = makePad();
    const until = makePad();
    return (pad, t, without = '') => {
      for (const k of keys) {
        if (t >= until[k]) {
          const stick = /^[lr][xy]$/.test(k);
          const rare = k === 'back' || k === 'drop';
          until[k] = t + (rare ? wild.between(0.03, 0.7) : wild.between(0.05, 1.2));
          if (stick) now[k] = wild.chance(0.4) ? 0 : wild.chance(0.4) ? wild.pick([-1, 1]) : wild.between(-1, 1);
          else if (rare) now[k] = wild.chance(0.03) ? 1 : 0;
          else now[k] = wild.chance(0.55) ? 0 : wild.pick([0.3, 0.7, 1, 1]);
        }
        pad[k] = without.includes(k) ? 0 : now[k];
      }
    };
  };

  const states = [];
  for (const help of HELPS) for (const limit of LIMITS) for (const place of PLACES) states.push({ help, limit, place });

  for (const place of PLACES) {
    test(`p.22 ten minutes of hammering every button at every setting: ${place}`, (t) => {
      const shot = makeShot();
      const seen = { falls: 0, lands: 0, steps: 0, top: 0, laps: 0 };
      for (const [n, state] of states.filter((e) => e.place === place).entries()) {
        const s = new Skier();
        Object.assign(s, { help: state.help, limit: state.limit });
        const label = `${place}, ${state.limit}, ${state.help}`;
        let clock = 0;
        let arrivedAt = -9;
        let buried = 0;
        s.on = (type, a, b, c) => {
          if (type === 'arrive') arrivedAt = clock;
          if (type === 'land') {
            seen.lands++;
            if (c) names.set(c, { name: c });
          }
          if (type === 'fall') {
            seen.falls++;
            reasons.set(s.why, { why: s.why });
          }
        };
        s.goTo(place);
        const play = cat(1000 + n * 17 + (place === 'pour' ? 0 : 500));
        const pad = makePad();
        const clean = makePad();
        for (let i = 0; i < 600 * HZ; i++) {
          const now = i / HZ;
          clock = now;
          const beat = now % 20; // every 20 seconds the player gives up and goes back to the marker
          if (beat < 15) {
            if (i % 4 === 0) play(pad, now);
          } else {
            Object.assign(pad, clean);
            if (beat > 15.05 && beat < 15.15) pad.back = 1;
            if (beat > 17 && beat < 17.1) pad.push = 1;
          }
          s.step(pad);
          const { p, v, q } = s;
          const sum = p.x + p.y + p.z + v.x + v.y + v.z + q.x + q.y + q.z + q.w;
          if (!Number.isFinite(sum)) assert.fail(`${label}: not a number after ${round(now, 1)} s`);
          if (i % 8 === 0) {
            // The jump has walls, and a shoulder may brush one. A tenth of a second under the snow is no brush.
            const deep = height(p.x, p.z) - p.y;
            buried = deep > 0.02 ? buried + 1 : 0;
            if (buried > HZ / 80) assert.fail(`${label}: ${round(deep)} m under the ground at ${round(now, 1)} s`);
            const whole = Math.hypot(q.x, q.y, q.z, q.w);
            if (Math.abs(whole - 1) > 1e-6) assert.fail(`${label}: broken orientation at ${round(now, 1)} s`);
            seen.top = Math.max(seen.top, len(v));
          }
          if (i % 240 === 0) {
            takeShot(shot, s);
            for (const k in shot) if (Number.isNaN(shot[k])) assert.fail(`${label}: shot.${k} is NaN at ${round(now, 1)} s`);
          }
          if (Math.abs(beat - 16.65) < 0.5 / HZ) {
            seen.laps++;
            // Somebody who had arrived a blink before the button was pressed doesn't have to go again.
            assert.ok(arrivedAt > now - 2.1, `${label}: pressed back at ${round(now - 1.6, 1)} s and never arrived`);
          }
          if (Math.abs(beat - 19.9) < 0.5 / HZ) {
            assert.ok(s.mode !== DOWN || s.downTime < 1.55, `${label}: still lying there at ${round(now, 1)} s`);
          }
          seen.steps++;
        }
      }
      t.diagnostic(`${seen.steps} steps, ${seen.lands} landings, ${seen.falls} crashes, ${seen.laps} trips to the marker`);
      t.diagnostic(`top speed ${round(seen.top * KMH, 0)} km/h`);
      under(seen.top * KMH, 220, 'top speed, km/h');
    });
  }

  test('p.68 no reason and no name anybody heard in this file is broken', (t) => {
    t.diagnostic(`${reasons.size} reasons and ${names.size} names heard`);
    for (const why of reasons.keys()) {
      assert.ok(why && !why.includes('\n') && why.length <= 90, `"${why}"`);
      assert.doesNotMatch(why, /NaN|undefined|null|Infinity|\[object/, why);
      for (const [, n] of why.matchAll(/(\d+) degrees/g)) under(+n, 180, `degrees in "${why}"`);
    }
    // p.58: takeoff, direction, flips, axis, degrees, grab.
    const word = '(double|triple|quad|quint|sextuple|septuple|octuple|\\d+x)';
    const axis = '(cork|bio|misty|rodeo|flatspin|front flip|back flip|lincoln loop)';
    const order = new RegExp(`^(switch )?((left|right) )?(${word} )?(${axis})?( ?\\d+)?.*$`, 'i');
    const spin = new RegExp(`^(switch )?(left|right) (${word} )?((cork|bio|misty|rodeo|flatspin) )?\\d+( .+)?$`, 'i');
    for (const name of names.keys()) {
      assert.doesNotMatch(name, /NaN|undefined|null|Infinity|\[object|\n| {2}/, name);
      assert.match(name, order, name);
      if (/\d{3}/.test(name)) assert.match(name, spin, `"${name}" is not takeoff, direction, flips, axis, degrees, grab`);
    }
  });

  /** One number for everything that ever moved in this run. Two runs are the same only if every bit is. */
  const fingerprint = (place, seed, seconds = 40) => {
    const bits = new Float64Array(16);
    const words = new Uint32Array(bits.buffer);
    let hash = 2166136261;
    const s = new Skier();
    s.on = () => {};
    s.goTo(place);
    const play = cat(seed);
    const pad = makePad();
    for (let i = 0; i < seconds * HZ; i++) {
      if (i % 4 === 0) play(pad, i / HZ);
      s.step(pad);
      const { p, v, q } = s;
      bits.set([p.x, p.y, p.z, v.x, v.y, v.z, q.x, q.y, q.z, q.w, s.leg, s.lean, s.mode, s.edgeL, s.wind, s.tuck]);
      for (const w of words) hash = Math.imul(hash ^ w, 16777619);
    }
    return `${hash >>> 0} ${s.p.x} ${s.p.y} ${s.p.z}`;
  };

  test('p.23 the same hands give the same run, bit for bit, whatever was played before', () => {
    for (const place of PLACES) {
      const first = fingerprint(place, 42);
      assert.equal(fingerprint(place, 42), first, `${place}: straight after`);
      fingerprint('shift', 7);
      fingerprint('pour', 8);
      assert.equal(fingerprint(place, 42), first, `${place}: after two other runs`);
      assert.notEqual(fingerprint(place, 43), first, `${place}: different hands have to give a different run`);
    }
  });

  test('p.20 and p.13 the skis never sink or float, and nothing snaps', (t) => {
    const shot = makeShot();
    const smooth = ['leg', 'edgeL', 'edgeR', 'weight', 'lean', 'plow', 'spread'];
    const most = {};
    const worst = (key, value, s, now) => {
      if (value > (most[key]?.value ?? 0)) most[key] = { value, at: `${s.mode} at ${round(now)} s` };
    };
    const plans = [
      { wind: 0.7 },
      { lean: [0, -1], air: tuck(0.05, 0.9) },
      { wind: 0.4, help: 'feet' },
      { letGo: -0.15 },
      { letGo: 0.12 },
      { place: 'shift' },
      { place: 'shift', lean: [0, -1], air: tuck(0.03, 0.6, 1) },
      { place: 'shift', limit: 'unreal' },
      { place: 'shift', wind: 0.3, help: 'feet' },
    ];
    for (const plan of plans) {
      let last = null;
      const place = plan.place ?? 'pour';
      const { lip, crouchAt } = runIn(place);
      ride({
        place,
        limit: plan.limit ?? 'real',
        help: plan.help ?? 'session',
        seconds: lip + 6,
        player: (pad, now, s) => {
          const e = now - lip;
          if (now > 0.2 && now < 0.3) pad.push = 1;
          if (now > crouchAt && e < (plan.letGo ?? 0)) pad.lt = pad.rt = 1;
          if (plan.wind && e > -plan.wind && e < 0) pad.lb = 1;
          if (plan.lean && e > -0.25 && e < 0) [pad.lx, pad.ly, pad.rx, pad.ry] = [...plan.lean, ...plan.lean];
          if (s.mode === AIR && e > 0 && plan.air) plan.air(pad, e, s);
          if (e > 4) pad.lx = pad.rx = Math.sin(e * 3);
        },
        watch: (s, now) => {
          takeShot(shot, s);
          const { p, v, base } = shot;
          const gap = Math.abs(base.y - height(base.x, base.z));
          if (s.mode === GROUND) worst('gap between the skis and the ground, m', gap, s, now);
          if (last && last.cuts === shot.cuts) {
            const far = (k) => p[k] - last.p[k] - v[k] / HZ; // moved further than the speed explains
            worst('jump of the body in one step, m', Math.hypot(far('x'), far('y'), far('z')), s, now);
            worst('turn of the body in one step, degrees', len(turned(last.q, shot.q)), s, now);
            for (const k of smooth) worst(k, Math.abs(shot[k] - last[k]), s, now);
            // The crouch hands over to the tuck at the lip. Together they are how small the body is.
            worst('small', Math.abs(Math.max(shot.crouch, shot.tuck) - last.small), s, now);
          }
          last = { cuts: shot.cuts, p: { ...shot.p }, q: { ...shot.q }, small: Math.max(shot.crouch, shot.tuck) };
          for (const k of smooth) last[k] = shot[k];
        },
      });
    }
    t.diagnostic(Object.entries(most).map(([k, e]) => `${k} ${round(e.value, 3)}`).join('; '));
    const allowed = {
      'gap between the skis and the ground, m': 0.03,
      'jump of the body in one step, m': 0.04,
      'turn of the body in one step, degrees': 8,
      leg: 0.06, edgeL: 0.25, edgeR: 0.25, weight: 0.25, small: 0.2, lean: 0.12, plow: 0.25, spread: 0.25,
    };
    for (const [key, limit] of Object.entries(allowed)) {
      under(most[key]?.value ?? 0, limit, `${key} (mode ${most[key]?.at})`);
    }
  });

  test('p.45 and p.67 step 1: beginners on Cruise ride away from nine straight airs in ten', (t) => {
    // My own number, the bible gives none. They hold the crouch and let go somewhere around the lip, 120 ms off
    // on an ordinary try, sometimes with a spin key held or leaning back. Nobody bends their knees on purpose.
    const people = dice(11);
    const count = {};
    for (const place of PLACES) {
      for (let i = 0; i < 60; i++) {
        const kind = i % 3 ? 'straight' : people.pick(['spin', 'back']);
        const letGo = people.bell(0, 0.12);
        const wind = kind === 'spin' ? people.between(0.2, 1) * people.pick([1, -1]) : 0;
        const again = people.chance(0.35) ? [people.between(0.15, 0.5), people.between(0.5, 1.6)] : [9, 9];
        const lean = kind === 'back' ? [0, -1] : null;
        const r = hit({ place, close: true, help: 'cruise', letGo, wind, lean, knees: 0, air: tuck(...again, 0.85) });
        const label = `${place}, ${kind === 'straight' ? 'straight' : 'with a trick'}`;
        const row = (count[label] ??= { tries: 0, landed: 0, why: new Set() });
        row.tries++;
        if (r.fell) row.why.add(r.why);
        else row.landed++;
      }
    }
    for (const [label, r] of Object.entries(count)) {
      t.diagnostic(`${label}: ${r.landed} of ${r.tries}. ${[...r.why].slice(0, 3).join(' ')}`);
      if (label.includes('straight')) over(r.landed / r.tries, 0.9, `${label}: share landed`);
    }
  });

  // Ten minutes of recorded buttons, played back from a flat list so the test itself makes no garbage.
  const keys = BUTTONS;
  const recording = new Float32Array(600 * 60 * keys.length);
  {
    const play = cat(77);
    const pad = makePad();
    for (let f = 0; f < 600 * 60; f++) {
      play(pad, f / 60);
      for (let k = 0; k < keys.length; k++) recording[f * keys.length + k] = pad[keys[k]];
    }
  }
  const playBack = (s, pad, frames, from = 0) => {
    for (let f = from; f < from + frames; f++) {
      const row = (f % (600 * 60)) * keys.length;
      for (let k = 0; k < keys.length; k++) pad[keys[k]] = recording[row + k];
      for (let j = 0; j < 4; j++) s.step(pad);
    }
  };

  test('p.22 a step costs far less than 0.1 milliseconds', (t) => {
    for (const place of PLACES) {
      const s = new Skier();
      s.on = () => {};
      s.goTo(place);
      const pad = makePad();
      playBack(s, pad, 3000);
      const start = performance.now();
      playBack(s, pad, 15000, 3000);
      const each = (performance.now() - start) / 60000;
      t.diagnostic(`${place}: ${round(each * 1000, 1)} microseconds a step, ${round(each * 4, 3)} ms a frame`);
      under(each, 0.03, `${place}: milliseconds a step`);
    }
  });

  test('p.22 make nothing new while skiing: no growth in ten minutes, and little for the browser to clean up', (t) => {
    v8.setFlagsFromString('--expose_gc');
    const gc = vm.runInNewContext('gc');
    for (const place of PLACES) {
      const s = new Skier();
      s.on = () => {};
      s.goTo(place);
      const pad = makePad();
      playBack(s, pad, 9000);
      gc();
      const before = process.memoryUsage().heapUsed;
      playBack(s, pad, 2400, 9000); // 40 seconds, short enough that nobody cleans up in between
      const litter = (process.memoryUsage().heapUsed - before) / 9600;
      playBack(s, pad, 36000, 11400);
      gc();
      const growth = process.memoryUsage().heapUsed - before;
      const [each, more] = [(litter * HZ) / 1024, growth / 1024];
      t.diagnostic(`${place}: ${round(each, 0)} KB of garbage a second, ${round(more, 0)} KB more after ten minutes`);
      // The engine boxes a few numbers whatever you do. Under 1 MB a second it tidies up in passing.
      under(each, 1024, `${place}: KB of garbage a second`);
      under(growth, 200 * 1024, `${place}: bytes of growth in ten minutes`);
    }
  });

  test('p.73 ten minutes of straight airs, lap after lap, and a few more at the other limits', (t) => {
    const rows = [];
    for (const place of PLACES) {
      for (const limit of LIMITS) {
        const minutes = limit === 'real' ? 10 : 3;
        const hands = dice(limit.length + place.length);
        const laps = [];
        let phase = 'in';
        let since = 0;
        let off = NaN;
        let late = 0;
        const start = rolling(place);
        const { lip } = runIn(place, start, { help: 'cruise' });
        const r = ride({
          place,
          limit,
          help: 'cruise',
          seconds: minutes * 60,
          setup: (s) => startAt(s, start),
          player: (pad, now, s) => {
            since += 1 / HZ;
            if (phase === 'in' && since > 0.3 && since < lip + late) pad.lt = pad.rt = 1;
            if (phase === 'out' && since > 0.8 && since < 0.9) pad.back = 1;
          },
          watch: (s, now, told) => {
            if (phase === 'in' && s.mode === AIR && Number.isNaN(off)) off = now;
            if (phase === 'in' && off > 0 && s.mode !== AIR && now - off > 0.3) {
              laps.push(now - off);
              phase = 'out';
              since = 0;
            }
            if (phase === 'out' && told.at(-1)?.type === 'clear') {
              phase = 'in';
              since = 0;
              off = NaN;
              late = hands.bell(0, 0.05);
            }
          },
        });
        const [least, most] = [Math.min(...laps), Math.max(...laps)];
        const crashes = r.heard('fall').length;
        rows.push(`${place} ${limit}, ${minutes} minutes: ${laps.length} jumps, ${round(least)} to ${round(most)} s of air`);
        assert.equal(crashes, 0, `${place} ${limit}: a straight air on Cruise crashed: ${r.s.why}`);
        over(laps.length / minutes, 6, `${place} ${limit}: jumps a minute`);
      }
    }
    for (const row of rows) t.diagnostic(row);
  });
});
