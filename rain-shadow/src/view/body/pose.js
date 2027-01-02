// Puts the skier together for one picture. The order matters:
//
//   layers.js   what the body wants to do right now        memory.js  what just happened to it
//   springs     take it there, nothing snaps               feet.js    skis on the snow or in the air
//   balance.js  hips where the weight balances, knees      hands.js   on a ski, in the snow, on a pole
//   cloth.js    hem, hood, pant legs and poles come late   gear.js    skis that came off in a fall
//   bones.js    the result, as matrices
//
// No three.js in here, so all of it can be checked without a browser. Nothing is made after makePose().

import { clamp, copy, ramp, set, turn, vec } from '../../sim/vec.js';
import { dressArm, makeArm, restPole } from './arms.js';
import {
  balance, bendLeg, fitFeet, keepOut, kneesRound, kneesUp, placeTrunk, placeWeight, pointKnees,
} from './balance.js';
import { writeBones } from './bones.js';
import { clearCloth, makeCloth, moveChain, moveHem, moveHood, movePole, plantPole } from './cloth.js';
import { leaveSnow, makeFoot, placeSkis } from './feet.js';
import { fromQuat, makeFrame } from './frame.js';
import { dropGear, makeGear, packGear } from './gear.js';
import { bendDown, emptyHands, grabSkis, makeHands, placeHands, takeHold } from './hands.js';
import { fallen, inAir, onGround } from './layers.js';
import { nearRail, onRail } from './onrail.js';
import { standAt } from './here.js';
import { makeLimb } from './limbs.js';
import { lookAhead } from './look.js';
import { forget, makeMemory, remember } from './memory.js';
import { AT, COUNT, NAMES } from './poses.js';
import { BONES, SIZE } from './skeleton.js';
import { findSteel } from './steel.js';

// How quickly each part goes where it wants (radians a second), and how much it overshoots.
const TRUNK = 0, ARM = 1, LEG = 2, HEAD = 3;
const GROUP = NAMES.map((name) => {
  if (/^(swing|out|bend|turn|wrist)[LR]$/.test(name)) return ARM;
  if (/^(foot[XYZ]|toe|tip|edge|knee)[LR]$|^(skew|side)$/.test(name)) return LEG;
  return /^(nod|look|tilt)$/.test(name) ? HEAD : TRUNK;
});
const SPEED = Float64Array.from(GROUP, (g) => [12, 11, 14, 9][g]);
const DAMP = Float64Array.from(GROUP, (g) => [0.7, 0.62, 0.8, 0.9][g]);
// The two arms are never quite in time.
SPEED[AT.swing[1]] = 9.8;
SPEED[AT.out[1]] = 12.2;
SPEED[AT.bend[0]] = 9.6;

export function makePose() {
  /** The whole body. Every file in this folder works on this one object. */
  const b = {
    m: makeMemory(),
    wish: new Float64Array(COUNT), // where the layers want each number of the pose
    x: new Float64Array(COUNT), v: new Float64Array(COUNT), // where the springs have got to
    quick: new Float64Array([1, 1, 1, 1]), // hurry, per group
    body: makeFrame(), // how physics has turned the skier
    at: { weight: vec(), hips: vec(), back: vec(), neck: vec(), nape: vec(), head: vec() },
    f: { hips: makeFrame(), chest: makeFrame(), swing: makeFrame(), neck: makeFrame(), head: makeFrame() },
    feet: [makeFoot(-1), makeFoot(1)],
    legs: [makeLimb(SIZE.thigh, SIZE.shin, 140), makeLimb(SIZE.thigh, SIZE.shin, 140)],
    hipJoint: [vec(), vec()],
    arms: [makeArm(-1), makeArm(1)],
    hands: makeHands(),
    gear: makeGear(),
    cloth: makeCloth(),
    drift: vec(), // what a take-off left over: physics moved, the picture catches up
    hipsFrom: vec(0.001, 0.05, -0.05), // the hips seen from the middle of the weight, last time
    leg: { down: 0.87, speed: 0.1, contact: 1 }, // weight to skis, and 1 when they lie flat on the snow
    lift: { by: 0.5 }, // how far a fall was lifted to stay on top of the snow
    near: 0.5, deep: 0.5, deepK: 0.5, // close to the ground; how small a grab makes you, and how much
    bones: new Float64Array(BONES.length * 16),
    origin: vec(),
    update,
  };
  b.lift.by = b.near = b.deepK = 0;

  function springs(dt) {
    const { x, v, wish, quick } = b;
    for (let i = 0; i < COUNT; i++) {
      const z = DAMP[i];
      const w = SPEED[i] * quick[GROUP[i]];
      const k = z * w;
      const o = w * Math.sqrt(1 - z * z);
      const y = x[i] - wish[i];
      const u = v[i];
      const e = Math.exp(-k * dt);
      const c = Math.cos(o * dt) * e;
      const n = (Math.sin(o * dt) * e) / o;
      x[i] = wish[i] + y * c + (u + k * y) * n;
      v[i] = u * c - (k * u + w * w * y) * n;
    }
  }

  function update(s, dt) {
    const { m, body, wish, quick } = b;
    standAt(s);
    findSteel(s);
    fromQuat(body, s.q);
    whirl(body, s, m);
    const fresh = s.cuts !== m.cuts;
    if (fresh) forget(m, s);
    const step = fresh ? 0 : dt;
    remember(m, s, body, step);
    if (s.mode === 0) onGround(wish, s, m);
    else if (s.mode === 1) {
      inAir(wish, s, m);
      nearRail(wish, s, m);
    }
    else if (s.mode === 3) onRail(wish, s, m);
    else fallen(wish, s, m);
    lookAhead(b, s);
    takeHold(b, s, step);
    if (s.mode === 0) {
      bendDown(b, s, step);
      // Knees in the chest is as low as anybody sits.
      wish[AT.sink] = Math.min(wish[AT.sink], Math.max(0, s.leg - 0.47 + 0.15 * Math.min(m.combL, m.combR) + 0.25 * Math.max(m.sit, m.low * m.seat, Math.abs(m.combL - m.combR)))); // but in a layback you sit, and in a squat
    }

    if (fresh) start(b);
    else {
      if (m.touched) touchDown(b);
      if (m.left) leaveSnow(b);
      const pop = 1 - ramp(m.pop, 0.1, 0.4);
      const hit = 1 - ramp(m.landed, 0.05, 0.4);
      const whip = 1 - ramp(m.whip, 0.25, 0.5);
      const push = 1 - ramp(m.push, 0.3, 0.6);
      const comb = Math.max(m.combL, m.combR);
      const fall = s.mode === 2 ? 0.5 : s.kick !== 0 || s.hand !== 0 ? 0.9 : 0;
      quick[TRUNK] = 1 + 0.9 * pop + 0.35 * hit + 0.9 * whip + 0.7 * push + 0.5 * comb + fall;
      quick[ARM] = 1 + 0.55 * pop + 0.35 * hit + 0.9 * whip + 1.1 * push + fall;
      quick[LEG] = 1 + 0.5 * pop + 0.6 * hit + fall;
      quick[HEAD] = 1 + fall + 0.8 * m.finds;
      if (s.mode === 3) {
        // Steel gives you no time. And while the chest goes down, the head stays where it is.
        quick[TRUNK] += 0.25;
        quick[ARM] += 0.2;
        quick[LEG] += 0.35;
        quick[HEAD] += 0.7;
      }
      springs(step);
    }

    placeWeight(b, s, step, fresh);
    placeSkis(b, s, step);
    placeTrunk(b);
    pointKnees(b, step, fresh);
    balance(b);
    if (s.mode !== 0 && s.mode !== 3) {
      keepOut(b, s, step);
      fitFeet(b);
      grabSkis(b);
    }
    bendLeg(b, 0);
    bendLeg(b, 1);
    if (s.mode === 2) {
      kneesUp(b, step);
      dropGear(b, s, step);
    }
    kneesRound(b, step);
    placeHands(b, s, step, fresh);
    dragAlong(b, s, step);
    writeBones(b, s, step);
  }

  return b;
}

