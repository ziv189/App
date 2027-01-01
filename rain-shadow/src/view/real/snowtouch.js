// Everything of the skier that touches the snow: skis, gloves, the tips of the poles, and in a fall the whole body. Each is
// handed on as a box that was pushed along since the last picture (snowdig.js does the digging).

import { ramp, clamp } from '../../sim/vec.js';
import * as W from '../../sim/world.js';
import { depthOf, snowOf } from './snowdepth.js';

const HALF = 0.84; // half the length of a ski that is on the snow
const SOFTEST = 0.17; // how deep a flat ski goes in powder (snowdepth.js)

export function makeTouch(dig) {
  const skis = [0, 1].map(() => ({ on: false, x: 0, z: 0, ax: 0, az: 0 })); // where each ski was in the last picture, and its direction
  const dots = Array.from({ length: 12 }, () => ({ on: false, x: 0, z: 0 })); // the same for everything round

  /** `deep` is how deep the edge goes, `roll` how far the ski is tipped to the right. */
  function ski(s, i, { at, ski: { a }, roll }, deep, hit) {
    const was = skis[i];
    if (deep > 0) {
      const level = Math.hypot(a.x, a.z) || 1;
      const slides = (s.v.x * -a.z + s.v.z * a.x) / level / Math.max(1, s.speed); // to its right, as a part of its speed
      const to = clamp(slides * 3 - Math.sin(roll) * 0.9, -1, 1);
      const same = was.on && Math.hypot(was.x - at.x, was.z - at.z) < 1.2; // and not put down somewhere else
      const turned = same ? clamp((was.az * a.x - was.ax * a.z) / level / level, -0.3, 0.3) : 0;
      dig.touch(
        at.x + a.x * 0.03, at.z + a.z * 0.03, a.x, a.z, same ? was.x - at.x : 0, same ? was.z - at.z : 0, HALF, 0.05 + 0.01 * hit,
        deep, Math.tan(roll) * 0.8, snowOf(s.surface).aside, to, 0.06 + 0.5 * Math.abs(slides) + 0.01 * s.speed, 0.16, turned,
      );
      was.ax = a.x;
      was.az = a.z;
    }
    was.on = deep > 0;
    was.x = at.x;
    was.z = at.z;
  }

  /** Something round, `r` in radius, with its middle at p. With weight on it, it goes `deep` into the snow. */
  function dot(s, k, p, r, deep) {
    const was = dots[k];
    const rests = ramp(r + 0.07 - (p.y - W.height(p.x, p.z)), 0, 0.07);
    const on = rests * deep > 0.002;
    if (on) {
      const same = was.on && Math.hypot(was.x - p.x, was.z - p.z) < 1.2;
      const still = s.speed < 0.3;
      dig.touch(
        p.x, p.z, still ? 1 : s.v.x, still ? 0 : s.v.z, same ? was.x - p.x : 0, same ? was.z - p.z : 0, r * 0.95, r * 0.8,
        deep * rests, 0, 0.6, 0, r + 0.02 * s.speed, r * 0.7,
      );
    }
    was.on = on;
    was.x = p.x;
    was.z = p.z;
  }

  const lift = (list) => {
    for (let i = 0; i < list.length; i++) list[i].on = false;
  };

  /** `hit`: 0 to 1 right after a landing. `pose` is the body as it is drawn (body/pose.js). */
  function press(s, hit, pose) {
    const snow = snowOf(s.surface);
    if (snow === null || s.mode === 1 && s.hand === 0 || s.mode === 3) {
      lift(skis);
      lift(dots);
      return;
    }
    dig.strength(snow.holds, snow.stands);
    const soft = Math.min(1, snow.flat / SOFTEST);
    const { feet, arms, at, cloth } = pose;
    for (let i = 0; i < 2; i++) {
      const foot = feet[i];
      const high = foot.at.y - W.height(foot.at.x, foot.at.z);
      if (s.mode === 0) ski(s, i, foot, high > 0.14 ? 0 : depthOf(s, i === 0 ? -1 : 1, hit), hit);
      else ski(s, i, foot, s.mode === 2 ? ramp(0.1 - high, 0, 0.08) * (0.012 + 0.09 * soft) : 0, 0);
      dot(s, i, arms[i].fist, 0.06, 0.01 + 0.07 * soft);
      dot(s, 2 + i, cloth.poles[i].tip, 0.02, s.speed > 4 ? 0.006 + 0.016 * soft : 0.03 + 0.1 * soft); // stuck in, or only dragged along
    }
    if (s.mode === 2) {
      dot(s, 4, at.hips, 0.19, 0.02 + 0.17 * soft);
      dot(s, 5, at.back, 0.18, 0.016 + 0.14 * soft);
      dot(s, 6, at.neck, 0.17, 0.014 + 0.12 * soft);
      dot(s, 7, at.head, 0.14, 0.012 + 0.1 * soft);
      dot(s, 8, arms[0].elbow, 0.06, 0.01 + 0.07 * soft);
      dot(s, 9, arms[1].elbow, 0.06, 0.01 + 0.07 * soft);
    } else for (let k = 4; k < 10; k++) dots[k].on = false;
  }

  return {
    press,
    clear() {
      lift(skis);
      lift(dots);
    },
  };
}
