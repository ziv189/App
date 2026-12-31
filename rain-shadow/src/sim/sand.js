// Skis on sand. Nothing here is borrowed from snow (p.49 and p.50).
//
//   Keep the skis flat, lean, and wait. The turn arrives late and drifts wide.
//   Every turn costs speed you can't easily win back.
//   Flat sand stops you like a hand on your chest.
//   Bury a tip and you go over the front.

import { RAD } from './numbers.js';
import { justGoing } from './setup.js';
import { clamp, dot, ramp } from './vec.js';

export const SAND_LEAN = 33 * RAD;
const TIGHTEST = 6.6;

export function onSand(s, h, help, dt, out) {
  const { v, f, r } = s;
  const way = s.switched ? -1 : 1;
  const press = s.press;
  const along = dot(v, f) * way;
  const across = dot(v, r) * way;
  const speed = Math.hypot(along, across);
  const slipAngle = Math.atan2(across, Math.max(0.05, along));

  const quiet = 1 - 0.85 * s.setting;
  const steer = ((h.rollL + h.rollR) / 2) * quiet;

  // You lean first. The skis only follow the lean, which itself takes its time.
  s.leanGoal = steer * SAND_LEAN * ramp(speed, 0.5, 4);
  out.leanSpeed = 6.6;
  const lean = clamp((s.lean * way) / SAND_LEAN, -1.1, 1.1);
  const bend = (Math.sign(lean) * Math.pow(Math.abs(lean), 1.3)) / TIGHTEST;

  let swing = -bend * along * 1.25;
  swing -= 1.1 * slipAngle * ramp(speed, 1, 4);
  swing -= lean * 0.75 * ramp(speed, 1, 3) * (1 - ramp(speed, 5, 13));
  swing -= steer * 1.7 * (1 - ramp(speed, 0.8, 2.4));
  out.swing = swing;
  out.swingTime = 0.18;

  // Feet stay flat and close. A little roll shows, no edge bites.
  const roll = Math.min(1, dt / 0.16);
  s.edgeL += (lean * 0.28 - s.edgeL) * roll;
  s.edgeR += (lean * 0.28 - s.edgeR) * roll;
  s.loadL = clamp(0.5 + lean * way * 0.08, 0.2, 0.8);
  s.loadR = 1 - s.loadL;
  s.plow *= 1 - Math.min(1, dt / 0.1);
  s.spread *= 1 - Math.min(1, dt / 0.1);
  s.hard = 0;

  // Weight a little back is the stance (p.49). The help levels stand that way for you, except
  // when you press the tips on purpose.
  const pressed = h.weightL + h.weightR > 0 && justGoing(s) ? 0 : ((h.weightL + h.weightR) / 2) * (1 - s.setting); // at the brink the stick is for leaning
  const stance = help.pickGrab ? -0.4 : help.groundSticks === 1 ? -0.26 : -0.16;
  const tips = pressed > 0.25 && s.crouch < 0.3 && help.pickGrab ? 0.1 : pressed + stance * (1 - Math.max(0, pressed));
  // The bottom of a face pushes the tips down by itself, harder the faster you hit it.
  const scoop = clamp(press / Math.max(4, 9.81 * s.n.y) - 1.12, 0, 1.6);
  const digGoal = ramp(tips + scoop * 0.55, 0.42, 1.0) * ramp(speed, 3, 8);
  s.dig += (digGoal - s.dig) * Math.min(1, dt / 0.09);

  // Slab ride (p.51): slash hard across a steep face and a sheet of it comes loose. Stay on top,
  // skis roughly downhill, and it carries you for up to three seconds before it breaks up.
  const steep = Math.hypot(s.n.x, s.n.z) > 0.5;
  if (steep && speed > 6 && Math.abs(slipAngle) > 0.75 && Math.abs(steer) > 0.9 && s.slab === 0 && s.time - s.slabbed > 4) s.kickSlab();
  if (s.slab > 0) {
    s.slab = Math.max(0, s.slab - dt);
    if ((!steep && s.speed > 3.2) || Math.abs(slipAngle) > 1.1) s.slab = 0;
    if (s.slab === 0 && s.carpet) s.on('slab', 0);
    s.carpet &&= s.slab > 0;
  }
  const riding = ramp(s.slab, 0, 0.5);

  // Friction works against the way you move, whichever way the skis point.
  const sin = Math.sin(slipAngle);
  const mu = s.surface.friction * (1 - 0.42 * riding) * (1 + 0.95 * sin * sin + 0.34 * lean * lean + 1.4 * s.dig - 0.05 * clamp(-tips, 0, 1));
  const l = 1 / Math.max(1e-6, speed);
  const drag = -press * mu * Math.tanh(speed / 0.06);
  // What turns you is the bank of sand that builds under the skis, and it gives.
  const bank = -press * 0.74 * (1 - 0.2 * riding) * Math.tanh(across / 2.1);
  out.x = v.x * l * drag + r.x * way * bank;
  out.y = v.y * l * drag + r.y * way * bank;
  out.z = v.z * l * drag + r.z * way * bank;

  s.slipL = across;
  s.slipR = across;
  s.looseL = s.looseR = ramp(s.dig, 0.35, 0.9);
}
