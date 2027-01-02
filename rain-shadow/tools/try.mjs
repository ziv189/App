// Ski a line on the map without a browser and read what happened.
//
//   node tools/try.mjs <place> [--way "x,z x,z ..."] [--speed 12] [--pop] [--hold 0.4] [--help feet] [--seconds 30]
//                      [--from "x,z,faces,speed"] [--draw out.png] [--size 0.25]
//
// It starts where the map would drop you and follows the map points in --way, or simply keeps going the way it faces.
// --pop crouches before every edge and lets go at it, --hold winds up for so many seconds, --speed brakes above so many m/s.
// The answer is one line for everything that happened: where, how fast, how long in the air, what it was called and why
// it went wrong. `ride()` is there for scripts.

import { Skier } from '../src/sim/skier.js';
import { makePad } from '../src/sim/hands.js';
import * as W from '../src/sim/world.js';
import { arrow } from '../src/sim/land/frames.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const MODES = ['rides', 'flies', 'fell', 'rail'];

/**
 * `way` are map points. `hands(pad, s, t)` can press more, after the rider has decided. `keep` is a list that gets what was pressed
 * in every step, for somebody who wants to ski exactly the same once more. Returns { s, events, run, seconds }.
 */
export function ride({ place = null, from = null, way = null, speed = Infinity, pop = false, hold = 0, dir = 1, help = 'session', limit = 'real', seconds = 30, hands = null, keep = null, stop = null, tour = false }) {
  const s = new Skier();
  s.help = help;
  s.limit = limit;
  const pad = makePad();
  const events = [];
  const run = [];
  let t = 0;
  const say = (what, more = '') => events.push({ t, what, more, X: Math.round(mapX(s.p.x) * 10) / 10, Z: Math.round(mapZ(s.p.z) * 10) / 10, up: s.p.y + 2260, speed: s.speed });
  if (place) s.goTo(place, true);
  if (from) {
    const [fx, fz] = arrow(from[2]);
    s.stand(gx(from[0]), gz(from[1]), fx, fz);
    if (from[3]) s.roll(fx * from[3], 0, fz * from[3]);
  }
  s.on = (type, a, b, c) => {
    if (type === 'land' && b) say('lands', `${c}, ${s.last.air.toFixed(2)} s in the air, ${s.last.far.toFixed(1)} m far, ${s.last.drop.toFixed(1)} m drop, ${b}`);
    else if (type === 'fall') say('falls', s.why);
    else if (type === 'takeoff') say('leaves', a > 0 ? 'popped' : '');
    else if (['rail', 'offrail', 'plant', 'splash'].includes(type)) say(type, [a, b, c].filter((v) => v !== undefined).join(' '));
  };
  const points = way ? way.map(([X, Z]) => [gx(X), gz(Z)]) : [[s.p.x + s.f.x * 2000, s.p.z + s.f.z * 2000]];
  points.unshift([s.p.x, s.p.z]);
  let leg = 1;
  const steps = Math.round(seconds * 240);
  for (let i = 0; i < steps; i++) {
    for (const k in pad) pad[k] = 0;
    // Look some way ahead along the line, and lean toward it.
    while (leg < points.length - 1) {
      const [ax, az] = points[leg - 1];
      const [bx, bz] = points[leg];
      if ((s.p.x - bx) * (bx - ax) + (s.p.z - bz) * (bz - az) < 0 && Math.hypot(s.p.x - bx, s.p.z - bz) > 2) break;
      leg++;
    }
    const [ax, az] = points[leg - 1];
    const [bx, bz] = points[leg];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const on = clamp(((s.p.x - ax) * (bx - ax) + (s.p.z - az) * (bz - az)) / l + Math.max(5, s.speed * 0.9), 0, leg === points.length - 1 ? 1e9 : l);
    const gox = ax + ((bx - ax) * on) / l - s.p.x;
    const goz = az + ((bz - az) * on) / l - s.p.z;
    const v = Math.hypot(s.v.x, s.v.z);
    const way_ = s.switched ? -1 : 1;
    const vx = v > 1 ? s.v.x : s.f.x * way_;
    const vz = v > 1 ? s.v.z : s.f.z * way_;
    const off = Math.atan2(vx * goz - vz * gox, vx * gox + vz * goz); // + the line is to the right
    if (s.mode === 0) {
      if (s.lipIn > 0.35) pad.lx = clamp(off * 2.6, -1, 1);
      if (s.speed < 5 && s.time - s.lastPush > 0.62 && s.speed < speed) pad.push = 1;
      if (s.speed > speed && s.lipIn > 0.6) {
        pad.ly = -1;
        pad.lx = clamp(pad.lx, -0.24, 0.24);
      }
      if (pop && s.lipIn < 0.7 && s.lipIn > 0.012) pad.lt = pad.rt = 0.95;
      if (hold && s.lipIn < hold) pad[dir > 0 ? 'lb' : 'rb'] = 1;
    } else if (s.mode === 1 && s.landIn < 0.2) pad.lt = pad.rt = 0.4;
    hands?.(pad, s, t);
    keep?.push({ ...pad });
    s.step(pad);
    t += 1 / 240;
    if (i % 12 === 0) run.push([s.p.x, s.p.z, s.mode]);
    if (stop?.(s, t)) break;
    if (tour) continue;
    if (events.at(-1)?.what === 'falls' && s.mode === 0 && s.going > 0) break;
    if (!way && !stop && t > 3 && s.speed < 0.4 && s.mode === 0) break;
    if (way && leg === points.length - 1 && Math.hypot(s.p.x - points.at(-1)[0], s.p.z - points.at(-1)[1]) < 6) break;
  }
  say('ends', MODES[s.mode]);
  return { s, events, run, seconds: t };
}

if (process.argv[1]?.endsWith('try.mjs')) {
  const args = process.argv.slice(2);
  const take = (name) => {
    const i = args.indexOf(`--${name}`);
    return i < 0 ? null : args.splice(i, 2)[1];
  };
  const flag = (name) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 && Boolean(args.splice(i, 1));
  };
  const points = (v) => v && v.trim().split(/\s+/).map((p) => p.split(',').map(Number));
  const pop = flag('pop');
  const [way, speed, hold, dir, help, seconds, from, draw, size] = ['way', 'speed', 'hold', 'dir', 'help', 'seconds', 'from', 'draw', 'size'].map(take);
  const r = ride({ place: args[0] || null, from: from && from.split(',').map(Number), way: points(way), speed: speed ? Number(speed) : Infinity, pop, hold: Number(hold || 0), dir: Number(dir || 1), help: help || 'session', seconds: Number(seconds || 30) });
  for (const e of r.events) console.log(`${e.t.toFixed(2).padStart(6)} s  ${e.what.padEnd(7)} at ${e.X}, ${e.Z}, ${e.up.toFixed(1)} m up, ${(e.speed * 3.6).toFixed(0)} km/h  ${e.more}`);
  if (draw) {
    const { chart } = await import('./chart.mjs');
    const xs = r.run.map((p) => mapX(p[0]));
    const zs = r.run.map((p) => mapZ(p[1]));
    const [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const room = 30;
    chart({ X: (a + b) / 2, Z: (c + d) / 2, wide: b - a + 2 * room, high: d - c + 2 * room, size: size ? Number(size) : Math.max(0.15, (Math.max(b - a, d - c) + 2 * room) / 1400), out: draw, runs: [r.run] });
  }
}
