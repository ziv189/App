// Skis one lane of the rail yard the way a person would: rolls in, crouches, lets go somewhere around the edge, and does
// on the rail whatever it is told. Import this before anything else that loads the world.

import { spot, WAY } from './railyard.js';
import { makePad } from '../src/sim/hands.js';
import { AIR, DOWN, GROUND, RAIL, Skier } from '../src/sim/skier.js';
import { STEP } from '../src/sim/numbers.js';

export { AIR, DOWN, GROUND, RAIL };

/**
 * `from` meters after the lip (so below 0), `off` meters to the right of the lane, `turned` degrees to the right of it.
 * `letGo` is seconds after the lip, null rides in without crouching. `wind` is how long a bumper is held before it lets
 * go too: above 0 the left one. `hands(pad, s, t)` has the pad while you are on a rail, with t the seconds on it, and
 * `air(pad, s, t)` on the way off.
 */
export function slide(o = {}) {
  const { lane = 'flat', help = 'session', limit = 'real', speed = 8, from = -12, off = 0, turned = 0, switched = false } = o;
  const { letGo = 0, wind = 0, squeeze = 0.85, hands, air, before, seconds = 8, after = 0.7, watch, setup } = o;
  const s = new Skier();
  s.help = help;
  s.limit = limit;
  const at = spot(lane, from, off);
  const a = (turned * Math.PI) / 180;
  const way = [WAY[0] * Math.cos(a), -Math.sin(a)];
  const nose = switched ? -1 : 1;
  s.stand(at.x, at.z, way[0] * nose, way[1] * nose);
  s.roll(way[0] * speed, 0, way[1] * speed);
  const told = [];
  let t = 0;
  s.on = (type, x, y, z) => told.push({ t, type, a: x, b: y, c: z, why: s.why, speed: s.speed, turn: s.slide.turn, at: s.slide.at });
  if (setup) setup(s);
  const pad = makePad();
  let lip = NaN;
  let touched = false;
  let done = NaN;
  let out = 0; // seconds on the way off
  for (let i = 0; i < seconds / STEP; i++) {
    t = i * STEP;
    for (const k in pad) pad[k] = 0;
    if (Number.isNaN(lip) && s.mode === AIR) lip = t;
    if (s.mode === RAIL) {
      touched = true;
      out = 0;
    } else if (touched && s.mode === AIR) out += STEP;
    if (!touched && s.mode !== DOWN) {
      const since = Number.isNaN(lip) ? -s.lipIn : t - lip;
      if (letGo !== null && t > 0.15 && since < letGo) pad.lt = pad.rt = squeeze;
      if (wind && since > letGo - Math.abs(wind) && since < letGo) pad[wind > 0 ? 'lb' : 'rb'] = 1;
      if (before) before(pad, s, t, since);
    } else if (hands && s.mode === RAIL) hands(pad, s, s.slide.time);
    else if (air && touched && s.mode === AIR) air(pad, s, out);
    s.step(pad);
    if (watch) watch(s, t, told);
    if (Number.isNaN(done) && told.some((e) => e.type === 'fall' || (e.type === 'land' && (touched || t > 4)))) done = t;
    if (t - done > after) break;
  }
  const first = (type) => told.find((e) => e.type === type);
  const fall = first('fall');
  const on = first('rail');
  const landed = told.find((e) => e.type === 'land' && e.c && on && e.t > on.t);
  return { s, told, on, fall, landed, offs: told.filter((e) => e.type === 'offrail'), ons: told.filter((e) => e.type === 'rail'), name: landed?.c ?? '', why: fall?.why ?? '', lip };
}

/** Somebody who keeps their balance with a fifth of a second of reaction, and not very exactly. */
export function balancer(random, { late = 0.2, gain = 1, keys = false } = {}) {
  const seen = [];
  return (pad, s) => {
    seen.push([s.slide.tip, s.slide.tips]);
    const then = seen[seen.length - 1 - Math.round(late / STEP)];
    if (!then) return;
    const wrong = then[0] + then[1] * 0.3;
    const x = Math.abs(wrong) < 0.06 ? 0 : -wrong * 1.5 * gain * (0.8 + 0.4 * random());
    pad.lx = pad.rx = keys ? Math.sign(x) : Math.max(-1, Math.min(1, x));
  };
}
