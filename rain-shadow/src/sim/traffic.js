// Meeting something that moves (land/movers.js). On top of it you can ski, in its way you can't stay. It never stops for
// anybody, but it never traps anybody either: whatever it touches is pushed out to the side.

import { addScaled } from './vec.js';
import { AIR, DOWN } from './legs.js';
import { travel } from './marker.js';
import { fall } from './tumble.js';
import * as W from './world.js';

const BODY = 0.28; // half as wide as you are
const HURTS = 2.6; // m/s between you and it
const UNDER = 4; // meters: lower than that under it there is a bridge over your head, and it can't touch you
const DARK = 3.5; // meters before the mouth of the tunnel
const ASIDE = 0.7; // how much of a push from its front goes to the side

export function meetMovers(s) {
  const { p, v } = s;
  if (s.under !== null && s.under.leads) intoTheTunnel(s, s.under);
  const m = W.moverAt(p.x, p.z, BODY);
  if (!m || p.y > m.roof(p.x, p.z) - 0.05 || p.y < m.y - UNDER) return;
  const dx = p.x - m.x;
  const dz = p.z - m.z;
  const on = dx * m.fx + dz * m.fz;
  const aside = dz * m.fx - dx * m.fz;
  const outOn = m.long / 2 + BODY - Math.abs(on);
  const outAside = m.wide / 2 + BODY - Math.abs(aside);
  // Out by the nearest way.
  const ends = outOn < outAside;
  const way = Math.sign(ends ? on : aside) || 1;
  let nx = (ends ? m.fx : -m.fz) * way;
  let nz = (ends ? m.fz : m.fx) * way;
  const by = (ends ? outOn : outAside) + 0.02;
  p.x += nx * by;
  p.z += nz * by;
  if (ends) {
    // Its front doesn't push you along in front of it. It knocks you off the track, to the side you are on already.
    const side = Math.sign(aside) || 1;
    const k = 1 / Math.hypot(1, ASIDE);
    nx = (nx - m.fz * side * ASIDE) * k;
    nz = (nz + m.fx * side * ASIDE) * k;
  }
  const into = -((v.x - m.vx) * nx + (v.z - m.vz) * nz);
  if (into <= 0) return;
  s.metAt = Math.hypot(v.x - m.vx, v.z - m.vz);
  v.x += nx * into * 1.25;
  v.z += nz * into * 1.25;
  if (into < HURTS || s.mode === DOWN) return;
  s.met = m.name;
  fall(s, 'hit');
  addScaled(v, s.n, 0.8);
}

/**
 * Whoever is still on the roof where the train goes into the mountain comes out at the other station. "The doors open at
 * the other" (lift.js) also for those who never sat down.
 */
function intoTheTunnel(s, m) {
  if (s.mode === AIR || s.mode === DOWN || s.going > 0 || Math.abs(m.v) < 0.5) return;
  const on = m.s + (s.p.x - m.x) * m.fx + (s.p.z - m.z) * m.fz; // meters along the track
  if (on < m.mouth + DARK && m.v < 0) travel(s, m.leads);
}
