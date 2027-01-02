// Beside a rail: the low start that you simply ski onto, swerving past one that is too high, and running into it.

import { railsNear } from './land/rails.js';
import { AIR } from './legs.js';
import { ALONG, away, curve, EARLIER, EARLY, LEAST, MOST, RISING, underSnow, WIDTH } from './railaim.js';
import { makePlace, nearestOn, wayAt } from './railline.js';
import { fall } from './tumble.js';
import { addScaled, clamp, flatten, mix, ramp, set, vec } from './vec.js';
import * as W from './world.js';

const LOOK = 0.45; // seconds that the feet look ahead
const SOON = 1.3; // ...and that Cruise does
const MISSES = 1.7; // meters beside its line that Cruise still brings you onto it
const TURNS = 7; // m/s²: as hard as it turns you for that. A carved turn is twice that
const STEP_UP = 0.28; // meters: the tips of skis ride up onto anything lower than that
const LEGS = 0.26; // half as wide as you stand
const HEAD = 0.72; // from your middle to the top of your helmet
const TOUCHES = { cruise: 0.3, session: 0.2, feet: 0.12 }; // meters under its top, and skis still come up onto it from the side
const SOFT = 2.2; // m/s: run into a rail slower than this and it only turns you aside...
const SHY = 0.77; // ...and on Cruise its side does that at any speed, up to 50 degrees across it. That is the sine
const WALKS = 1.5; // m/s: as slow as this you simply step over it, so nobody is ever shut in by rails
const AGAIN = 2.6; // times that for the one you just came off, because you fell enough already

const _d = vec();
const _now = makePlace();
const _was = makePlace();

// One end of a rail, seen from where you are: the level arrow that leads onto it, the meters to it and the seconds, how
// far to the right of its line you are and how fast that changes, and how high its top is over the snow.
const end = { fx: 0, fz: 0, ahead: 0, left: 0, off: 0, drifts: 0, high: 0 };

/** Are you about to get to this end of it, within `look` seconds? `way` is 1 for its start. */
function comesTo(s, r, way, look = LOOK) {
  const { base, v } = s;
  const at = way > 0 ? 0 : r.count - 1;
  const dx = r.x[at] - base.x;
  const dz = r.z[at] - base.z;
  wayAt(r, r.s[at], way, _d);
  const level = Math.hypot(_d.x, _d.z) || 1;
  end.fx = _d.x / level;
  end.fz = _d.z / level;
  end.ahead = dx * end.fx + dz * end.fz;
  if (Math.abs(r.y[at] - base.y) > 0.5 + Math.max(0, end.ahead)) return false; // on the roof over your head, or in the street below
  const along = v.x * end.fx + v.z * end.fz;
  if (end.ahead < -0.3 || along < 1.2 || end.ahead > along * look || along < 0.9 * Math.hypot(v.x, v.z)) return false;
  end.left = Math.max(0.02, end.ahead / along);
  end.off = dx * end.fz - dz * end.fx;
  end.drifts = v.z * end.fx - v.x * end.fz;
  end.high = r.y[at] - W.height(r.x[at], r.z[at]);
  return true;
}

/**
 * Cruise looks ahead with you (care.js), and in front of a rail that means: in the last second before its kicker, or before
 * a start that lies low on the snow, the skis turn a little until you go over its line. Any keyboard gets you close enough
 * for that. Steer hard against it and you win. Returns how fast they turn, in rad/s, left positive.
 */
