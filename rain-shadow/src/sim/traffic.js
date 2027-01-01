// Meeting something that moves (land/movers.js). On top of it you can ski, in its way you can't stay. It never stops for
// anybody, but it never traps anybody either: whatever it touches is pushed out to the side.

import { addScaled } from './vec.js';
import { DOWN } from './legs.js';
import { fall } from './tumble.js';
import * as W from './world.js';

const BODY = 0.28; // half as wide as you are
const HURTS = 2.6; // m/s between you and it

export function meetMovers(s) {
  const { p, v } = s;
  const m = W.moverAt(p.x, p.z, BODY);
  if (!m || p.y > m.y + m.high - 0.05 || p.y < m.y - 0.5) return;
  const dx = p.x - m.x;
  const dz = p.z - m.z;
  const on = dx * m.fx + dz * m.fz;
  const aside = dz * m.fx - dx * m.fz;
  const outOn = m.long / 2 + BODY - Math.abs(on);
  const outAside = m.wide / 2 + BODY - Math.abs(aside);
  // Out by the nearest way.
  const ends = outOn < outAside;
  const way = Math.sign(ends ? on : aside) || 1;
  const nx = (ends ? m.fx : -m.fz) * way;
  const nz = (ends ? m.fz : m.fx) * way;
  const by = (ends ? outOn : outAside) + 0.02;
  p.x += nx * by;
  p.z += nz * by;
  const into = -((v.x - m.vx) * nx + (v.z - m.vz) * nz);
  if (into <= 0) return;
  v.x += nx * into * 1.25;
  v.z += nz * into * 1.25;
  if (into < HURTS || s.mode === DOWN) return;
  s.met = m.name;
  fall(s, 'hit');
  addScaled(v, s.n, 0.8);
}
