// Arms and legs: two bones and a hinge. Nothing here ever stretches. If a hand or a foot is asked
// to go too far, it stops where the limb ends and says how much was missing, so that the hips or
// the trunk can make up the rest.

import { addScaled, clamp, copy, cross, dot, length, normalize, set, vec } from '../../sim/vec.js';

const _d = vec();
const _p = vec();
const _s = vec();

/**
 * Bend a limb from `root` so that its end gets to `goal`. `toward` is roughly where the knee or
 * elbow points. Fills `limb.mid` (the joint), `limb.end`, and `limb.out` (the way the joint points).
 * Returns the metres that were missing.
 */
export function reach(limb, root, goal, toward) {
  const { one, two, mid, end, out } = limb;
  set(_d, goal.x - root.x, goal.y - root.y, goal.z - root.z);
  let far = length(_d);
  if (far < 1e-6) {
    set(_d, 0, -1, 0);
    far = 1e-6;
  } else {
    const l = 1 / far;
    _d.x *= l;
    _d.y *= l;
    _d.z *= l;
  }
  const d = clamp(far, limb.least, limb.most);
  // Which way the joint points, squared up to the limb. Straight limbs keep their last answer.
  copy(_p, toward);
  addScaled(_p, _d, -dot(_p, _d));
  if (length(_p) < 1e-3) {
    copy(_p, out);
    addScaled(_p, _d, -dot(_p, _d));
    if (length(_p) < 1e-3) set(_p, _d.y, _d.z, _d.x);
    addScaled(_p, _d, -dot(_p, _d));
  }
  copy(out, normalize(_p));
  const along = (one * one - two * two + d * d) / (2 * d);
  const high = Math.sqrt(Math.max(0, one * one - along * along));
  copy(mid, root);
  addScaled(mid, _d, along);
  addScaled(mid, out, high);
  copy(end, root);
  addScaled(end, _d, d);
  return far - d;
}

/** `one` and `two` are the lengths, `fold` is how far the joint can close, in degrees from straight. */
export function makeLimb(one, two, fold, stretch = 0.996) {
  const inside = Math.PI - (fold * Math.PI) / 180;
  return {
    one, two,
    most: (one + two) * stretch,
    least: Math.sqrt(one * one + two * two - 2 * one * two * Math.cos(inside)),
    mid: vec(), end: vec(), out: vec(0, 0, -1),
  };
}

/** The angle at the joint, 0 when the limb is straight. */
export function bendOf(limb, root) {
  const { mid, end } = limb;
  set(_d, mid.x - root.x, mid.y - root.y, mid.z - root.z);
  set(_s, end.x - mid.x, end.y - mid.y, end.z - mid.z);
  cross(_p, _d, _s);
  return Math.atan2(length(_p), dot(_d, _s));
}
