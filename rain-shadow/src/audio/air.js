// Wind and cloth: the speedometer (p.7), and the quiet.
//
// "The air is quiet. At the top there is almost nothing. It all comes back when you land" (p.71).
// Your speed alone only drops by a fifth at the top of a jump, far too little to feel. So in the
// air the wind follows how fast you rise and fall. At the top that is nothing, and on the way
// down it grows, which tells you how soon the ground will be there.

import { mix, ramp, share } from '../sim/vec.js';

export function makeAir(rig, r) {
  const m = {
    arc: 1.5, // how much the wind blows, from the rise and the fall
    hush: 0.5, // how much of it is swallowed
    gone: 0.5, // and how much of it is gone for the moment in which you see where you land
    sliding: 0.5, // on your jacket, after a fall
    cloth: 0.5, // nylon on nylon
    crouch: 0.5, wind: 0.5, tuck: 0.5, // one frame ago
    qx: 0.5, qy: 0.5, qz: 0.5, qw: 1.5, // which way the body was turned one frame ago
  };

  /** How fast the body is turning, rad/s. */
  function spinning(q) {
    const w = Math.min(1, Math.abs(m.qx * q.x + m.qy * q.y + m.qz * q.z + m.qw * q.w));
    m.qx = q.x;
    m.qy = q.y;
    m.qz = q.z;
    m.qw = q.w;
    return r.dt > 0 ? (2 * Math.acos(w)) / r.dt : 0;
  }

  /** How much of the chest faces the way you are going. A body looks down its own -z. */
  function facing(q, v) {
    const x = -2 * (q.x * q.z + q.w * q.y);
    const y = -2 * (q.y * q.z - q.w * q.x);
    const z = -1 + 2 * (q.x * q.x + q.y * q.y);
    return Math.abs(x * v.x + y * v.y + z * v.z) / Math.max(1, r.v);
  }

  function update(s) {
    const { dt, seen, fast, riding } = r;

    // In a small hop the wind only dips. The better the pop, the deeper the quiet (popping.js
    // sets the floor).
    let blows = r.down ? 0.5 : 1;
    if (r.flying) {
      const climbs = ramp(Math.abs(s.v.y), 2.1, 10.2) * (s.v.y < 0 ? 1.15 : 0.9);
      blows = r.floor + (1 - r.floor) * climbs;
    }
    m.arc += (blows - m.arc) * share(dt, r.flying ? 0.08 : 0.05);
    // Powder swallows the wind as well, and just before a lip you hold your breath.
    m.hush += ((riding ? 0.5 * r.on[2] + 0.22 * s.setting : 0) - m.hush) * share(dt, 0.2);
    m.gone += ((r.spot > 0 ? 0.85 : 0) - m.gone) * share(dt, r.spot > 0 ? 0.012 : 0.05);
    const still = m.arc * (1 - m.hush) * (1 - m.gone) * seen;

    // Turning in the air, the jacket makes its own wind: one soft beat for every half turn, so
    // you can count them.
    const turning = spinning(s.q);
    const spin = r.flying ? ramp(turning, 2.5, 11) : 0;
    const front = facing(s.q, s.v);
    const beat = spin * (0.25 + 0.75 * front * front) * seen;

    // Two winds: a low one, and a rush whose pitch climbs with your speed.
    const blow = Math.pow(fast, 1.55) * (1 + 0.2 * r.gust) * still;
    const calm = 0.002 * (1 + 0.5 * r.gust) * seen; // there is always a little, up on a mountain
    const small = riding ? s.crouch : 0;
    rig.wind.set(0.032 * blow * (1 - 0.35 * small) + calm, 150 + 110 * fast);
    const rush = 0.034 * blow * (1 + 0.5 * spin * (front - 0.5)) + 0.006 * beat + 0.5 * calm;
    rig.rush.set(rush, (400 + 620 * fast) * (1 + 0.09 * r.gustHz) * (1 + 0.1 * small));
    // Cloth ripples at speed and goes quiet at the top of a jump (p.25). Crouched, it lies flat.
    const flap = 0.026 * ramp(r.v, 4, 22) * still * (1 - 0.8 * small) * (1 + 0.3 * r.grain);
    rig.flap.set(flap + 0.004 * beat, 1300 + 900 * fast);
    rig.flapSpeed.to(0.6 + 0.55 * fast);

    // Setting down, winding up, folding in the air: nylon on nylon, very quiet.
    const knees = 0.16 * Math.abs(s.crouch - m.crouch);
    const shoulders = 0.38 * Math.max(0, s.wind - m.wind);
    const folding = 0.05 * Math.abs(s.tuck - m.tuck);
    const moved = dt > 0 ? (knees + shoulders + folding) / dt : 0;
    m.crouch = s.crouch;
    m.wind = s.wind;
    m.tuck = s.tuck;
    m.cloth += (Math.min(1, moved) - m.cloth) * share(dt, moved > m.cloth ? 0.02 : 0.07);
    rig.rustle.set(0.008 * m.cloth * (1 + 0.5 * r.grain) * seen, 2300 + 1300 * s.wind);

    // Fallen: you slide along on it.
    const slides = r.down ? Math.min(1, r.v / 10) * ramp(s.downTime, 0.02, 0.14) : 0;
    m.sliding += (slides - m.sliding) * share(dt, 0.05);
    rig.slide.set(0.024 * m.sliding * (1 + 0.45 * r.wobble) * seen, mix(720, 430, r.sand) + 260 * fast);
  }

  function forget(s) {
    m.arc = 1;
    m.hush = m.sliding = m.cloth = m.gone = 0;
    m.crouch = s.crouch;
    m.wind = s.wind;
    m.tuck = s.tuck;
  }

  return { update, forget };
}
