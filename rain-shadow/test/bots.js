// Bots that play like people do: they look at the skier sixty times a second and press things.
// Shared by the tests, the camera tool and the recorded test run.

const GROUND = 0;
const AIR = 1;

/** Keeps the skier on the middle line, the way anybody would. */
export function aim(pad, s, targetZ = s.marker.z, gain = 0.12) {
  const off = s.base.z - targetZ; // + is to the skier's left when facing west
  pad.lx = Math.max(-1, Math.min(1, (off + s.v.z * 0.9) * gain));
}

/**
 * Hits the jump once: push, crouch, wind up for `hold` seconds, lean (x, y) in the last quarter
 * second, let go `late` seconds after the lip, tuck and grab in the air, soft knees, ride out.
 */
export function hit(o = {}) {
  const { late = 0, crouchAt = 1.4, squeeze = 0.95, soft = true, pushes = 1, hold = 0, dir = 1, x = 0, y = 0, tuck = null, grab = null, feet = null, shoulder = null } = o;
  return (pad, s, m, t) => {
    if (s.mode === GROUND && !m.flew) {
      const n = m.pushed || 0;
      if (n < pushes && t > 0.2 + n * 0.6) {
        pad.push = 1;
        if (!m.down) {
          m.pushed = n + 1;
          m.down = true;
        }
      } else m.down = false;
      if (s.lipIn > 0.9) aim(pad, s);
      const wait = late < 0 ? s.lipIn > -late : true;
      if (t > crouchAt && wait && !m.let) pad.lt = pad.rt = squeeze;
      else if (t > crouchAt) m.let = true;
      if (hold && s.lipIn < hold) pad[dir > 0 ? 'lb' : 'rb'] = 1;
      if ((x || y) && s.lipIn < 0.25) {
        pad.lx = pad.rx = x;
        pad.ly = pad.ry = y;
      }
    } else if (s.mode === AIR && !m.let) {
      if (s.airTime < late) pad.lt = pad.rt = squeeze;
      else m.let = true;
    }
    if (s.mode === AIR && m.let) {
      m.flew = true;
      const a = s.airTime;
      if (tuck && a > tuck[0] && a < tuck[1]) pad.lt = pad.rt = tuck[2] ?? 0.8;
      if (grab && a > grab[1] && a < grab[2]) for (const k of grab[0].split(' ')) pad[k] = 1;
      if (feet && a > 0.2 && s.landIn > 0.35) [pad.lx, pad.ly, pad.rx, pad.ry] = feet;
      if (shoulder && a > shoulder[1] && a < shoulder[2]) pad[shoulder[0]] = 1;
      if (soft && s.landIn < 0.22) pad.lt = pad.rt = 0.4;
    }
    if (s.mode === GROUND && m.flew) {
      m.out = (m.out || 0) + 1 / 60;
      aim(pad, s);
    }
  };
}

/** Linked turns down the groomed run. */
export function carve({ size = 0.8, period = 2.2, wait = 2.5 } = {}) {
  return (pad, s, m, t) => {
    if (t < wait - 0.1 && (t * 1.7) % 1 < 0.2) pad.push = 1;
    if (t > wait) pad.lx = size * Math.sign(Math.sin(((t - wait) * 2 * Math.PI) / period));
  };
}

/** Get going, then hold these controls. */
export function hold({ after = 3, until = 99, pad: keys = {}, pushes = 3 } = {}) {
  return (pad, s, m, t) => {
    if (t < pushes * 0.6 && (t * 1.7) % 1 < 0.2) pad.push = 1;
    if (t > after && t < until) Object.assign(pad, keys);
  };
}

export const bots = {
  straight: (o) => hit(o),
  hit,
  carve,
  hold,
  stand: () => () => {},
};
