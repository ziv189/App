// The things that come along a moment later: the hem of the jersey, the pant legs, the hood, the chain and the
// poles (p.13: "Cloth flaps at the speed you are going"). Each is a small weight on a spring. It is
// not cloth, but it keeps the clothes loose, and loose clothes are what makes a body out of a doll.

import * as W from '../../sim/world.js';
import { addScaled, clamp, copy, cross, dot, length, ramp, scale, set, tilt, vec } from '../../sim/vec.js';
import { aim, along, makeFrame, stand, step } from './frame.js';
import { drag, makeWeight } from './springs.js';
import { SIZE } from './skeleton.js';

const HEM = 0.24; // from the belt to the hem
// front, back, left, right: where the flap hangs from, in the arrows of the hips
const HINGES = [
  { x: 0, a: 0.13 },
  { x: 0, a: -0.13 },
  { x: -0.2, a: 0 },
  { x: 0.2, a: 0 },
];
const BELT = 0.09;
const FLICK = 21; // radians a second: how fast a wrist can turn a pole

export function makeCloth() {
  return {
    flaps: HINGES.map((at) => ({ hang: at, at: vec(), frame: makeFrame(), weight: makeWeight() })),
    cuffs: [0, 1].map(() => ({ at: vec(), frame: makeFrame(), weight: makeWeight() })),
    poles: [0, 1].map(() => ({ dir: vec(0, -1, 0), tip: vec(), weight: makeWeight() })),
    hood: { move: vec(), weight: makeWeight() },
    chain: { at: vec(), frame: makeFrame(), weight: makeWeight() },
  };
}

export function clearCloth(c) {
  for (let i = 0; i < 4; i++) c.flaps[i].weight.fresh = true;
  for (let i = 0; i < 2; i++) c.cuffs[i].weight.fresh = c.poles[i].weight.fresh = true;
  c.hood.weight.fresh = c.chain.weight.fresh = true;
}

const _rest = vec();
const _way = vec();
const _up = vec();

/** The four flaps of the hem. `thigh` is how far the higher knee is lifted, in radians from hanging. */
export function moveHem(c, hips, middle, thighs, speed, clock, dt) {
  const flap = ramp(speed, 5, 22);
  for (let i = 0; i < 4; i++) {
    const f = c.flaps[i];
    copy(f.at, middle);
    step(f.at, hips, f.hang.x, BELT, f.hang.a);
    const front = i < 2;
    const sign = i === 0 || i === 3 ? 1 : -1; // which way is away from the body
    // Hanging down the body and a little away from it.
    copy(_rest, f.at);
    step(_rest, hips, front ? 0 : sign * 0.035, -HEM, front ? sign * 0.03 : 0);
    const w = drag(f.weight, _rest, 13, 0.24, 0.8, 0.9, dt);
    set(_way, w.x - f.at.x, w.y - f.at.y, w.z - f.at.z);
    // The flap turns about the belt only. How far away from the body?
    const out = front ? dot(_way, hips.a) * sign : dot(_way, hips.r) * sign;
    let angle = Math.atan2(out, -dot(_way, hips.u));
    angle += flap * 0.07 * Math.sin(clock * (23 + 5 * i) + i * 1.9) * Math.sin(clock * 7.3 + i);
    // A raised thigh pushes the front of the jacket up; nothing goes into the body.
    const least = i === 0 ? Math.max(-0.02, (thighs - 0.3) * 0.8) : i === 1 ? -0.1 : -0.03;
    angle = clamp(angle, least, Math.max(least + 0.1, i === 0 ? 1.5 : 1.0));
    const cs = Math.cos(angle);
    const sn = Math.sin(angle) * sign;
    if (front) {
      along(f.frame.u, hips, 0, cs, -sn);
      copy(f.frame.r, hips.r);
      cross(f.frame.a, f.frame.u, f.frame.r);
    } else {
      along(f.frame.u, hips, -sn, cs, 0);
      copy(f.frame.a, hips.a);
      cross(f.frame.r, f.frame.a, f.frame.u);
    }
  }
}

/** The bottom of a pant leg swings round the boot. */
export function moveCuff(cuff, i, shin, knee, speed, clock, dt) {
  copy(cuff.at, knee);
  step(cuff.at, shin, 0, -(SIZE.shin - 0.2), 0);
  copy(_rest, cuff.at);
  step(_rest, shin, 0, -0.24, -0.01);
  const w = drag(cuff.weight, _rest, 19, 0.26, 0.5, 0.8, dt);
  const flap = ramp(speed, 6, 22) * 0.012;
  set(_way, w.x - _rest.x, w.y - _rest.y, w.z - _rest.z);
  const l = length(_way);
  if (l > 0.045) scale(_way, 0.045 / l);
  set(_up, cuff.at.x - _rest.x - _way.x, cuff.at.y - _rest.y - _way.y, cuff.at.z - _rest.z - _way.z);
  addScaled(_up, shin.a, flap * Math.sin(clock * (27 + 4 * i)));
  scale(_up, 1 / length(_up));
  stand(cuff.frame, _up, shin.a);
}

