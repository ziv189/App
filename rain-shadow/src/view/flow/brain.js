// Slices through a head, seen from above, one after the other from behind the eyes up to the crown, the way a doctor leafs
// through them. They jump, nothing is mixed in between. And in the middle of it something blue lights up, in single spots at
// first, which run together.

import { Fn, abs, cos, exp, float, length, max, mix, saturate, sin, smoothstep, sqrt, vec2, vec3, vec4 } from 'three/tsl';
import { hills } from './dots.js';
import { BLACK } from './eye.js';

export const SLICES = 13;
/** Two wings in the middle of it, full of water: where, how large, how tilted. */
const WINGS = [[0.03, 0.045, 0.014, 0.055, 0.35], [0.045, -0.05, 0.017, 0.06, -0.5]];
const line = (d, w) => exp(d.div(w).pow(2).negate());

/** `z` is the height in the head, 0 to 1, `glow` how much of it is awake. */
export const brain = (at, { z, glow }) => Fn(() => {
  const p = at.toVar();
  const x = p.x.toVar();
  const y = p.y.toVar();
  const side = abs(x.add(hills(vec2(y.mul(9).add(z.mul(40)), z.mul(20))).x.sub(0.5).mul(0.012))).toVar();
  const sign = x.greaterThan(0).select(float(0), float(7.3)).toVar(); // the halves are alike, not the same
  const size = sqrt(saturate(max(z.sub(0.35), 0).div(0.68).pow(2).oneMinus())).mul(0.3).toVar();
  // Narrow at the forehead, wide at the back.
  const r = length(vec2(side.mul(smoothstep(-0.05, 0.3, y).mul(0.22).add(1)), y.add(0.01).div(mix(1.2, 1.12, z)))).add(1e-5).toVar();
  const way = p.div(max(length(p), 1e-5));
  const s = r.div(max(size, 0.001)).add(hills(way.mul(4).add(z.mul(3))).x.sub(0.5).mul(0.03)).toVar();

  const grain = hills(p.mul(420).add(z.mul(900))).w.sub(0.5).toVar();
  const skin = line(s.sub(1.0), 0.022).mul(0.95).add(line(s.sub(0.925), 0.011).mul(0.3).mul(hills(way.mul(30).add(z.mul(9))).y.mul(1.4)));
  const skull = skin.add(smoothstep(0.97, 0.985, s).mul(smoothstep(1.03, 1.01, s)).mul(0.25));

  const inner = mix(0.87, 0.5, smoothstep(0.74, 1, z)).toVar();
  const q = s.div(inner).toVar();
  const bent = hills(vec2(side.mul(14).add(z.mul(4)), y.mul(14).add(sign))).toVar();
  const near = vec2(side.add(bent.x.sub(0.5).mul(0.07)), y.add(bent.y.sub(0.5).mul(0.07))).toVar();
  const f = hills(near.mul(24).add(vec2(z.mul(5).add(sign), z.mul(7)))).x.toVar();
  const g = hills(near.mul(47).add(vec2(sign, z.mul(11)))).y.toVar();
  // Dark lines where the hills cross their middle: the folds. They lie at the rim, and toward the middle it is smooth.
  const deep = smoothstep(0.42, 0.98, q).toVar();
  const folds = smoothstep(0, 0.13, abs(f.sub(0.5))).mul(0.62).add(smoothstep(0, 0.16, abs(g.sub(0.5))).mul(0.38));
  const cloud = hills(vec2(side.mul(8), y.mul(8).add(z.mul(4)))).z.toVar();
  const tone = mix(cloud.mul(-0.3).add(0.86), folds.mul(0.86).add(0.06), deep.mul(0.85)).mul(grain.mul(0.16).add(1)).toVar();
  tone.mulAssign(smoothstep(0.1, 0.34, length(vec2(side.mul(1.3), y.add(0.1)))).mul(0.5).add(0.5)); // darker where the stem is
  tone.mulAssign(smoothstep(1, 0.955, q));
  tone.mulAssign(mix(1, smoothstep(0.002, 0.008, side), smoothstep(0.09, 0.19, abs(y).add(z.mul(0.1))))); // the gap between the halves
  const open = smoothstep(0.22, 0.06, abs(z.sub(0.42))).toVar();
  for (const [cx, cy, wide, high, tilt] of WINGS) {
    const dx = side.sub(cx);
    const dy = y.sub(cy);
    const e = length(vec2(dx.mul(Math.cos(tilt)).sub(dy.mul(Math.sin(tilt))).div(wide), dx.mul(Math.sin(tilt)).add(dy.mul(Math.cos(tilt))).div(high))).add(bent.z.sub(0.5).mul(0.5)).toVar();
    tone.mulAssign(open.mul(0.95).mul(smoothstep(1.1, 0.8, e)).oneMinus());
    tone.addAssign(open.mul(0.3).mul(line(e.sub(1.15), 0.1)));
  }
  tone.mulAssign(mix(1, 0.4, smoothstep(0.66, 1, z)));

  const heat = exp(side.sub(0.062).pow(2).div(0.0024).add(y.sub(0.01).pow(2).div(0.015)).negate()).add(exp(side.pow(2).div(0.0006).add(y.add(0.09).pow(2).div(0.004)).negate()).mul(0.8)).mul(smoothstep(1, 0.9, q));
  const blot = heat.mul(f.mul(0.8).add(g.mul(0.9)).add(0.2)).toVar();
  const from = mix(1.25, 0.42, glow).toVar();
  const lit = smoothstep(from, from.add(0.04), blot).toVar();
  const rim = smoothstep(from.sub(0.15), from, blot).mul(lit.oneMinus()).toVar();

  const c = vec3(0.94, 0.97, 1.04).mul(tone.mul(lit.oneMinus()).mul(rim.mul(-0.6).add(1)).add(skull)).toVar();
  c.addAssign(vec3(0.02, 0.1, 0.95).mul(lit).mul(f.mul(0.6).add(0.75)));
  c.addAssign(vec3(0.06, 0.55, 0.85).mul(rim));
  return vec4(c.add(BLACK), 1);
})();
