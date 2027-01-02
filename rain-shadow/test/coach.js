// The coach: puts a skier somewhere, tells them what to do with their hands, and writes down what
// happened. Every test file uses it. The expected numbers were taken from the bible before anyone
// looked at how the skiing works, and the page is in every test's name (p.NN).
//
// A red test means the game and the bible disagree. Fix the skiing or ask Ziv, never bend the test.
//
// Run all:       npm test
// Run one part:  node --test --test-name-pattern=grab test/*.test.js
// The lines that start with an "i" in the output are the measured numbers.

import assert from 'node:assert/strict';
import { makePad } from '../src/sim/hands.js';
import { Skier } from '../src/sim/skier.js';
import { height, POUR, SHIFT } from '../src/sim/world.js';

export const HZ = 240; // p.22 and p.74: physics runs at 240 steps a second
export const G = 9.81; // p.46
export const DEG = 180 / Math.PI;
export const KMH = 3.6;
export const GROUND = 0;
export const AIR = 1;
export const DOWN = 2;
export const PLACES = ['pour', 'shift'];
export const LIMITS = ['real', 'pushed', 'unreal'];
export const HELPS = ['cruise', 'session', 'feet'];
export const LIMIT = { // p.46, the table "Three physics limits"
  real: { pop: 1.5, spin: 760, save: 15 },
  pushed: { pop: 3, spin: 850, save: 25 },
  unreal: { pop: 5.5, spin: 950, save: 35 },
};
export const BUTTONS = ['lx', 'ly', 'rx', 'ry', 'lt', 'rt', 'lb', 'rb', 'push', 'bail', 'drop', 'back'];
export const LANDING_HELP = { cruise: 25, session: 10, feet: 0 }; // p.45, the table "Control help"

// ---------------------------------------------------------------- small maths

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a) => Math.hypot(a.x, a.y, a.z);
export const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export const list = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
export const round = (v, n = 2) => +v.toFixed(n);

/** Where a direction of the body (right, up, back) points in the world. */
export function turnBy(q, x, y, z) {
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
export function turned(a, b) {
  const w = b.w * a.w + b.x * a.x + b.y * a.y + b.z * a.z;
  const x = -b.w * a.x + b.x * a.w - b.y * a.z + b.z * a.y;
  const y = -b.w * a.y + b.y * a.w - b.z * a.x + b.x * a.z;
  const z = -b.w * a.z + b.z * a.w - b.x * a.y + b.y * a.x;
  const size = Math.hypot(x, y, z);
  const angle = size < 1e-12 ? 0 : (2 * Math.atan2(size, Math.abs(w)) * DEG * Math.sign(w || 1)) / size;
  return { x: x * angle, y: y * angle, z: z * angle };
}

/** The ground's normal, from the shape of the ground alone. */
export function normalAt(x, z, h = 0.05) {
  const n = { x: height(x - h, z) - height(x + h, z), y: 2 * h, z: height(x, z - h) - height(x, z + h) };
  const l = len(n);
  return { x: n.x / l, y: n.y / l, z: n.z / l };
}

/** How crooked the skis are to the way you travel. yaw: + is turned left. tilt: + is tips up. Degrees. */
export function crooked(s) {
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
export const fromClean = (yaw, every = 180) => yaw - every * Math.round(yaw / every);

/** A dice that always rolls the same numbers, so a red test stays red. */
export function dice(seed) {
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
export function ride({ place = 'pour', help = 'session', limit = 'real', seconds = 10, setup, player, watch, until }) {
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
export function startAt(s, { x, z = s.marker.z, speed = 0, way = [-1, 0], switched = false }) {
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

export const runs = new Map();

/**
 * How you get to the lip: push once, crouch for the last two seconds. lip is when the skis cross it if
 * nobody ever lets go. Everything a player does is timed from there. `from` starts you somewhere else.
 */
export function runIn(place, from, hands = {}) {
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
export const lipTime = (place) => runIn(place).lip;

export const starts = new Map();

/** The usual run-in, picked up some seconds before the lip: what a player keeps on a rolling marker. */
export function rolling(place, before = 2.4) {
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

export const names = new Map(); // every trick name the game said in this file, with one flight that earned it
export const reasons = new Map(); // and every reason it gave for a crash

/**
 * One hit, told the way a coach would. Times are seconds from the lip.
 * letGo: when the triggers open (+ late). wind: seconds of wind-up before the lip, + is left, - is right.
 * lean: [x, y] of both sticks for the last leanFor seconds. air(pad, airTime, s): what you do up there.
 * close: start from a rolling marker 1.6 seconds before the lip, like anybody who is practising a trick.
 * flat: there is no lip here, hop off the level ground after 0.6 seconds.
 */
export function hit(o = {}) {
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
export const tuck = (a, b, size = 0.8) => (pad, t) => {
  if (t > a && t < b) pad.lt = pad.rt = size;
};

/** The first of these flights that is ridden away from, or null. */
export function firstLanded(plans, wanted = () => true) {
  for (const plan of plans) {
    const r = hit(plan);
    if (!r.fell && r.name && wanted(r)) return r;
  }
  return null;
}

export const near = (value, wanted, slack, what) => assert.ok(
  Math.abs(value - wanted) <= slack,
  `${what}: the bible says ${wanted}, the game gives ${round(value, 3)} (allowed ± ${slack})`,
);
export const under = (value, most, what) => assert.ok(value <= most, `${what}: ${round(value, 3)} is more than ${most}`);
export const over = (value, least, what) => assert.ok(value >= least, `${what}: ${round(value, 3)} is less than ${least}`);

/** p.68 and p.58: no reason and no name anybody heard on the way is broken. For the end of a test file. */
export function checkWords(t) {
  t.diagnostic(`${reasons.size} reasons and ${names.size} names heard`);
  for (const why of reasons.keys()) {
    assert.ok(why && !why.includes('\n') && why.length <= 90, `"${why}"`);
    assert.doesNotMatch(why, /NaN|undefined|null|Infinity|\[object/, why);
    for (const [, n] of why.matchAll(/(\d+) degrees/g)) {
      under(+n, 180, `degrees in "${why}"`);
      over(+n, 1, `degrees in "${why}"`);
    }
  }
  // p.58: takeoff, direction, flips, axis, degrees, grab.
  const word = '(double|triple|quad|quint|sextuple|septuple|octuple|\\d+x)';
  const takeoff = '((brink|nose|tail) butter |elbow plant )?';
  const axis = '(cork|bio|misty|rodeo|flatspin|front flip|back flip|lincoln loop)';
  const order = new RegExp(`^(switch )?${takeoff}((left|right) )?(${word} )?(${axis})?( ?\\d+)?.*$`, 'i');
  const spin = new RegExp(`^(switch )?${takeoff}(left|right) (${word} )?((cork|bio|misty|rodeo|flatspin) )?\\d+( .+)?$`, 'i');
  for (const name of names.keys()) {
    assert.doesNotMatch(name, /NaN|undefined|null|Infinity|\[object|\n| {2}/, name);
    assert.match(name, order, name);
    if (/\d{3}/.test(name)) assert.match(name, spin, `"${name}" is not takeoff, direction, flips, axis, degrees, grab`);
  }
}
