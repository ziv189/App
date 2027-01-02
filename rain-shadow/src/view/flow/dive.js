// The dive of the second level: into the goggles, the eye, the brain that lights up, the heart between the ribs, and out through the pupil again,
// back to where you were. All of it is always one long fall toward the middle of the picture.
//
// It is drawn over the finished picture of the game, as what the screen shows, without the film. While it covers everything the
// mountain isn't drawn at all, so the dive costs less than skiing. Everything in here is made once, behind the opening photo.

import { Fn, length, smoothstep, uniform, vec4 } from 'three/tsl';
import { brain, SLICES } from './brain.js';
import { eye } from './eye.js';
import { makeChest } from './heart.js';
import { clamp, mix, smooth } from './plate.js';
import { LONG, lub, pulse, SHORT } from './when.js';

/** `plate` is what it is drawn with (plate.js). */
export function makeDive({ fan, room, time, p, shown, over, put }) {
  const u = Object.fromEntries(['pupil', 'awake', 'zoom', 'blur', 'z', 'glow', 'near', 'light', 'beat', 'early', 'since', 'ago', 'hole', 'disc', 'soft', 'wide'].map((k) => [k, uniform(0)]));
  // `disc`: first the eye is only to be seen in a circle in the middle of the goggles.
  const sight = { pupil: u.pupil, awake: u.awake, zoom: u.zoom, blur: u.blur };
  const quads = {
    eye: over(Fn(() => {
      const c = eye(fan, p, sight).toVar();
      const seen = smoothstep(u.disc, u.disc.sub(u.soft), length(p)).mul(c.w.mul(u.hole).add(u.hole.oneMinus())).toVar();
      return vec4(shown(c.rgb.mul(u.light)).mul(seen), seen);
    })()),
    brain: over(Fn(() => vec4(shown(brain(p.div(u.near), { z: u.z, glow: u.glow }).rgb.mul(u.light)), 1))()),
  };
  const chest = makeChest({ beat: u.beat, early: u.early, since: u.since, ago: u.ago, hole: u.wide, shown, room });

  /** One slice of the brain, `k` of the way up, so large. */
  function slice(k, near) {
    const z = (Math.min(SLICES - 1, Math.floor(k * SLICES)) + 0.5) / SLICES;
    u.z.value = z;
    u.glow.value = smooth(0.2, 0.52, z) * smooth(0.94, 0.74, z);
    u.near.value = near;
  }

  const dive = {
    into: 'goggles', LONG, SHORT,
    chest, // the next dive looks at it too
    /** Does it hide the whole mountain at this moment? */
    hides: (t, shots) => t > shots.iris + 0.08 && t <= shots.out,

    /** `t` seconds in, by the times in `shots`. `beat` is the heart, 0 to 1, and `since` the seconds since it last thumped. */
    draw(t, shots, beat, since, aspect) {
      const s = t - shots.iris;
      time.value = t;
      u.light.value = 1;
      u.hole.value = 0;
      const eyes = shots.brain - shots.iris;
      const brains = shots.ribs - shots.brain;
      if (t < shots.brain) {
        // The pupil shuts quickly, then we fall into it.
        const quick = eyes / 0.55;
        const into = clamp((s - 0.36 * quick) / (0.19 * quick));
        u.pupil.value = mix(0.46, 0.215, 1 - Math.exp(-Math.max(0, s + 0.06) / (0.11 * quick))) - 0.012 * beat;
        u.awake.value = clamp((s + 0.04) / (0.42 * quick));
        u.zoom.value = 1 + 0.05 * clamp(s / eyes) + 5.2 * into ** 2.6;
        u.blur.value = 0.16 * smooth(0.1, 0.7, into);
        u.disc.value = mix(0.06, 1.35, smooth(-0.07, 0.07, s));
        u.soft.value = 0.04;
        if (into > 0.35 && brains > 0) { // and deep down in there already is what comes next
          u.hole.value = 1;
          u.light.value = smooth(0.35, 1, into);
          slice(0.02, 0.18 + 0.5 * into ** 2);
          put(quads.brain, true);
          u.light.value = 1;
          put(quads.eye, false);
        } else if (s > -0.07) put(quads.eye, dive.hides(t, shots));
      } else if (t < shots.ribs) {
        const k = (t - shots.brain) / brains;
        slice(k, 1.02 + 0.34 * k);
        u.light.value = smooth(0, 0.06, k + 0.03);
        put(quads.brain, true);
      } else {
        const k = (t - shots.ribs) / (shots.out - shots.ribs);
        const out = clamp((t - shots.out) / (shots.end - shots.out));
        u.beat.value = beat;
        u.since.value = since;
        u.early.value = pulse(t - lub(shots) + 0.1);
        u.ago.value = t - lub(shots) > since + 0.1 ? t - lub(shots) : 9;
        // In the dark of the heart a pupil opens, and behind it is the mountain.
        const wide = (u.wide.value = out > 0 ? 0.02 + 1.3 * out ** 2.1 : 0);
        chest.look(k, aspect);
        put(chest, false);
        if (out <= 0) return;
        u.pupil.value = 0.215;
        u.zoom.value = wide / 0.215;
        u.awake.value = 1;
        u.blur.value = 0.1 * smooth(0.5, 1, out);
        u.hole.value = 1;
        u.disc.value = wide * 4;
        u.soft.value = wide * 1.6;
        u.light.value = 1 - 0.5 * smooth(0.5, 1, out);
        put(quads.eye, false);
      }
    },

    /** The body came from a scan, and has to come over the net. */
    load: chest.load,

    /** Draw every shot once, so that nothing has to be prepared later. */
    warmUp() {
      chest.look(0, 1.6);
      for (const quad of [quads.brain, quads.eye, chest]) put(quad, false);
    },
  };
  return dive;
}
