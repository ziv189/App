// Where the two skis are. On the ground each one lies on its own piece of snow, bends to follow it,
// and is only ever lifted, never pushed in (p.20: "One height for everything", so skis don't sink or
// float). In the air they hang where the legs put them.

import { rideableAt, snowAt } from './here.js';
import { addScaled, clamp, copy, dot, mix, ramp, scale, set, share, turn, vec } from '../../sim/vec.js';
import { aim, along, between, copyFrame, makeFrame, seen, stand, step } from './frame.js';
import { AT } from './poses.js';
import { SIZE } from './skeleton.js';
import { drag, makeWeight } from './springs.js';
import { layOnSteel } from './steel.js';

const HALF = 0.05; // half the width of a ski
const HEEL = 0.045; // the ankle sits this far behind the middle of the boot
const FEEL = [0.24, 0.48, 0.72]; // meters from the boot where the snow is felt

export function makeFoot(side) {
  return {
    side, // -1 left, 1 right
    ski: makeFrame(),
    at: vec(), // under the ankle, at the bottom of the ski
    ankle: vec(),
    tip: 0, tail: 0, // how far each end is bent up, radians
    roll: 0,
    splay: 0.01, up: 0.01, // how far the knee above it leans out to the right, and is held off the snow
    points: vec(0, 0, -1), knows: false, // which way the knee above it pointed in the last picture
    weight: makeWeight(), // the boot when nobody controls it any more
    was: vec(), left: vec(), // where it was in the last picture, and how far it still is from where it should be after a step onto a rail
  };
}

/**
 * Physics counts 0.92 m from the skis to the middle of the weight as standing, which is a body with
 * straight legs. Standing a little lower keeps the knees soft; folded up there is nothing to spare.
 */
export const softer = (leg) => 0.05 - 0.14 * Math.max(0, 0.92 - leg);

// ------------------------------------------------------------------------------------ on the snow

const _gap = new Float64Array(3);
const _h = vec();
const _across = vec();
const _snow = makeFrame();

/**
 * Bend one half of a ski to the snow. Returns how high that half has to be lifted on top of that.
 * Sand gives: there the ends dig in a little instead of holding the whole ski up over a hollow.
 */
function follow(foot, sign, n, sand) {
  const { at, ski } = foot;
  const h = ski.a;
  let bend = -1;
  for (let i = 0; i < 3; i++) {
    const t = sign * FEEL[i];
    const gap = (rideableAt(at.x + h.x * t, at.z + h.z * t) - at.y - h.y * t) * n.y;
    _gap[i] = gap;
    const k = (2 * gap) / (t * t);
    if (k > bend) bend = k;
  }
  // A ski gives way easily, but it doesn't fold up, and hanging over an edge it only droops a little.
  bend = clamp(bend, -0.05, sand ? 0.3 : 0.17);
  let most = 0;
  for (let i = 0; i < 3; i++) most = Math.max(most, _gap[i] - 0.5 * bend * FEEL[i] * FEEL[i]);
  if (sign > 0) foot.tip = bend * 0.6;
  else foot.tail = bend * 0.6;
  return sand ? Math.max(0, most - 0.04) : most;
}

/**
 * Lay a ski on the snow, `out` and `ahead` of its usual place, tipped right by `roll`. The whole stance is
 * turned left by `skew`, and then this ski by another `yaw`. `press` stands it up on its tip, in radians, or if it
 * is negative on its tail, which bends until the end of it lies flat.
 */
