// A simple picture where a dive is still to come: an iris in its color, all the way.

import { Fn, length, smoothstep, uniform, vec3, vec4 } from 'three/tsl';
import { eye } from './eye.js';
import { clamp, mix, smooth } from './plate.js';
import { LONG, SHORT } from './when.js';

export function standIn(plate, into, tint) {
  const u = Object.fromEntries(['pupil', 'awake', 'zoom', 'blur', 'disc', 'hole'].map((k) => [k, uniform(0)]));
  const quad = plate.over(Fn(() => {
    const c = eye(plate.fan, plate.p, u).toVar();
    const seen = smoothstep(u.disc, u.disc.mul(0.9), length(plate.p)).mul(c.w.mul(u.hole).add(u.hole.oneMinus())).toVar();
    return vec4(plate.shown(c.rgb.mul(vec3(...tint))).mul(seen), seen);
  })());
  return {
    into, LONG, SHORT,
    hides: (t, shots) => t > shots.iris + 0.08 && t <= shots.out,
    draw(t, shots, beat) {
      if (t < shots.iris - 0.07) return;
      const out = clamp((t - shots.out) / (shots.end - shots.out));
      plate.time.value = t;
      u.disc.value = mix(0.06, 1.35, smooth(-0.07, 0.07, t - shots.iris));
      u.pupil.value = 0.215 - 0.012 * beat;
      u.awake.value = clamp((t - shots.iris) / 0.4);
      u.zoom.value = out > 0 ? (0.02 + 1.3 * out ** 2.1) / 0.215 : 1;
      u.hole.value = out > 0 ? 1 : 0;
      if (out > 0) u.disc.value = u.zoom.value * 0.215 * 4;
      plate.put(quad, out === 0 && t > shots.iris + 0.08);
    },
    warmUp() { plate.put(quad, false); },
  };
}
