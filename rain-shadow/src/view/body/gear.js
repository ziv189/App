// "Your skis come off when the force passes your binding setting. Gear spread over the slope is a yard
// sale" (p.68). A ski that came off is a stick with two ends: it flies, bounces, slides and stops.

import { makeRandom } from '../../sim/random.js';
import {
  addScaled, clamp, copy, cross, dot, flatten, length, normalize, scale, set, vec,
} from '../../sim/vec.js';
import * as W from '../../sim/world.js';
import { copyFrame, makeFrame } from './frame.js';
import { SIZE } from './skeleton.js';

const HALF = (SIZE.tip + SIZE.tail) / 2;
const MIDDLE = SIZE.tip - HALF; // the middle of a ski is this far ahead of the boot
const INERTIA = (HALF * HALF) / 3; // of a stick, for every kilo
const STEP = 1 / 150;
const GRIP = { snow: 0.34, sand: 0.6 }; // how hard the ground holds on to a ski with its brakes out

export function makeGear() {
  const ski = () => ({ off: false, at: vec(), mid: vec(), v: vec(), w: vec(), frame: makeFrame() });
  return { skis: [ski(), ski()], random: makeRandom(68), first: 0 };
}

export function packGear(gear) {
  gear.skis[0].off = gear.skis[1].off = false;
}

const _r = vec();
const _p = vec();
const _n = vec();
const _d = vec();
const _g = W.makeSample();

/** The binding lets go: the ski keeps the speed you had and gets a kick of its own. */
function release(ski, foot, s, random) {
  ski.off = true;
  copyFrame(ski.frame, foot.ski);
  copy(ski.mid, foot.at);
  addScaled(ski.mid, foot.ski.a, MIDDLE);
  const { r, u, a } = ski.frame;
  const wild = 0.6 + clamp(s.speed / 14, 0, 1);
  scale(copy(ski.v, s.v), 0.75 + 0.35 * random());
  addScaled(ski.v, r, foot.side * (0.6 + 1.6 * random()) * wild);
  addScaled(ski.v, s.n, (1 + 2.2 * random()) * wild);
  set(ski.w, 0, 0, 0);
  addScaled(ski.w, u, (random() - 0.5) * 9 * wild);
  addScaled(ski.w, r, (random() - 0.5) * 11 * wild);
  addScaled(ski.w, a, (random() - 0.5) * 8 * wild);
}

/** Push on one end: `j` along `way`, at `_r` from the middle. */
function shove(ski, way, j) {
  addScaled(ski.v, way, j);
  cross(_d, _r, way);
  addScaled(ski.w, _d, j / INERTIA);
}

/** One end of the ski against the ground. True if it touches. */
function touch(ski, end, dt) {
  const { mid, v, w, frame } = ski;
  copy(_r, frame.a);
  scale(_r, end);
  set(_p, mid.x + _r.x, mid.y + _r.y, mid.z + _r.z);
  W.sample(_p.x, _p.z, _g);
  const deep = (_g.y + 0.012 - _p.y) * _g.ny;
  if (deep <= 0) return false;
  set(_n, _g.nx, _g.ny, _g.nz);
  cross(_d, w, _r); // how fast this end is going
  set(_p, v.x + _d.x, v.y + _d.y, v.z + _d.z);
  const into = dot(_p, _n);
  cross(_d, _r, _n);
  const turns = 1 + dot(_d, _d) / INERTIA; // the further from the middle, the more it turns instead
  // Out of the ground, with a small bounce if it hit hard, and slowed by what it scrapes over.
  const j = Math.max(0, (Math.min(9, deep * 24) - into * (into < -1.5 ? 1.3 : 1)) / turns);
  shove(ski, _n, j);
  addScaled(_p, _n, -into);
  const slide = length(_p);
  if (slide > 1e-3) {
    scale(_p, 1 / slide);
    const hold = GRIP[_g.surface.kind === 'sand' ? 'sand' : 'snow'];
    shove(ski, copy(_n, _p), -Math.min(slide / turns, hold * (j + 9.81 * dt * 0.5)));
  }
  return true;
}

function fly(ski, dt) {
  const { mid, v, w, frame, at } = ski;
  const n = Math.max(1, Math.ceil(dt / STEP));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    v.y -= 9.81 * h;
    scale(v, 1 - 0.12 * h);
    addScaled(mid, v, h);
    addScaled(frame.a, cross(_d, w, frame.a), h);
    addScaled(frame.u, cross(_d, w, frame.u), h);
    normalize(frame.a);
    flatten(frame.u, frame.a);
    const front = touch(ski, HALF, h);
    const down = touch(ski, -HALF, h) || front;
    if (down) {
      // On the ground it ends up on its base or on its back, whichever is nearer.
      W.sample(mid.x, mid.z, _g);
      const over = Math.sign(frame.u.x * _g.nx + frame.u.y * _g.ny + frame.u.z * _g.nz) || 1;
      const k = Math.min(1, 9 * h);
      frame.u.x += (_g.nx * over - frame.u.x) * k;
      frame.u.y += (_g.ny * over - frame.u.y) * k;
      frame.u.z += (_g.nz * over - frame.u.z) * k;
      flatten(frame.u, frame.a);
      scale(w, 1 - Math.min(1, 2.6 * h));
    }
    cross(frame.r, frame.a, frame.u);
  }
  copy(at, mid);
  addScaled(at, frame.a, -MIDDLE);
}

/** `s.off` skis have let go by now. The second one hangs on for a moment longer. */
export function dropGear(b, s, dt) {
  const { gear, feet } = b;
  if (s.downTime < 0.02) gear.first = gear.random() < 0.5 ? 0 : 1;
  for (let i = 0; i < 2; i++) {
    const ski = gear.skis[i];
    const second = i !== gear.first;
    if (!ski.off && s.off > (second ? 1 : 0) && s.downTime > (second ? 0.09 : 0.02)) release(ski, feet[i], s, gear.random);
    if (ski.off && dt > 0) fly(ski, dt);
  }
}
