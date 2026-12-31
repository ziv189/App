// Skis on snow. You turn by rolling a ski onto its edge (p.49): the more edge, the tighter the
// curve, until the curve asks for more than the snow can hold and the ski lets go.
//
// Each ski is worked out on its own, so two feet doing different things do different things.

import { RAD } from './numbers.js';
import { clamp, dot, ramp } from './vec.js';

export const EDGE_MAX = 62 * RAD;
const TIGHTEST = 6.8; // metres of turn radius with the ski all the way over
const GRIP = 0.195; // sideways hold, in g, for each point on the bible's ten-point grip scale
const WEDGE = 22 * RAD;

const curve = (edge) => (edge < 0 ? -1 : 1) * Math.pow(Math.abs(edge), 1.2) / TIGHTEST;

/**
 * Fills `out` with the push of the snow (m/s², already divided by mass) and the turning the
 * skis ask for. `s` is the skier, `h` the hands, `help` the help level.
 */
export function onSnow(s, h, help, dt, out) {
  const { v, f, r } = s;
  const way = s.switched ? -1 : 1; // riding backward, travel is the other way
  const press = s.press; // how hard the legs push the skis into the snow, m/s²
  const along = dot(v, f) * way;
  const across = dot(v, r) * way;
  const speed = Math.hypot(along, across);
  const slipAngle = Math.atan2(across, Math.max(0.05, along)); // + when sliding to the right

  // Straight back is a snowplow, back and sideways is a hard stop. Crouched, the stick is
  // already busy choosing the axis of the next trick.
  const upright = 1 - ramp(s.crouch, 0.25, 0.6);
  const steer = (h.rollL + h.rollR) / 2;
  const slow = h.slow * upright;
  const sideways = ramp(Math.abs(steer), 0.25, 0.7);
  const hard = slow * sideways;
  let plow = slow * (1 - sideways);
  if (help.groundSticks === 2) plow = Math.min(Math.max(0, h.rollL * way), Math.max(0, -h.rollR * way));
  const spread = help.groundSticks === 2 ? Math.min(Math.max(0, -h.rollL * way), Math.max(0, h.rollR * way)) : 0;
  s.plow += (plow - s.plow) * Math.min(1, dt / 0.12);
  s.spread += (spread - s.spread) * Math.min(1, dt / 0.25);
  s.hard = hard;

  // On the last metres of a kicker the feet go quiet, so leaning for a trick can't steer you off.
  const quiet = 1 - 0.85 * s.setting;
  const roll = Math.min(1, dt / 0.07);
  s.edgeL += (h.rollL * quiet + s.plow * 0.5 * way - s.edgeL) * roll;
  s.edgeR += (h.rollR * quiet - s.plow * 0.5 * way - s.edgeR) * roll;

  // The outside ski carries more. If only one ski is on edge, most of you is on that one.
  const lean = (s.edgeL + s.edgeR) * 0.5 * way;
  const only = (Math.abs(s.edgeL) - Math.abs(s.edgeR)) * 0.2;
  s.loadL = clamp(0.5 + lean * 0.2 + only, 0.1, 0.9);
  s.loadR = 1 - s.loadL;

  const tips = clamp((h.weightL + h.weightR) / 2, 0, 1);
  const tails = clamp(-(h.weightL + h.weightR) / 2, 0, 1) * (1 - h.slow);
  const tired = 1 - 0.55 * ramp(s.windTime, 1.2, 2.2); // wound up too long, the edges slip
  const loose = s.pivot !== 0 ? 0.12 : 1; // swinging the skis round, they are flat and free
  const gripScale = GRIP * s.surface.grip * tired * loose;
  const holds = press * (0.25 * loose + gripScale); // the most sideways push this snow gives

  let bend = s.loadL * curve(s.edgeL) + s.loadR * curve(s.edgeR);
  bend *= 1 + 0.22 * tips - 0.15 * tails;
  if (help.pickGrab) {
    // Cruise never asks the snow for more than it has.
    const most = (0.82 * holds) / Math.max(4, along * along);
    bend = clamp(bend, -most, most);
  }

  // How fast the skis want to swing round. Turning right is negative.
  let swing = -bend * Math.max(0, along);
  // Loose skis line up with where they are going, more so with weight on the tails.
  swing -= 2.2 * (1 + 0.5 * tails - 0.4 * tips) * slipAngle * ramp(speed, 0.4, 3) * (1 - hard);
  // Slow skis can be twisted round under you as well as rolled.
  swing -= steer * quiet * 0.95 * ramp(speed, 1, 3) * (1 - ramp(speed, 4, 12));
  // Nearly standing: step around on the spot.
  const steps = 1 - ramp(speed, 1, 3.2);
  swing -= steer * quiet * 2.1 * steps * (1 - slow);
  if (hard > 0.02) {
    const goal = -Math.sign(steer) * 82 * RAD;
    const throwIt = clamp((slipAngle - goal) * -6.5, -7.5, 7.5);
    swing += (throwIt - swing) * hard * ramp(speed, 0.8, 2.5);
  }
  out.swing = swing;
  out.swingTime = 0.085;

  // Each ski: friction along it, edge across it.
  out.x = out.y = out.z = 0;
  s.slipL = ski(s, out, -1, s.edgeL, s.loadL, press, gripScale);
  s.slipR = ski(s, out, 1, s.edgeR, s.loadR, press, gripScale);

  // Sideways push asked for, against what there is. At 1 the ski is about to go.
  const asked = Math.abs(bend) * along * along;
  const strain = clamp(asked / Math.max(1, holds), 0, 1.5);
  s.looseL = ramp(strain * (0.6 + 0.8 * s.loadL), 0.72, 1.05) * ramp(speed, 4, 8);
  s.looseR = ramp(strain * (0.6 + 0.8 * s.loadR), 0.72, 1.05) * ramp(speed, 4, 8);

  // The body leans to balance the push it gets, and a little ahead of it.
  const pushed = (out.x * r.x + out.y * r.y + out.z * r.z) * way;
  s.leanGoal = clamp(Math.atan2(pushed, Math.max(4, press)) + 0.12 * steer * quiet * (1 - hard), -1.05, 1.05);
  out.leanSpeed = 11;
}

function ski(s, out, side, edge, load, press, gripScale) {
  const { v, f, r } = s;
  // In a plow the left ski points right and the right ski points left.
  const toe = -side * s.plow * WEDGE;
  const c = Math.cos(toe);
  const n = Math.sin(toe);
  const dx = f.x * c + r.x * n, dy = f.y * c + r.y * n, dz = f.z * c + r.z * n;
  const ax = r.x * c - f.x * n, ay = r.y * c - f.y * n, az = r.z * c - f.z * n;
  const along = v.x * dx + v.y * dy + v.z * dz;
  const across = v.x * ax + v.y * ay + v.z * az;

  // Even a flat ski is stood on a little edge, enough to track where it points.
  const e = Math.abs(edge);
  const bite = press * load * ((s.pivot !== 0 ? 0.04 : 0.25) + gripScale * clamp(0.4 + e / 0.35, 0, 1));
  const slide = Math.abs(across);
  const broken = 1 - 0.38 * ramp(slide, 0.9, 2.8); // once it goes, it holds less
  const sideways = -bite * broken * Math.tanh(across / 0.35);
  const drag = -press * load * s.surface.friction * (1 + 0.5 * e * e) * Math.tanh(along / 0.08);

  out.x += ax * sideways + dx * drag;
  out.y += ay * sideways + dy * drag;
  out.z += az * sideways + dz * drag;
  return across;
}
