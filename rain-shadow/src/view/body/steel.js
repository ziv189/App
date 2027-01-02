// Skis on a rail (p.54). Snow is everywhere under a ski and steel only under your boots, so here each boot finds its
// own place on the top edge. Where the rail bends between your feet, one of them is over the kink already and the other
// one is not. Nothing sinks in and nothing floats (p.20).

import { makePlace, nearestOn, placeAt, upOn, wayAt } from '../../sim/railline.js';
import { NEARLY } from '../../sim/rail.js';
import { wide } from '../../sim/railoff.js';
import { addScaled, clamp, copy, cross, dot, mix, ramp, set, turn, vec } from '../../sim/vec.js';
import { aim, copyFrame, makeFrame, stand } from './frame.js';
import { SIZE } from './skeleton.js';

const HALF = 0.05; // half the width of a ski
const HEEL = 0.045; // the ankle sits this far behind the middle of the boot, and that is what stands on the steel
const FEEL = [0.24, 0.48, 0.72]; // meters from the boot where a ski that runs along a box feels it
const INLINE = 0.2; // on a thin rail with the skis nearly straight, one boot stands this far before you and one behind

/** What you slide on right now. Found out once a picture, before anybody asks. */
export const steel = {
  rail: null,
  at: 0, way: 1, // meters along it, and which way you go: 1 from its start to its end
  d: vec(0, 0, -1), r: vec(1, 0, 0), u: vec(0, 1, 0), // the way it runs under you, what lies to the right of that, and up
  ends: 9, // seconds until it runs out
  goal: 0, // on the way down to one: how far the skis will be turned from the way it runs
  off: vec(), // how far your feet still are from it, in the first tenth of a second
};

const _p = vec();
const _way = vec();

/** Is there a rail, and where on it are you? */
export function findSteel(s) {
  steel.rail = s.mode === 3 ? s.rail : null;
  steel.ends = 9;
  if (steel.rail === null) return;
  const { rail } = steel;
  steel.at = s.railAt;
  // The skis are turned from the way you slide by `railTurn`. Turn them back, and you have that way.
  turn(copy(_way, s.f), s.n, -s.railTurn);
  wayAt(rail, s.railAt, 1, steel.d);
  steel.way = dot(steel.d, _way) < 0 ? -1 : 1;
  steelAt(0, _p, steel.d, steel.u);
  cross(steel.r, steel.d, steel.u);
  steel.ends = (steel.way > 0 ? rail.length - s.railAt : s.railAt) / Math.max(0.5, s.speed);
  set(steel.off, s.base.x - _p.x, Math.max(0, s.base.y - _p.y), s.base.z - _p.z);
}

/** The place on its top edge `far` meters further on, the way it runs there, and what is up there. */
export function steelAt(far, p, d, u) {
  const { rail, at, way } = steel;
  placeAt(rail, at + way * far, p);
  wayAt(rail, at + way * far, way, d);
  return upOn(u, d);
}

/** Meters to each side of the middle line that a boot has room on. */
export const room = (rail) => Math.max(0.03, rail.wide / 2 - HALF);

const _h = vec();
const _o = vec();
const _d = vec();
const _u = vec();
const _r = vec();
const _q = vec();
const _e = vec();

/**
 * Lay a ski on it. `out` and `ahead` of its usual place as on the snow, the whole stance turned left by `skew` and this
 * ski by another `yaw`. `hop` is how far it is off the steel, in the middle of a swap, and `tips` how far it is tipped
 * over the rail to the right, as somebody who is about to fall off tips it. `first` is the foot that goes first: 1 the
 * right one.
 */
