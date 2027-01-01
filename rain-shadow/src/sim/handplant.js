// Over one hand on flat snow. It is in the first video (at 8.3 s) and again in the later clips: a glove is already
// dragging, the legs push long, the skis leave the snow, and the whole body goes over the top of that arm. It carries
// you for half a second and pushes off, and you drop back onto your skis, right down on your heels.
//
// "Anything you can touch, you can use" (p.55).

import { leave } from './jump.js';
import { GRAVITY } from './numbers.js';
import { qaxis, qcopy, qmul, qnormalize, qslerp, quat, smooth, toward } from './vec.js';
import * as W from './world.js';

const LEAST = 4; // m/s: slower than this there is nothing to swing over with
export const KICK = 0.12; // seconds of pushing with the legs before the skis are off
export const HAND = 0.5; // seconds from there to the hand leaving the snow...
const CARRY = 0.58; // ...and to the top
const TOP = 1.1; // meters from the snow to your middle up there
const HEELS = 0.7; // and from the skis to your middle as they touch down
const QUICKER = 1.28; // 1 would turn evenly all the way

const STRAIGHT = quat();
const BACKWARD = qaxis(quat(), 0, 1, 0, Math.PI); // as you went up, so you come down
const _q = quat();

/** A push while one hand drags. True if that was a hand plant and not just a push. */
export function handPlant(s) {
  const side = s.dragR > 0.5 ? 1 : s.dragL > 0.5 ? -1 : 0;
  if (s.kick !== 0) return true;
  if (side === 0 || Math.min(s.dragL, s.dragR) > 0.3 || s.speed < LEAST || s.lipIn < 1.1 || s.pivot !== 0 || s.butter !== 0) return false;
  s.kick = side;
  s.kickedAt = s.time;
  s.on('kick', side);
  return true;
}

/** When the legs are long the skis go. */
export function kickOver(s) {
  if (s.kick === 0 || s.time - s.kickedAt < KICK) return;
  s.flight.hand = s.kick;
  s.flight.held = true;
  s.flight.slant = 1 / Math.max(0.75, s.n.y);
  leave(s, 0);
}

/** How long it takes, from here to the skis being back on the snow. */
export function handTime(a, height) {
  a.from = height;
  a.over = 0;
  a.stands = HEELS;
  return CARRY + Math.sqrt((2 * (TOP - HEELS)) / GRAVITY);
}

/** Is the arm still doing the work? */
export const onTheArm = (s) => s.flight.hand !== 0 && s.flight.held && s.airTime <= CARRY;

/** Then it decides how high you are, while the ground goes by under it. */
export function carried(s, a, dt) {
  if (!onTheArm(s)) return false;
  const { p, v } = s;
  // On a slope it is the distance to the snow that counts, not the height over it.
  const now = height(a, s.airTime) * a.slant;
  const rise = now / dt - (height(a, s.airTime - dt) * a.slant) / dt;
  const here = W.height(p.x, p.z);
  const climb = (W.height(p.x + v.x * 0.02, p.z + v.z * 0.02) - here) / 0.02;
  // No arm climbs a wall, and none reaches down over an edge. Then the hand has lost the snow, and you fly.
  a.held = climb < 0.45 * Math.hypot(v.x, v.z) && climb > -Math.hypot(v.x, v.z) - 1 && Math.abs(here + now - p.y) < 0.4;
  if (!a.held) return false;
  v.y = climb + rise + (here + now - p.y) * 6;
  return true;
}

/** Quickly off the legs, and slower the higher it gets. */
function height(a, t) {
  const left = 1 - Math.min(1, t / CARRY);
  return TOP - (TOP - a.from) * left * left;
}

/**
 * Once over the arm, from however far you were leaning to standing up again: slower while the legs climb, quicker once
 * they fall. The knees fold as soon as the skis are off. The hands on the pad have nothing to do with it.
 */
export function rollOver(s, a, dt) {
  const t = Math.min(1, s.airTime / a.lands);
  if (a.over === 0) qcopy(a.lean, a.trick);
  const goal = t ** QUICKER;
  a.over = t >= 1 ? 1 : a.over + ((1 - a.over) * QUICKER * t ** (QUICKER - 1) * (dt / a.lands)) / Math.max(1e-6, 1 - goal);
  a.over = Math.min(1, a.over);
  qslerp(a.trick, a.lean, a.switched ? BACKWARD : STRAIGHT, smooth(t));
  const side = a.switched ? -a.hand : a.hand; // riding backward, your right hand is the one on the left
  qmul(a.trick, qaxis(_q, 0, 0, 1, -side * 2 * Math.PI * a.over), a.trick);
  qnormalize(a.trick);
  a.dips = 360 * a.over;
  s.tuck = toward(s.tuck, s.airTime < 0.03 ? 0 : s.airTime < HAND ? 0.65 : 1, dt * 4.5);
}