export function linesUp(s, steer) {
  const { base, v } = s;
  const speed = Math.hypot(v.x, v.z);
  if (speed < 3 || s.pivot !== 0) return 0;
  let best = MISSES;
  let swing = 0;
  for (let look = 0.4; look < SOON; look += 0.4) {
    const list = railsNear(base.x + v.x * look, base.z + v.z * look);
    if (list === undefined) continue;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (away(r, base.x, base.z, speed * SOON)) continue;
      for (let way = 1; way >= -1; way -= 2) {
        if (!comesTo(s, r, way, SOON)) continue;
        const { left, off, drifts, high, ahead } = end;
        const low = high <= STEP_UP;
        if (!low && (s.lipIn > left || s.lipIn < left - 1)) continue; // no way up, or some other edge that comes long before it
        const time = low ? left : s.lipIn;
        const miss = Math.abs(off + drifts * left);
        if (ahead < 0 || Math.abs(off) > MISSES + 0.3 || miss >= best) continue;
        best = miss;
        const push = clamp(curve(off, drifts, 0, Math.max(0.45, time)), -TURNS, TURNS) * ramp(time, 0.04, 0.2); // m/s² to the right
        swing = -push / speed;
      }
    }
  }
  return swing * (swing * steer > 0 ? 1 - 0.7 * ramp(Math.abs(steer), 0.5, 0.95) : 1); // steering right is negative here
}

/** Skis go where they point, so the feet step over, to be `off` meters nearer to where they should be when they get there. */
function stepsOver(s, off, dt) {
  const o = s.slide;
  const { p } = s;
  o.steps = clamp(o.steps + curve(off, end.drifts + o.steps, 0, end.left) * dt, -MOST, MOST);
  const x = p.x - end.fz * o.steps * dt;
  const z = p.z + end.fx * o.steps * dt;
  if (W.height(x, z) > p.y - 0.3) return; // not into a wall
  p.x = x;
  p.z = z;
}

/**
 * On the snow. Returns the rail once your boots are where it begins, and then `place` and `way` say where. Until then a
 * low start brings you onto its line. On Cruise, one that is too high and has no way up in front of it makes you swerve.
 */
export function startsHere(s, dt, place) {
  const { base, v, f } = s;
  const list = railsNear(base.x + v.x * LOOK, base.z + v.z * LOOK) || railsNear(base.x, base.z);
  if (list === undefined) return null;
  let steps = false;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (away(r, base.x, base.z, 9) || underSnow(s, r)) continue;
    for (let way = 1; way >= -1; way -= 2) {
      if (!comesTo(s, r, way)) continue;
      const { fx, fz, ahead, left, off, drifts, high } = end;
      const then = off + drifts * left;
      if (high > STEP_UP) {
        if (s.help !== 'cruise' || high > 1.7 || s.lipIn < left || ahead < 0 || Math.abs(then) > LEGS + 0.15) continue;
        if (s.crouch > 0.2 && s.limit !== 'real' && left > 0.15) continue; // strong legs may still hop onto it
        steps = true;
        stepsOver(s, off - 0.5 * (then < 0 ? -1 : 1), dt);
        continue;
      }
      const wide = r.kind === 'edge' ? Math.min(0.35, WIDTH[s.help]) : WIDTH[s.help] + r.wide / 2;
      if (Math.abs(then) > wide || left > EARLY + EARLIER[s.help] * Math.abs(off)) continue;
      if (ahead <= 0) {
        if (Math.abs(off) > 0.3) continue;
        nearestOn(r, base.x, base.z, place);
        place.way = way;
        return r;
      }
      steps = true;
      stepsOver(s, off, dt);
      // And you come round, until you go the way it runs.
      const ease = Math.min(1, (3 * dt) / left);
      const speed = Math.hypot(v.x, v.z);
      v.x += (fx * speed - v.x) * ease;
      v.z += (fz * speed - v.z) * ease;
      const back = f.x * fx + f.z * fz < 0 ? -1 : 1;
      set(f, mix(f.x, fx * back, ease), f.y, mix(f.z, fz * back, ease));
      flatten(f, s.n);
    }
  }
  if (!steps) s.slide.steps = 0;
  return null;
}