function layOnSnow(foot, s, out, ahead, skew, yaw, roll, up, press) {
  const { at, ski, side } = foot;
  const n = s.n;
  copy(_h, s.f);
  copy(_across, s.r);
  if (skew !== 0) {
    turn(_h, n, skew);
    turn(_across, n, skew);
  }
  copy(at, s.base);
  addScaled(at, _across, side * (SIZE.footHalf + out));
  if (yaw !== 0) turn(_h, n, yaw);
  addScaled(at, _h, ahead - HEEL);
  at.y = rideableAt(at.x, at.z);
  stand(ski, n, _h);
  const lift = Math.max(follow(foot, 1, n, s.sand), follow(foot, -1, n, s.sand));
  // On its edge the ski stands on that edge, a finger deep in the snow. `up` picks the whole ski up.
  let stood = SIZE.tip * 0.92 * Math.sin(press);
  if (press < 0) {
    foot.tail = Math.max(foot.tail, -0.8 * press);
    stood = -0.376 * press; // measured in the long tail press of a later clip
  }
  addScaled(at, n, lift + (HALF - 0.01) * Math.abs(Math.sin(roll)) + up + stood);
  copyFrame(_snow, ski);
  aim(ski, _snow, 0, up * 1.2 - press, roll);
  foot.roll = roll;
}

// ------------------------------------------------------------------------------------- in the air

const ENDS = [-0.8, -0.4, 0, 0.45, 0.86];
const TURNUP = [0.045, 0, 0, 0, 0.055];

/** Nothing goes through the ground, whatever the pose says. */
function keepAbove(foot, bare) {
  const { at, ski } = foot;
  const long = bare ? 0.24 : 1; // a boot without its ski is much shorter
  if (at.y - snowAt(at.x, at.z) > 1.3) return;
  let most = 0;
  for (let i = 0; i < 5; i++) {
    const t = ENDS[i] * long;
    const x = at.x + ski.a.x * t + ski.u.x * TURNUP[i];
    const z = at.z + ski.a.z * t + ski.u.z * TURNUP[i];
    const under = snowAt(x, z) - (at.y + ski.a.y * t + ski.u.y * TURNUP[i]);
    if (under > most) most = under;
  }
  at.y += most;
}

const _up = vec();
const _rel = vec();
const _flat = makeFrame();
const _side = makeFrame();

/** Nobody is steering these any more: the boots fall, lag behind the tumbling and end up flat on the snow. */
function letDrop(foot, b, s, dt) {
  const wild = ramp(Math.abs(b.m.flip) + Math.abs(b.m.spin), 1.5, 6);
  const w = drag(foot.weight, foot.at, mix(4.2, 11, wild), 0.4, 1, 0.3, dt);
  const ground = snowAt(w.x, w.z) + 0.02;
  if (w.y < ground) {
    w.y = ground;
    if (w.vy < 0) w.vy *= -0.2;
  }
  copy(foot.at, w);
  const down = (1 - ramp(foot.at.y - ground, 0.02, 0.3)) * (1 - 0.7 * wild);
  if (down > 0) {
    set(_up, s.n.x, s.n.y, s.n.z);
    // Lying on its side is fine for a ski too: only take out what sticks into the air.
    stand(_flat, _up, foot.ski.a);
    copyFrame(_side, foot.ski);
    between(foot.ski, _side, _flat, down * 0.8);
  }
}

/** A leg only folds so far: in a tumble the boot stays in front of the body, below the hips, on its own side. */
function foldRight(foot, b) {
  const { r, u, a } = b.body;
  const { at, side } = foot;
  const { weight } = b.at;
  set(_rel, at.x - weight.x, at.y - weight.y, at.z - weight.z);
  const high = Math.max(0, dot(_rel, u) + 0.42);
  const back = Math.max(0, -0.05 - dot(_rel, a));
  const across = Math.max(0, 0.08 - side * dot(_rel, r));
  addScaled(at, u, -high);
  addScaled(at, a, back);
  addScaled(at, r, side * across);
}

// ------------------------------------------------------------------------------------- both of them

const TIPS = 0.17; // radians that the skis tip over a rail with somebody who is about to fall off it
/** How far one end of the skis is off the snow, in radians: + up on the tips, - on the tails. In a press it breathes. */
function onEnd(s, m) {
  if (s.butter !== 0 && s.sand) return clamp(0.45 + 0.6 * m.back, 0.2, 0.7) * ramp(s.buttered, 0, 0.2);
  const lay = Math.min(m.combL, m.combR) * ramp(m.landed, 0.25, 0.7);
  return (0.3 + 0.02 * m.sways) * Math.max(0, s.pressing) - Math.max(0.36 * lay, (0.49 + 0.045 * m.sways) * Math.max(0, -s.pressing));
}