const WHIRL = (75 * Math.PI) / 180;

/**
 * In a cork the chest goes first and the legs whip round after it, a fifth of a turn in the first tenths of a second
 * (five of the later clips). Physics knows nothing of it and doesn't have to: it takes the next second to catch up.
 */
function whirl(body, s, m) {
  if (s.mode !== 1 || m.dive === 0) return;
  const t = s.airTime;
  const by = m.whipDir * m.dive * WHIRL * ramp(t, -0.02, 0.19) * (1 - ramp(t, 0.35, 0.65 * m.air));
  if (by === 0) return;
  turn(body.r, body.u, by);
  turn(body.a, body.u, by);
}

/** Put somewhere else: stand there as if nothing had happened. */
function start(b) {
  b.x.set(b.wish);
  b.v.fill(0);
  set(b.drift, 0, 0, 0);
  b.leg.contact = 1;
  b.lift.by = 0;
  clearCloth(b.cloth);
  emptyHands(b);
  packGear(b.gear);
}

/** Touchdown: arms and chest carry on downward. The legs' share comes from the physics. */
function touchDown(b) {
  const { v, m } = b;
  b.leg.contact = 0;
  const hit = Math.min(1.2, m.hit);
  v[AT.pitch] += 1.3 * hit;
  v[AT.hipPitch] += 0.6 * hit;
  v[AT.nod] += 1.6 * hit;
  for (let i = 0; i < 2; i++) {
    v[AT.out[i]] -= (3.4 + 0.8 * i) * hit;
    v[AT.swing[i]] -= (2.6 + 1.4 * (1 - i)) * hit;
    v[AT.bend[i]] += 2.2 * hit;
  }
}

const _thigh = vec();

/** Everything that hangs on the skier and arrives a moment later. */
function dragAlong(b, s, dt) {
  const { cloth, f, at, legs, hipJoint, arms, x, m } = b;
  let lifted = 0; // the higher knee, in radians from hanging down
  for (let i = 0; i < 2; i++) {
    const h = hipJoint[i];
    const k = legs[i].mid;
    set(_thigh, k.x - h.x, k.y - h.y, k.z - h.z);
    const { a, u } = f.hips;
    const ahead = _thigh.x * a.x + _thigh.y * a.y + _thigh.z * a.z;
    const down = -(_thigh.x * u.x + _thigh.y * u.y + _thigh.z * u.z);
    lifted = Math.max(lifted, Math.atan2(ahead, down));
  }
  moveHem(cloth, f.hips, at.hips, clamp(lifted, 0, 2), s.speed, m.clock, dt);
  moveHood(cloth.hood, f.chest, at.neck, dt);
  moveChain(cloth.chain, f.chest, at.neck, dt);
  for (let i = 0; i < 2; i++) {
    const arm = arms[i];
    const plant = b.hands.plants[i];
    restPole(arm, x[AT.wrist[i]]);
    if (plant.on) plantPole(cloth.poles[i], arm.fist, plant, s.v);
    else movePole(cloth.poles[i], arm.fist, arm.rest, 14, dt);
    dressArm(arm, cloth.poles[i].dir);
  }
}
