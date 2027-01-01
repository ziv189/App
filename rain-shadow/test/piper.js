// Somebody in a pipe who steers like a person: hold the stick to one side until you are over the edge, then to the other.
// It waits until there are walls on both sides and then only knows which way was last. `sloppy` are hands that come late and early.

import { AIR, GROUND } from '../src/sim/legs.js';
import { height, pipeAt } from '../src/sim/world.js';

const _flow = { fx: 0, fz: 0 };

/**
 * @param pump crouch in the bend and let go at the edge
 * @param pop how long before the edge the crouch is let go, on average (s)
 * @param sloppy 0 a machine, 1 an ordinary evening
 * @param turn when the other way is pressed: 'apex' in the middle of the air, 'land' after touching down
 * @param amount how far the stick goes
 */
export function piper({ first = -1, pump = true, pop = 0.02, sloppy = 0, random = Math.random, turn = 'apex', wait = 0.1, amount = 1, wind = 0, dir = 0, sticks = 1, hold = 0, tuck = null } = {}) {
  if (sticks === 2) turn = 'land'; // two sticks are two feet up there, and they have to come home
  const bell = (s) => s * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()) * sloppy;
  let side = first;
  let was = GROUND;
  let plan = null;
  let inside = -1; // since when
  const next = () => ({ off: 0.05 + Math.abs(bell(0.16)) + hold, switchAt: 0.5 + bell(0.15), late: bell(0.05), size: Math.min(1, amount * (1 - Math.abs(bell(0.18)))) });
  plan = next();
  return (pad, s, t) => {
    if (s.mode === AIR && was !== AIR && s.airTime < 0.05 && s.flight.wall) {
      plan.air = true;
      plan.side = side;
      plan.turned = false;
    }
    if (s.mode === GROUND && was === AIR && plan.air) plan = { ...next(), air: false };
    was = s.mode;
    if (inside < 0 && pipeAt(s.base.x, s.base.z, _flow)) inside = t;
    if (inside < 0 || t < inside + wait) return;
    let x = side;
    if (s.mode === AIR && s.flight.wall) {
      // The thumb stays a moment, comes off, and goes over to the other side.
      const whole = s.airTime + s.landIn;
      if (s.airTime < plan.off) x = sticks === 2 ? 0 : plan.side;
      else if (s.airTime < whole * plan.switchAt) x = 0;
      else if (!plan.turned) {
        plan.turned = true;
        side = -plan.side;
        x = turn === 'apex' ? side : 0;
      } else x = turn === 'apex' ? side : 0;
      if (tuck && s.airTime > tuck[0] && s.airTime < tuck[1]) pad.lt = pad.rt = tuck[2] ?? 0.8;
      if (s.landIn < 0.2) pad.lt = pad.rt = 0.4;
    } else if (s.mode === GROUND) {
      // Down when the bend begins to press, up at the edge.
      if (pump && (s.steep > 0 || s.press > 16)) plan.low = true;
      if (plan.low && (s.v.y > 0 && s.steep > 0 ? s.lipIn : 9) > pop + plan.late) pad.lt = pad.rt = 1;
      if (wind && s.lipIn < wind && s.v.y > 0) pad[(dir || side) > 0 ? 'rb' : 'lb'] = 1;
    }
    if (sticks === 2 && s.mode === GROUND) {
      // With a stick for every foot nobody holds you back. So look where you are going, and take the sticks back in time.
      pipeAt(s.base.x, s.base.z, _flow);
      const ahead = s.v.x * _flow.fx + s.v.z * _flow.fz;
      const aside = s.v.z * _flow.fx - s.v.x * _flow.fz;
      const up = Math.sqrt(s.v.y * s.v.y + aside * aside) * Math.sign(aside || x);
      const off = x * 62 - Math.atan2(s.steep > 0.5 ? up : aside, ahead) * 57.3;
      x = s.v.y > 1 && s.steep > 0.9 && s.lipIn < 0.3 + plan.late ? 0 : Math.max(-0.75, Math.min(0.75, off / 30));
    }
    pad.lx = x * plan.size;
    if (sticks === 2) pad.rx = pad.lx;
  };
}

/** Write down every air out of a pipe. `top` is how high the skis get over the deck right next to them, which falls with the pipe. */
export function hits(list) {
  let now = null;
  return (s, t) => {
    if (s.mode === AIR && s.flight.wall && !now) {
      now = { t, vy: s.v.y, v: Math.hypot(s.v.x, s.v.y, s.v.z), y0: s.p.y, x0: s.p.x, top: 0, under: s.flight.below, deck: false };
    }
    if (now && s.mode === AIR) {
      const { inX, inZ } = s.flight;
      now.top = Math.max(now.top, s.base.y - height(s.p.x - inX * 1.9, s.p.z - inZ * 1.9));
      now.deck = s.flight.deck;
      now.low = s.flight.below;
      now.air = s.airTime;
    }
    if (now && s.mode !== AIR) {
      Object.assign(now, { fell: s.mode === 2, why: s.mode === 2 ? s.why : '', name: s.last.name, grade: s.last.grade, drop: s.last.drop, along: Math.hypot(s.p.x - now.x0), ny: s.n.y, switched: s.switched, off: s.last.off });
      if (now.air > 0.25) list.push(now);
      now = null;
    }
  };
}
