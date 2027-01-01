// Over one hand on flat snow. It is in the first video (at 8.3 s) and again in the later clips: a glove is already
// dragging, the skis are kicked off the snow, and the whole body goes over the top of that arm. For half a second the
// arm carries you. Then it lets go and you drop back onto your skis, right down on your heels.
//
// "Anything you can touch, you can use" (p.55).

import { leave } from './jump.js';
import { GRAVITY } from './numbers.js';
import { qaxis, qcopy, qmul, qnormalize, qslerp, quat, smooth, toward } from './vec.js';
import * as W from './world.js';

const LEAST = 4; // m/s: slower than this there is nothing to swing over with
const CARRY = 0.6; // seconds from kicking off to the hand leaving the snow
const TOP = 1.06; // meters from the snow to your middle at the top
const HEELS = 0.56; // and from the skis to your middle as they touch down
const QUICKER = 1.28; // 1 would turn evenly all the way

const STRAIGHT = quat();
const _q = quat();

/** A push while one hand drags. True if that was a hand plant and not just a push. */
export function handPlant(s) {
  const side = s.dragR > 0.5 ? 1 : s.dragL > 0.5 ? -1 : 0;
  if (side === 0 || Math.min(s.dragL, s.dragR) > 0.3 || s.speed < LEAST || s.lipIn < 1.1 || s.pivot !== 0 || s.butter !== 0) return false;
  s.flight.hand = side;
  leave(s, 0);
  return true;
}

/** How long it takes, from here to the skis being back on the snow. */
export function handTime(a, height) {
  a.from = height;
  a.over = 0;
  a.stands = HEELS;
  return CARRY + Math.sqrt((2 * (TOP - HEELS)) / GRAVITY);
}

/** Is the arm still down? */
export const onTheArm = (s) => s.flight.hand !== 0 && s.airTime <= CARRY;

/** Then it decides how high you are, while the ground goes by under it. */
export function carried(s, a, dt) {
  if (!onTheArm(s)) return false;
  const { p, v } = s;
  const now = height(a, s.airTime);
  const rise = (now - height(a, s.airTime - dt)) / dt;
  const here = W.height(p.x, p.z);
  const next = W.height(p.x + v.x * 0.02, p.z + v.z * 0.02);
  v.y = (next - here) / 0.02 + rise + (here + now - p.y) * 6;
  return true;
}

const height = (a, t) => a.from + (TOP - a.from) * smooth(Math.min(1, t / CARRY));

/**
 * Once over the arm, from however far you were leaning to standing up again: slower while the legs climb, quicker once
 * they fall. Long on the way up, small on the way down. The hands on the pad have nothing to do with it.
 */
export function rollOver(s, a, dt) {
  const t = Math.min(1, s.airTime / a.lands);
  if (a.over === 0) qcopy(a.lean, a.trick);
  const goal = t ** QUICKER;
  a.over = t >= 1 ? 1 : a.over + ((1 - a.over) * QUICKER * t ** (QUICKER - 1) * (dt / a.lands)) / Math.max(1e-6, 1 - goal);
  a.over = Math.min(1, a.over);
  qslerp(a.trick, a.lean, STRAIGHT, smooth(t));
  qmul(a.trick, qaxis(_q, 0, 0, 1, -a.hand * 2 * Math.PI * a.over), a.trick);
  qnormalize(a.trick);
  a.dips = 360 * a.over;
  s.tuck = toward(s.tuck, s.airTime < CARRY * 0.85 ? 0 : 1, dt * 4.5);
}
