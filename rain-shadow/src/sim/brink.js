// Two tricks that only exist where a dune ends (p.51 and p.52): the crest gives way under your tips,
// and it lets your arm in.

import { leave } from './jump.js';
import { SLIM } from './air.js';
import { justGoing } from './setup.js';
import { mix, ramp, scale, set, turn } from './vec.js';
import * as W from './world.js';

const SLOW = 4.2; // m/s: faster than this the brink throws you before you can spin on it
const SPIN = 7.4; // rad/s on the tips of your skis at first...
const RESTS = 4.2; // ...and when you lie on them, waiting for the crest to give
const GIVES = 1.15; // how fast the crest gives way under them, in crests a second. Some places hold longer
const PUNCH = 0.8; // seconds: an arm that has been dragging longer than this is only dragging
const LEAST = 3; // m/s: slower than this there is nothing to swing

/**
 * "Press your tips into the crest and spin on them as it crumbles. The dune decides when you drop."
 * True while that is going on, and then nothing else turns the skis.
 */
export function brinkButter(s, h, dt) {
  const there = s.sand && W.onBrink(s.base.x, s.base.z);
  if (s.butter === 0) {
    const steer = (h.rollL + h.rollR) / 2;
    const way = h.wind || (s.wind > 0.25 ? s.windDir : Math.abs(steer) > 0.6 ? -Math.sign(steer) : 0);
    const pressed = (h.weightL + h.weightR) / 2 > 0.55 && Math.max(h.left, h.right) < 0.2;
    if (!there || !pressed || justGoing(s) || way === 0 || s.speed > SLOW || s.pivot !== 0) return false;
    s.butter = way;
    s.buttered = s.round = 0;
    s.primed = false; // this crouch was for the spin
  }
  s.buttered += dt;
  const by = s.butter * mix(SPIN, RESTS, ramp(s.buttered, 0.4, 0.65)) * ramp(s.buttered, 0, 0.18) * dt;
  turn(s.f, s.n, by);
  s.round += by;
  s.swing = by / dt;
  scale(s.v, Math.exp(-3.4 * dt)); // the tips hold you
  const gone = there ? W.crumble(s.base.z, dt * GIVES * (1 + 0.45 * Math.sin(s.base.z * 1.9 + 0.8))) : 1;
  if (gone < 1) {
    s.on('crumble', 0.8);
    return true;
  }
  // Down you go, still turning.
  s.flight.tips = 0;
  set(s.v, -3, 1.7, s.v.z * 0.3);
  leave(s, 0);
  return true;
}

/** "Punch an arm into the crest and swing your body around it." 1 the right arm, -1 the left, 0 none. */
export function armInCrest(s) {
  if (!s.sand || s.switched || s.combed <= 0 || s.combed > PUNCH || s.speed < LEAST) return 0;
  if (s.base.x > W.SHIFT.brinkX + 0.15 || !W.onBrink(s.base.x, s.base.z)) return 0;
  return s.dragR > 0.25 ? 1 : s.dragL > 0.25 ? -1 : 0;
}

/** Once over the arm, less what you were leaning already, so you come out standing up. */
export function armSpin(a, up, time) {
  const leaning = Math.atan2(up.x * a.plant, up.y);
  return (-a.plant * (2 * Math.PI - leaning)) / time;
}

/** The turn of a butter goes on until the skis point down the hill or up it: the next one that has time. */
export function butterSpin(a, time) {
  const turned = Math.abs(a.ahead);
  const goal = a.tips !== 0 ? 2 * Math.PI : Math.ceil((turned + 0.9) / Math.PI) * Math.PI; // out of a press it is always once round
  return (a.butter * (goal - turned)) / (SLIM * time);
}
