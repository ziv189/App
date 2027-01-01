// Arms. A pose gives them as angles, so they swing in arcs like real ones; when a hand has to be on
// a ski or in the snow, the same arm is bent to get there instead (p.12: "Arms are never still. They
// swing, reach and balance, and the two of them do different things.").

import { addScaled, copy, flatten, set, vec } from '../../sim/vec.js';
import { makeFrame, stand } from './frame.js';
import { makeLimb, reach } from './limbs.js';
import { AT } from './poses.js';
import { SIZE } from './skeleton.js';

export function makeArm(side) {
  const limb = makeLimb(SIZE.upperArm, SIZE.forearm + SIZE.palm, 152);
  return {
    side, index: side < 0 ? 0 : 1,
    limb,
    root: vec(), // the shoulder joint
    elbow: limb.mid,
    fist: limb.end,
    wrist: vec(),
    fore: vec(0, -1, 0), // along the forearm to the hand
    flex: vec(0, 0, -1), // the way the hand goes when the elbow bends
    upper: makeFrame(),
    lower: makeFrame(),
    hand: makeFrame(),
    rest: vec(), // where the pole wants to point
    up: 0, // how far the elbow is held off the snow
    points: vec(0, 0, -1), // which way it pointed in the last picture, seen from the chest
  };
}

const _dir = vec();
const _bend = vec();
const _back = vec();
const _up = vec();

/** Put the arm where the pose says. `x` is the pose (see poses.js for the angles), `round` how far it is rolling the windows down. */
export function swingArm(arm, f, x, round) {
  const { r, u, a } = f;
  const s = arm.side;
  const i = arm.index;
  const swing = x[AT.swing[i]] + round[i];
  const out = x[AT.out[i]];
  const bend = x[AT.bend[i]];
  const turn = x[AT.turn[i]];
  const cs = Math.cos(swing), ss = Math.sin(swing);
  const co = Math.cos(out), so = Math.sin(out);
  const ct = Math.cos(turn), st = Math.sin(turn);
  const cb = Math.cos(bend), sb = Math.sin(bend);
  // Along the upper arm; the way it goes when it swings; the way it goes when it closes to the body.
  // In the arrows right, up, ahead:
  const dx = so * s, dy = -co * cs, da = co * ss;
  const gy = ss, ga = cs;
  const ix = -co * s, iy = -so * cs, ia = so * ss;
  const bx = st * ix, by = ct * gy + st * iy, ba = ct * ga + st * ia;
  set(_dir, r.x * dx + u.x * dy + a.x * da, r.y * dx + u.y * dy + a.y * da, r.z * dx + u.z * dy + a.z * da);
  set(_bend, r.x * bx + u.x * by + a.x * ba, r.y * bx + u.y * by + a.y * ba, r.z * bx + u.z * by + a.z * ba);
  copy(arm.elbow, arm.root);
  addScaled(arm.elbow, _dir, SIZE.upperArm);
  set(arm.fore, _dir.x * cb + _bend.x * sb, _dir.y * cb + _bend.y * sb, _dir.z * cb + _bend.z * sb);
  set(arm.flex, _bend.x * cb - _dir.x * sb, _bend.y * cb - _dir.y * sb, _bend.z * cb - _dir.z * sb);
  copy(arm.fist, arm.elbow);
  addScaled(arm.fist, arm.fore, SIZE.forearm + SIZE.palm);
  // The elbow points away from the way it bends. reach() starts from this if it is needed.
  set(arm.limb.out, -_bend.x, -_bend.y, -_bend.z);
}

/** Bend the arm so the fist is at `goal`. The elbow stays on the side it was. Returns what was missing. */
export function reachArm(arm, goal, elbowTo) {
  const short = reach(arm.limb, arm.root, goal, elbowTo ?? arm.limb.out);
  const { elbow, fist, fore, flex, limb } = arm;
  set(fore, fist.x - elbow.x, fist.y - elbow.y, fist.z - elbow.z);
  const l = 1 / (SIZE.forearm + SIZE.palm);
  fore.x *= l;
  fore.y *= l;
  fore.z *= l;
  set(flex, -limb.out.x, -limb.out.y, -limb.out.z);
  flatten(flex, fore);
  return short;
}

/** The bones of the arm, once the elbow, the hand and the pole have found their places. */
export function dressArm(arm, poleDir) {
  const { root, elbow, fist, wrist, fore, flex, upper, lower, hand, limb } = arm;
  const l = 1 / SIZE.upperArm;
  set(_up, (root.x - elbow.x) * l, (root.y - elbow.y) * l, (root.z - elbow.z) * l);
  set(_back, -limb.out.x, -limb.out.y, -limb.out.z);
  stand(upper, _up, _back);
  set(_up, -fore.x, -fore.y, -fore.z);
  stand(lower, _up, flex);
  set(_back, -poleDir.x, -poleDir.y, -poleDir.z);
  stand(hand, _up, _back);
  copy(wrist, fist);
  addScaled(wrist, fore, -SIZE.palm);
}

/** Where the pole points when nothing pulls at it: out of the bottom of the fist, tipped by the wrist. */
export function restPole(arm, tip) {
  const c = Math.cos(tip);
  const s = Math.sin(tip);
  const { fore, flex, rest } = arm;
  return set(rest, fore.x * s - flex.x * c, fore.y * s - flex.y * c, fore.z * s - flex.z * c);
}
