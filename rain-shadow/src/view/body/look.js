// Where the skier looks (p.44: "At about 900 degrees the landing comes into view"). Down the hill and into
// the turn on the ground; in the air at the spot where the skis are going to come down.

import { addScaled, clamp, copy, length, mix, ramp, scale, set, vec } from '../../sim/vec.js';
import { seen } from './frame.js';
import { AT } from './poses.js';
import { steelAt } from './steel.js';

const _to = vec();
const _way = vec();
const _up = vec();
const _at = { left: 0, up: 0 };

export function lookAhead(b, s) {
  const { wish } = b;
  set(_to, s.v.x, s.v.y, s.v.z);
  const speed = length(_to);
  if (s.mode === 1) {
    const t = Math.max(0.12, s.landIn);
    set(_to, s.v.x * t, s.v.y * t - 4.9 * t * t - 0.9, s.v.z * t);
  } else if (s.mode === 3) {
    // Down the rail, a second ahead, or past its end as soon as that is near.
    steelAt(clamp(speed, 4, 9), _to, _way, _up);
    const { head } = b.at;
    set(_to, _to.x - head.x, _to.y - head.y + 0.25, _to.z - head.z);
  } else if (speed > 1.5) {
    scale(_to, 14 / speed);
    _to.y -= 1.6;
    addScaled(_to, s.r, clamp(-s.swing * 3.2, -5, 5)); // into the turn, before the skis get there
  } else {
    copy(_to, s.f);
    scale(_to, 14);
    _to.y -= 1.2;
  }
  const far = length(_to);
  if (far > 1e-3) scale(_to, 1 / far);
  seen(_at, b.f.chest, _to);
  // A neck only goes so far. What lies behind is left alone.
  const can = 1 - ramp(Math.abs(_at.left), 1.7, 2.5);
  // Round and over, the eyes only half follow. Then the head finds the snow it is going to land on, and stays on it.
  const { finds } = b.m;
  const blind = s.mode === 1 ? ramp(Math.abs(b.m.spin) + b.m.tumble, 1.5, 4) * ramp(s.landIn, 0.3, 0.45) : 0;
  const eyes = can * (s.mode === 2 ? 0.1 : mix(mix(0.82, 0.4, blind), 1, finds));
  const most = 1.35 + 0.15 * finds;
  wish[AT.look] = clamp(wish[AT.look] * (1 - mix(0.4, 1, finds) * can) + clamp(_at.left, -most, most) * eyes, -most, most);
  wish[AT.nod] = clamp(wish[AT.nod] - clamp(_at.up, -0.9, 0.95) * eyes, -0.85, 0.75);
}