const _air = vec();
const _from = makeFrame();
const _to = makeFrame();

/** `b` is the whole body (pose.js), `s` the moment. */
export function placeSkis(b, s, dt) {
  const { x, m, leg: far, feet } = b;
  const rail = s.mode === 3;
  const air = s.mode !== 0 && !rail;
  // How far under the weight the skis hang.
  let want = s.leg - softer(s.leg) * b.near - x[AT.sink];
  if (s.mode === 1) {
    // Long means long: straight knees after a pop, and nearly so until they come up by themselves.
    const pop = m.popSize * (1 - ramp(m.pop, 0.2, 0.5));
    want = mix(want + 0.04 * (1 - s.tuck) * (1 - b.near), 1.0, pop);
    want -= m.fold * 0.31 + 0.04 * s.tuck;
    // "Stretch, fold, stretch" (p.12): going over and not small, the legs are as long as they get.
    want = mix(want, 1.0, ramp(Math.abs(m.flip), 0.9, 2.4) * (1 - s.tuck) * (1 - b.near));
    want = mix(want, 0.6, m.folds) - 0.15 * m.waits;
    want = mix(want, b.deep, b.deepK);
    if (s.hand !== 0) want = mix(mix(mix(0.9, 0.62, ramp(s.airTime, 0.01, 0.18)), 0.5, ramp(s.airTime, 0.3, 0.56)), 0.72, ramp(s.airTime, 0.62, 0.78));
  } else if (s.mode === 2) want = 0.55 + 0.1 * Math.sin(m.clock * 6.1);
  if (air) {
    // A leg is a spring too: it takes a tenth of a second to get long, less if it was let go on purpose.
    const quick = m.pop < 0.3 && s.hand === 0 ? 34 : 19;
    const e = Math.exp(-quick * dt);
    const off = far.down - want;
    const go = far.speed + quick * off;
    far.down = want + (off + go * dt) * e;
    far.speed = (far.speed - quick * go * dt) * e;
  } else {
    far.down = want;
    far.speed = 0;
  }
  if (!air && far.contact < 1) far.contact = Math.min(1, far.contact + dt / (rail ? 0.05 : 0.085)); // steel is there at once
  const c = air ? 0 : far.contact * far.contact * (3 - 2 * far.contact);
  const pc = Math.cos(m.pre);
  const ps = Math.sin(m.pre);

  for (let i = 0; i < 2; i++) {
    const foot = feet[i];
    const side = foot.side;
    const out = x[AT.footX[i]] + side * x[AT.side];
    const ahead = x[AT.footZ[i]];
    const yaw = -side * x[AT.toe[i]];
    if (c < 1) {
      copy(foot.at, b.at.weight);
      // Turned across for a rail before the body is: then the boots come round with them.
      const apart = side * (SIZE.footHalf + out);
      const front = ahead - HEEL;
      step(foot.at, b.body, apart * pc - front * ps, x[AT.footY[i]] - far.down, front * pc + apart * ps - x[AT.shift]);
      foot.roll = side * x[AT.edge[i]];
      aim(foot.ski, b.body, x[AT.skew] + yaw + m.pre, x[AT.tip[i]], foot.roll);
      foot.tip += (0.02 - foot.tip) * share(dt, 0.05);
      foot.tail += (0.015 - foot.tail) * share(dt, 0.05);
      if (s.mode === 2) {
        letDrop(foot, b, s, dt);
        foldRight(foot, b);
      }
    }
    if (c > 0) {
      copy(_air, foot.at);
      copyFrame(_from, foot.ski);
      if (rail) layOnSteel(foot, s, out, ahead, x[AT.skew] + m.pre, yaw, m.hop + Math.max(0, x[AT.footY[i]]), s.railTip * TIPS, m.first, onEnd(s, m));
      const way = s.switched ? -1 : 1;
      const edge = (i === 0 ? s.edgeL : s.edgeR) * way;
      // Wedge: tips together, tails apart. Splits: feet drifting away from each other.
      const wide = out + 0.2 * s.plow + 0.36 * s.spread * s.spread + 0.1 * s.spread;
      if (!rail) layOnSnow(foot, s, wide, ahead, x[AT.skew], yaw - side * (-0.384 * s.plow + 0.16 * s.spread), edge * 0.92 + side * x[AT.edge[i]], Math.max(0, x[AT.footY[i]] - 0.004), onEnd(s, m));
      if (c < 1) {
        set(foot.at, mix(_air.x, foot.at.x, c), mix(_air.y, foot.at.y, c), mix(_air.z, foot.at.z, c));
        copyFrame(_to, foot.ski);
        between(foot.ski, _from, _to, c);
      }
    }
    if (c < 1) keepAbove(foot, b.gear.skis[i].off);
    stepOver(foot, s, m.stepped, dt);
    if (s.mode !== 2) {
      foot.weight.fresh = true;
      foot.up = 0;
    }
    placeAnkle(foot);
  }
}