/** Is there a rail at this point that you would run into? For whoever looks for a free way (marker.js). */
export function railInTheWay(x, z) {
  const list = railsNear(x, z);
  if (list === undefined) return false;
  for (let i = 0; i < list.length; i++) {
    if (away(list[i], x, z, 0.6)) continue;
    nearestOn(list[i], x, z, _now);
    const up = _now.y - W.height(_now.x, _now.z);
    if (_now.past === 0 && Math.abs(_now.t) < 0.6 && up > STEP_UP && up < 1.8) return true;
  }
  return false;
}

/**
 * Anything else is an accident: over its line from one side to the other, or against its end, with its top somewhere
 * between your boots and your head. Slowly it only turns you aside. But if your skis are as good as on it, you are on:
 * then it returns the rail, and `place` says where.
 */
export function runsIntoRail(s, dt, place) {
  const { base, v, p, slide } = s;
  const list = railsNear(base.x, base.z);
  if (list === undefined) return null;
  const flying = s.mode === AIR;
  if (!flying && Math.hypot(v.x, v.z) < WALKS) return null;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if ((flying && r === s.flight.leaves) || underSnow(s, r) || away(r, base.x, base.z, 1.5)) continue;
    nearestOn(r, base.x, base.z, _now);
    if (_now.past !== 0) continue;
    nearestOn(r, base.x - v.x * dt, base.z - v.z * dt, _was);
    const front = _was.past !== 0 && Math.abs(_now.t) < LEGS;
    if (!front && (_was.past !== 0 || _now.t * _was.t >= 0)) continue;
    const up = _now.y - base.y;
    if (up < (flying ? -0.04 : STEP_UP) || up > p.y - base.y + HEAD) continue;
    wayAt(r, _now.s, 1, _d);
    const level = Math.hypot(_d.x, _d.z) || 1;
    const fx = _d.x / level;
    const fz = _d.z / level;
    const along = v.x * fx + v.z * fz;
    const across = Math.sqrt(Math.max(0, v.x * v.x + v.z * v.z - along * along));
    const low = !flying || up > TOUCHES[s.help];
    if (!low) {
      if (Math.abs(along) > ALONG[s.help] * Math.hypot(v.x, v.z)) {
        if (v.y * level - _d.y * along > RISING) continue;
        nearestOn(r, base.x, base.z, place);
        place.way = Math.sign(along);
        return r;
      }
      if (front || s.help === 'cruise') continue; // you lift your feet over it
    }
    let gentle = r === slide.last && s.time - slide.offAt < 1.5 ? SOFT * AGAIN : SOFT;
    if (s.help === 'cruise' && !front) gentle = Math.max(gentle, SHY * Math.hypot(along, across));
    if ((front ? Math.abs(along) : across) > gentle) {
      // How much higher would have been enough?
      slide.up = flying && front ? Math.max(0.05, LEAST[s.help] - (p.y - _now.y)) : up;
      slide.across = (Math.atan2(across, Math.abs(along)) * 180) / Math.PI;
      fall(s, low ? 'shins' : 'across');
      return null;
    }
    bump(s, front, fx, fz, along, dt);
    return null;
  }
  return null;
}

/** Back to the side you came from, and along it from here on. Whoever leans against it keeps going. */
function bump(s, front, fx, fz, along, dt) {
  const { p, v, f, n } = s;
  if (front) {
    p.x -= v.x * dt;
    p.z -= v.z * dt;
  } else {
    const by = _was.t - _now.t + Math.sign(_was.t) * 0.02;
    p.x -= fz * by;
    p.z += fx * by;
  }
  const keeps = front ? -0.22 : 1;
  v.x = fx * along * keeps - (v.x - fx * along) * 0.15;
  v.z = fz * along * keeps - (v.z - fz * along) * 0.15;
  if (front || s.mode === AIR) return;
  const back = f.x * v.x + f.z * v.z < 0 ? -1 : 1;
  addScaled(f, _d, 0.2 * Math.sign(along) * back);
  flatten(f, n);
}
