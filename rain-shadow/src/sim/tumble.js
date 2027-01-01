// Falling over (p.68): watch yourself go for a second, know why, and you are back.

import { whyYouFell } from './fall.js';
import { clearHands } from './feet.js';
import { DOWN } from './legs.js';
import { afterFall, DOWN_TIME } from './marker.js';
import { forgetRail } from './rail.js';
import { DRAG_STANDING, GRAVITY, SURFACES } from './numbers.js';
import { hitWall } from './ride.js';
import { swim } from './water.js';
import { clamp, cross, length, qnormalize, qrotate, qspin, set, toward, vec } from './vec.js';
import * as W from './world.js';

// "Your skis come off when the force passes your binding setting" (p.68): the hit, and a part of the speed
// that depends on what caught you. All in m/s.
const BINDING = 6.5;
const WRENCH = { bail: 0, tree: 0.7, wall: 0.7, tips: 0.8, splits: 0.7, hit: 0.6, shins: 0.7, across: 0.5, water: 0 };
const AGAIN = 0.35; // after a fall, any button from here on means: again
const RISE = 9; // m/s: how fast the snow can lift you back on top of it

const DOWNWARD = vec(0, -1, 0);
const UPWARD = vec(0, 1, 0);
const _v = vec();
const _g = W.makeSample();

export function fall(s, kind, m) {
  if (s.mode === DOWN) return;
  const a = s.flight;
  s.why = whyYouFell(kind, s, a, m);
  forgetRail(s);
  s.last.grade = 'crash';
  s.last.name = '';
  s.mode = DOWN;
  s.downTime = 0;
  a.trip = false;
  a.hand = 0;
  // Whatever you were doing keeps going, and the ground adds some of its own.
  const roll = clamp(length(s.v) * 0.55, 1.5, 9);
  cross(s.tumble, UPWARD, s.v);
  const l = length(s.tumble);
  if (l > 0.01) {
    const k = ((kind === 'bail' ? 0.35 : kind === 'heading' ? 0.6 : 1) * roll) / l;
    s.tumble.x *= k;
    s.tumble.y *= k;
    s.tumble.z *= k;
  }
  s.tumble.y += (kind === 'heading' ? 5 : 1.6) * (s.pushes & 1 ? 1 : -1);
  const g = W.sample(s.p.x, s.p.z, _g);
  const into = s.v.x * g.nx + s.v.y * g.ny + s.v.z * g.nz;
  clearHands(s);
  s.wind = s.windTime = s.setting = s.tuck = s.shaky = 0;
  s.off = 0;
  s.bailed = kind === 'bail';
  // Nearly landed it? Then it is mostly the hit, and one ski often stays on.
  wrench(s, Math.max(0, -into), WRENCH[kind] ?? 0.35 * clamp(s.last.off / 2.5, 0.3, 1));
  s.on('fall', Math.max(0, -into), kind, s.off);
}

/** One ski comes off, or both. */
function wrench(s, hit, part) {
  // s.speed is still what you came in with. A trunk or a wall has turned s.v round by now.
  const force = hit + part * Math.max(length(s.v), s.speed);
  s.off = Math.max(s.off, force > BINDING * 1.25 ? 2 : force > BINDING ? 1 : 0);
}

export function downStep(s, h, pad, dt) {
  const { p, v, q, tumble, prev } = s;
  s.downTime += dt;
  const k = length(v) * DRAG_STANDING;
  v.x -= v.x * k * dt;
  v.y -= (GRAVITY + v.y * k) * dt;
  v.z -= v.z * k * dt;
  p.x += v.x * dt;
  p.y += v.y * dt;
  p.z += v.z * dt;
  const g = W.sample(p.x, p.z, _g);
  const wet = swim(s, g, dt);
  if (!wet) hitWall(s, dt);
  const gap = (p.y - g.y) * g.ny - 0.3;
  const on = g.mover; // whoever lies on a wagon goes where it goes
  if (on !== null) set(v, v.x - on.vx, v.y - on.vy, v.z - on.vz);
  if (gap < 0 && !wet) {
    p.y += Math.min(-gap / g.ny, RISE * dt);
    const into = v.x * g.nx + v.y * g.ny + v.z * g.nz;
    if (into < 0) {
      // Bounce a little, then grind along.
      const back = into < -3 ? 1.22 : 1;
      if (into < -2.5) wrench(s, -into, s.bailed ? 0 : 0.1); // you let yourself fall, so only a real drop opens the bindings
      v.x -= g.nx * into * back;
      v.y -= g.ny * into * back;
      v.z -= g.nz * into * back;
      if (into < -2.5) s.on('thump', -into);
    }
    // A body with skis and elbows on it stops, even on a landing hill.
    const speed = length(v);
    const grind = (g.surface.kind === 'sand' ? 1 : g.surface.id === SURFACES.powder.id ? 0.9 : 0.72) * GRAVITY * dt;
    const left = Math.max(0, speed - grind) / Math.max(1e-6, speed);
    v.x *= left;
    v.y *= left;
    v.z *= left;
    const calm = Math.exp(-dt / 0.42);
    tumble.x *= calm;
    tumble.y *= calm;
    tumble.z *= calm;
  }
  if (on !== null) set(v, v.x + on.vx, v.y + on.vy, v.z + on.vz);
  qspin(q, tumble.x, tumble.y, tumble.z, dt);
  qnormalize(q);
  s.leg = toward(s.leg, 0.62, dt * 2);
  qrotate(_v, q, DOWNWARD);
  s.base.x = p.x + _v.x * s.leg;
  s.base.y = p.y + _v.y * s.leg;
  s.base.z = p.z + _v.z * s.leg;
  s.speed = length(v);
  const pressed = (pad.push > 0.5 && prev.push <= 0.5) || (Math.max(pad.lt, pad.rt) > 0.5 && Math.max(prev.lt, prev.rt) <= 0.5);
  if (s.downTime > DOWN_TIME || (s.downTime > AGAIN && pressed)) afterFall(s);
}