/** From the snow onto a rail the feet take a step up, and that takes a moment. */
function stepOver(foot, s, now, dt) {
  const { at, was, left } = foot;
  if (now) set(left, was.x + s.v.x * dt - at.x, was.y + s.v.y * dt - at.y, was.z + s.v.z * dt - at.z);
  if (left.x !== 0 || left.y !== 0 || left.z !== 0) {
    if (Math.abs(left.x) + Math.abs(left.y) + Math.abs(left.z) < 1e-3) set(left, 0, 0, 0);
    addScaled(at, left, 1);
    scale(left, Math.exp(-dt * 20));
  }
  copy(was, at);
}

export function placeAnkle(foot) {
  along(foot.ankle, foot.ski, 0, SIZE.ankle, 0);
  foot.ankle.x += foot.at.x;
  foot.ankle.y += foot.at.y;
  foot.ankle.z += foot.at.z;
}

export function moveFoot(foot, x, y, z) {
  foot.at.x += x;
  foot.at.y += y;
  foot.at.z += z;
  foot.ankle.x += x;
  foot.ankle.y += y;
  foot.ankle.z += z;
}

const _look = { left: 0, up: 0 };

/** How far under the middle of the weight a ski is, measured along the body. */
function hangs(b, foot) {
  const { u } = b.body;
  const { weight } = b.at;
  return (weight.x - foot.at.x) * u.x + (weight.y - foot.at.y) * u.y + (weight.z - foot.at.z) * u.z;
}

/** The moment the skis leave the snow, the springs of the legs take over from where the skis are. */
export function leaveSnow(b) {
  const { x, v, body, at } = b;
  b.leg.down = (hangs(b, b.feet[0]) + hangs(b, b.feet[1])) / 2;
  for (let i = 0; i < 2; i++) {
    const foot = b.feet[i];
    const side = foot.side;
    seen(_look, body, foot.ski.a);
    set(_rel, foot.at.x - at.weight.x, foot.at.y - at.weight.y, foot.at.z - at.weight.z);
    x[AT.footX[i]] = side * dot(_rel, body.r) - SIZE.footHalf;
    x[AT.footZ[i]] = dot(_rel, body.a) + HEEL + x[AT.shift];
    x[AT.footY[i]] = b.leg.down - hangs(b, foot);
    x[AT.tip[i]] = _look.up;
    x[AT.toe[i]] = -side * _look.left;
    aim(_flat, body, _look.left, _look.up, 0);
    x[AT.edge[i]] = side * Math.atan2(dot(foot.ski.u, _flat.r), dot(foot.ski.u, _flat.u));
    for (let j = AT.footX[i]; j <= AT.knee[i]; j++) v[j] = 0;
  }
  x[AT.skew] = x[AT.side] = v[AT.skew] = v[AT.side] = 0;
  b.m.pre = b.m.twists = 0; // however far they were turned ahead of the body, it is in `toe` now
}
