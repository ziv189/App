// Posts, lamps and boxes: the plain things.

import { makeSample, height, railsNear, sample } from '../../sim/world.js';
import { stand } from './pile.js';

const DEG = 180 / Math.PI;
const _s = makeSample();

/** Which way the pressed snow is from here, as a compass way, or null if there is none. That is where a lamp looks. */
function toRun(x, z) {
  for (const far of [5, 10, 16]) {
    let ex = 0;
    let ez = 0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      sample(x + Math.sin(a) * far, z - Math.cos(a) * far, _s);
      if (_s.surface.id > 1 && _s.surface.id !== 18) continue; // neither groomed nor salted nor raked
      ex += Math.sin(a);
      ez -= Math.cos(a);
    }
    if (Math.hypot(ex, ez) > 0.8) return Math.atan2(ex, -ez) * DEG;
  }
  const near = railsNear(x, z);
  return near ? Math.atan2(near[0].x[0] - x, z - near[0].z[0]) * DEG : null;
}

export function drawPost(pile, p) {
  const r = p.trunk;
  if (p.tone === 'wood' && r < 0.16) pile.box(stand(p.x, p.y, p.z, (Math.abs(p.x * 7 + p.z * 13)) % 90), -r, r, -0.4, p.height, -r, r, p.tone);
  else pile.pole([p.x, p.y - 0.6, p.z], [p.x, p.y + p.height, p.z], r, p.tone, r > 0.25 ? 9 : 6, p.height > 5 ? r * 0.7 : r);
  if (/lamp|light/.test(p.name)) drawLamp(pile, p);
}

/** Two floodlights that look down at the snow beside them. In a street, where there is no run, a lamp hangs over it. */
function drawLamp(pile, p) {
  const way = toRun(p.x, p.z);
  const top = p.y + p.height;
  if (way === null) {
    const o = stand(p.x, top, p.z, 0);
    pile.box(o, -0.24, 0.24, 0, 0.1, -0.24, 0.24, 'dark', true);
    pile.box(o, -0.17, 0.17, -0.22, 0, -0.17, 0.17, 'snow', true);
    return;
  }
  pile.box(stand(p.x, top, p.z, way), -0.04, 0.04, -0.08, 0, -0.75, 0.75, 'dark', true);
  const o = stand(p.x, top - 0.06, p.z, way, -38);
  for (const t of [-0.52, 0.52]) {
    pile.box(o, -0.06, 0.1, -0.2, 0.2, t - 0.27, t + 0.27, 'dark', true);
    pile.box(o, 0.1, 0.12, -0.16, 0.16, t - 0.23, t + 0.23, 'snow', true);
  }
}

/** `long` runs the way it faces, `wide` across. `lean` tips its top back, or lifts the front of something flat. */
export function drawBox(pile, b) {
  if (!(b.high > 0) || !(b.long > 0) || !(b.wide > 0)) return;
  const o = stand(b.x, b.y, b.z, b.faces, b.lean);
  // What stands on a slope goes down into it on the low side, instead of hanging in the air there.
  let low = 0;
  if (!b.lean && Math.abs(height(b.x, b.z) - b.y) < 0.08) {
    for (const s of [-0.5, 0.5]) {
      for (const t of [-0.5, 0.5]) {
        const x = o.x + o.f[0] * s * b.long + o.r[0] * t * b.wide;
        const z = o.z + o.f[2] * s * b.long + o.r[2] * t * b.wide;
        low = Math.min(low, height(x, z) - b.y - 0.05);
      }
    }
  }
  pile.box(o, -b.long / 2, b.long / 2, Math.max(low, -4), b.high, -b.wide / 2, b.wide / 2, b.tone, low === 0);
}
