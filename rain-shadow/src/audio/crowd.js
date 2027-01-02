// What you hear of the people at the Bake-Off. They talk, and the more they see, the louder they get: gloves that clap,
// voices, cowbells. While somebody is in the air for a long time they hold their breath. Everything follows one thing
// that also moves the crowd you see (sim/cheer.js).
//
//   crowd.update(shot, dt, now)     once per frame
//   crowd.shout(what, much, now)    'cheer', 'bells', 'ooh', from cheer.on

import { ARCH } from '../sim/land/regions/park-contests.js';
import { gx, gz } from '../sim/land/map.js';
import { makeNeedles } from './shorts.js';

const TABLE = { bell: { of: 8, side: 0.55 }, ooh: { of: 2, side: 0.18 } };
const MIDDLE = { x: gx(ARCH.x + 30), z: gz(ARCH.z) };
const LOUD = { murmur: 0.030, roar: 0.085, claps: 0.050, bell: 0.055, ooh: 0.20 };

export function makeCrowd(ctx, drawings, rig, cheer, random) {
  const { buffer, loop, strand, pan, knob } = rig.make;
  const side = pan(0, rig.air);
  const sides = knob(side.pan, 0, 0.08);
  const talk = strand(loop(buffer('murmur')), side, { kind: 'lowpass', hz: 1500, glide: 0.25 });
  const voices = strand(loop(buffer('roar')), side, { kind: 'lowpass', hz: 1500, glide: 0.11 });
  const gloves = strand(loop(buffer('claps')), side, { kind: 'lowpass', hz: 1500, glide: 0.16 });
  const needles = makeNeedles(ctx, drawings, TABLE, side);
  let ring = 0; // when the next cowbell goes
  let bells = 0; // how many more want to

  return {
    parts: { talk, voices, gloves }, // for tests

    update(shot, dt, now) {
      const { level, close, hush } = cheer;
      if (close <= 0) {
        talk.set(0, 700);
        voices.set(0, 700);
        gloves.set(0, 700);
        return;
      }
      // From far away only the low part of it comes up the hill, from where the stadium lies.
      const hz = 500 + 9500 * close * close;
      const [dx, dz] = [MIDDLE.x - shot.p.x, MIDDLE.z - shot.p.z];
      const far = Math.hypot(dx, dz);
      const right = (dx * shot.r.x + dz * shot.r.z) / (far || 1);
      sides.to(0.6 * right * Math.min(1, Math.max(0, (far - 40) / 80)));
      const still = 1 - 0.9 * hush;
      const up = Math.max(0, (level - 0.22) / 0.78);
      talk.set(LOUD.murmur * close * (0.6 + 0.9 * Math.min(1, level * 2.5)) * (1 - 0.6 * up) * still, hz);
      voices.set(LOUD.roar * close * up ** 1.4 * still, hz);
      gloves.set(LOUD.claps * close * Math.min(1, up * 1.5) * still, hz);
      if (now < ring || hush > 0.5) return;
      // One or two never stop ringing, and when there is a reason, everybody who has one joins in.
      const much = bells > 0 ? 1 : up;
      ring = now + (0.05 + random() * 0.16) / Math.max(0.03, much);
      if (bells > 0) bells--;
      if (much > 0.08) needles.play(needles.bell, now + 0.01, LOUD.bell * close * (0.25 + 0.75 * random()) * (0.4 + 0.6 * much), 0.72 + random() * 0.62, Math.min(9000, hz));
    },

    shout(what, much, now) {
      if (what === 'bells') bells = Math.max(bells, Math.round(4 + 14 * much));
      if (what === 'ooh') needles.play(needles.ooh, now, LOUD.ooh * much, 0.95 + random() * 0.1, 600 + 4000 * cheer.close);
      ring = Math.min(ring, now + 0.1);
    },
  };
}