/** The hood behind the helmet: a soft lump that arrives late. Fills hood.move, meters in the world. */
export function moveHood(hood, chest, nape, dt) {
  copy(_rest, nape);
  step(_rest, chest, 0, 0.04, -0.12);
  const w = drag(hood.weight, _rest, 17, 0.28, 0.7, 0.5, dt);
  set(hood.move, w.x - _rest.x, w.y - _rest.y, w.z - _rest.z);
  const l = length(hood.move);
  if (l > 0.045) scale(hood.move, 0.045 / l);
}

/** The chain lies on the chest. Bend forward and it hangs away from it, land and it jumps, turn and it slides to the side. */
export function moveChain(chain, chest, nape, dt) {
  copy(chain.at, nape);
  step(chain.at, chest, 0, 0.04, -0.07);
  copy(_rest, nape);
  step(_rest, chest, 0, -0.03, 0.13);
  const w = drag(chain.weight, _rest, 15, 0.16, 0.9, 0.2, dt);
  set(_way, w.x - _rest.x, w.y - _rest.y, w.z - _rest.z);
  const ahead = clamp(dot(_way, chest.a) * 2.4 + clamp(dot(_way, chest.u), -0.02, 0.008), 0, 0.045); // never up into the face
  aim(chain.frame, chest, clamp(-dot(_way, chest.r) * 2.5, -0.16, 0.16), ahead / 0.2, 0);
}

/** A pole hangs from the fist, swings after it, and never goes through the snow. */
export function movePole(pole, fist, rest, stiff, dt) {
  const { weight, dir, tip } = pole;
  set(_rest, fist.x + rest.x * SIZE.pole, fist.y + rest.y * SIZE.pole, fist.z + rest.z * SIZE.pole);
  const fresh = weight.fresh;
  drag(weight, _rest, stiff, 0.42, 0.45, 0.25, dt);
  hold(weight, fist);
  if (!fresh) {
    // A flick of the wrist, but not a whip.
    set(_way, (weight.x - fist.x) / SIZE.pole, (weight.y - fist.y) / SIZE.pole, (weight.z - fist.z) / SIZE.pole);
    tilt(dir, _way, FLICK * dt);
    weight.x = fist.x + dir.x * SIZE.pole;
    weight.y = fist.y + dir.y * SIZE.pole;
    weight.z = fist.z + dir.z * SIZE.pole;
  }
  // Twice is enough: up out of the snow, then back to its own length.
  for (let i = 0; i < 2; i++) {
    const under = W.height(weight.x, weight.z) + 0.004 - weight.y;
    if (under <= 0) break;
    weight.y += under;
    if (weight.vy < 0) weight.vy = 0;
    hold(weight, fist);
  }
  set(tip, weight.x, weight.y, weight.z);
  const l = 1 / SIZE.pole;
  set(dir, (tip.x - fist.x) * l, (tip.y - fist.y) * l, (tip.z - fist.z) * l);
}

/**
 * A pole on its way to a place in the snow, or stuck there. `p.in` goes from 0 to 1 on the way, and the
 * body moves at `v`: a pole that has just come out of the snow trails, it doesn't whip up behind you.
 */
export function plantPole(pole, fist, p, v) {
  const { weight, dir, tip } = pole;
  const k = p.in * p.in * (3 - 2 * p.in);
  set(_way, p.x - fist.x, p.y - fist.y, p.z - fist.z);
  scale(_way, 1 / length(_way));
  set(dir, p.from.x + (_way.x - p.from.x) * k, p.from.y + (_way.y - p.from.y) * k, p.from.z + (_way.z - p.from.z) * k);
  scale(dir, 1 / length(dir));
  set(tip, fist.x + dir.x * SIZE.pole, fist.y + dir.y * SIZE.pole, fist.z + dir.z * SIZE.pole);
  const under = W.height(tip.x, tip.z) + 0.004 - tip.y;
  if (under > 0) tip.y += under;
  weight.x = weight.rx = tip.x;
  weight.y = weight.ry = tip.y;
  weight.z = weight.rz = tip.z;
  weight.vx = v.x * 0.8;
  weight.vy = v.y * 0.8;
  weight.vz = v.z * 0.8;
}

/** Keep the tip one pole away from the fist, and take away the speed that would tear it off. */
function hold(w, fist) {
  set(_way, w.x - fist.x, w.y - fist.y, w.z - fist.z);
  const l = length(_way);
  if (l < 1e-5) {
    set(_way, 0, -1, 0);
  } else scale(_way, 1 / l);
  w.x = fist.x + _way.x * SIZE.pole;
  w.y = fist.y + _way.y * SIZE.pole;
  w.z = fist.z + _way.z * SIZE.pole;
  const away = (w.vx - w.mx) * _way.x + (w.vy - w.my) * _way.y + (w.vz - w.mz) * _way.z;
  w.vx -= _way.x * away;
  w.vy -= _way.y * away;
  w.vz -= _way.z * away;
}