export function layOnSteel(foot, s, out, ahead, skew, yaw, hop, tips, first, press = 0) {
  const { at, ski, side } = foot;
  const { rail } = steel;
  const turned = s.railTurn + skew;
  // Where the boot would be on level ground: seen along the rail, and beside it.
  const sin = Math.sin(turned);
  const cos = Math.cos(turned);
  const apart = side * (SIZE.footHalf + out);
  let along = ahead * cos + apart * sin;
  let beside = apart * cos - ahead * sin;
  const half = room(rail);
  // The steel takes what it has room for. A ski that is up in the air may be anywhere.
  const free = ramp(hop, 0.01, 0.07);
  const lead = side * first;
  const thin = ramp(half, 0.14, 0.06);
  along = mix(along, lead * Math.max(INLINE, lead * along), thin * (1 - free));
  beside = mix(clamp(beside, -half, half), beside, free);

  steelAt(along, _p, _d, _u);
  cross(_r, _d, _u);
  // Skis tip over the edge of something wide only when they are as good as gone.
  const over = tips * ramp(rail.wide, 0.3, 0.12);
  if (over !== 0) {
    const c = Math.cos(over);
    const n = Math.sin(over);
    set(_o, _u.x * c + _r.x * n, _u.y * c + _r.y * n, _u.z * c + _r.z * n);
    cross(_r, _d, _o);
    copy(_u, _o);
  }
  turn(copy(_h, _d), _u, turned + yaw);
  stand(ski, _u, _h);
  copy(at, _p);
  addScaled(at, _r, beside);
  addScaled(at, ski.a, -HEEL);
  const wayIn = turned + yaw;
  const lift = Math.max(bend(foot, 1, along, beside, wayIn), bend(foot, -1, along, beside, wayIn));
  addScaled(at, _u, lift + hop + (rail.wide / 2) * Math.abs(Math.sin(over) * Math.sin(wayIn)));
  addScaled(at, steel.off, 1);
  // Up on the tips or the tails: only skis that lie along it can do that. Across it there is no other end to lift.
  const up = press * 0.7 * ramp(Math.abs(Math.cos(wayIn)), 0.6, 0.95);
  if (Math.abs(up) > 0.01) {
    copyFrame(_flat, ski);
    aim(ski, _flat, 0, -up, 0);
    addScaled(at, _u, up > 0 ? SIZE.tip * 0.92 * Math.sin(up) : -0.376 * up);
    if (up < 0) foot.tail = Math.max(foot.tail, -0.8 * up);
  }
  foot.roll = 0;
}

/**
 * One half of a ski follows a box that bends under it, as far as it lies on top of the box at all. Across a rail both
 * ends hang in the air. Returns how far the ski has to be lifted on top of that.
 */
function bend(foot, sign, along, beside, turned) {
  const { rail, at: here, way } = steel;
  const sin = Math.sin(turned);
  const cos = Math.cos(turned);
  const { at, ski } = foot;
  let most = 0;
  let curve = -0.02;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 3; i++) {
      const t = sign * FEEL[i];
      if (Math.abs(beside - t * sin) > rail.wide / 2 + 0.03) continue;
      const on = here + way * (along + t * cos);
      if (on < 0 || on > rail.length) continue;
      placeAt(rail, on, _q);
      set(_e, _q.x - at.x, _q.y - at.y, _q.z - at.z);
      const gap = dot(_e, ski.u); // how far the steel is above the ski there, if it were straight
      if (pass === 0) curve = Math.max(curve, (2 * gap) / (t * t));
      else most = Math.max(most, gap - 0.5 * curve * t * t);
    }
    curve = clamp(curve, -0.02, 0.7); // steel doesn't give, so the ski does
  }
  if (sign > 0) foot.tip = curve * 0.6;
  else foot.tail = curve * 0.6;
  return most;
}

// ----------------------------------------------------------------------------------------- on the way down to one

const _flat = makeFrame();
const _place = makePlace();
const _f = vec();
const ACROSS = 0.64; // on a box, skis turned further than this go all the way across (sim/rail.js)

/** An angle brought back to between minus and plus half a turn. */
const wrap = (angle) => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

/**
 * How far the skis still have to turn until they lie right, if they point `turned` from the way the rail runs: across it,
 * or straight along a wide one. The same choice as physics makes at the touch.
 */
export function restFrom(rail, turned, side) {
  const aside = Math.sin(turned);
  if (wide(rail) && Math.abs(aside) < ACROSS) steel.goal = Math.abs(wrap(turned)) < Math.PI / 2 ? 0 : Math.PI;
  else steel.goal = ((Math.abs(aside) > NEARLY ? Math.sign(aside) : side) * Math.PI) / 2;
  return wrap(steel.goal - turned);
}

/** The same in the air, for somebody whose skis point along `ahead` and who turns left by `spin` a second. */
export function restInTheAir(s, ahead, spin) {
  const { rail, landIn: t, v, p } = s;
  if (!rail) return 0;
  nearestOn(rail, p.x + v.x * t, p.z + v.z * t, _place);
  wayAt(rail, _place.s, 1, _d);
  if (dot(_d, v) < 0) set(_d, -_d.x, -_d.y, -_d.z);
  upOn(_u, _d);
  cross(_r, _d, _u);
  copy(_f, ahead);
  return restFrom(rail, Math.atan2(-dot(_f, _r), dot(_f, _d)) + spin * t, s.railSide);
}
