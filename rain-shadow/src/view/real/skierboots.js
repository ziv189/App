// Keeps the pants outside of the boots. A boot is three round bars here: the shaft, the heel and the foot. Where they are is
// worked out once for each picture, and the graphics chip moves every point of a pant leg that is inside one out of it.

import * as THREE from 'three/webgpu';
import { If, dot, length, max, uint, uniformArray } from 'three/tsl';
import { BONE, PLACES } from '../body/skeleton.js';

// bone, from, to (up, backward, standing straight), how thick: a little more than the boots of art/skier_gear.py
const BARS = [
  ['shin', [0.43, 0.006], [0.20, 0.006], 0.079],
  ['boot', [0.17, 0.028], [0.10, 0.054], 0.069],
  ['boot', [0.14, 0.020], [0.09, -0.130], 0.056],
];
const SHIN = [BONE.shinL, BONE.shinR];
const BOOT = [BONE.bootL, BONE.bootR];

export function makeBoots() {
  const n = BARS.length;
  const ends = Array.from({ length: n * 4 }, () => new THREE.Vector4());
  const list = uniformArray(ends, 'vec4');

  const put = (to, m, o, x, [y, z], r) => to.set(
    m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12],
    m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13],
    m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14],
    r,
  );

  return {
    /** Moves `p` (a variable) out of the boot of the leg it belongs to. `part`: how much it belongs to the left and right leg. */
    out(p, part) {
      If(max(part.x, part.y).greaterThan(0.9), () => {
        const from = part.y.greaterThan(part.x).select(uint(n * 2), uint(0)).toVar();
        for (let k = 0; k < n; k++) {
          const a = list.element(from.add(uint(k * 2))).toVar();
          const b = list.element(from.add(uint(k * 2 + 1))).xyz.sub(a.xyz).toVar();
          const d = p.sub(a.xyz).toVar();
          const away = d.sub(b.mul(dot(d, b).div(dot(b, b)).clamp(0, 1))).toVar();
          const far = length(away).toVar();
          p.addAssign(away.mul(max(a.w.sub(far), 0).div(max(far, 1e-4))));
        }
      });
    },
    /** `m`: all bones of the pose. */
    update(m) {
      for (let s = 0, i = 0; s < 2; s++) {
        for (let k = 0; k < n; k++) {
          const bar = BARS[k];
          const o = (bar[0] === 'shin' ? SHIN : BOOT)[s] * 16;
          const { x } = PLACES[BOOT[s]];
          put(ends[i++], m, o, x, bar[1], bar[3]);
          put(ends[i++], m, o, x, bar[2], bar[3]);
        }
      }
    },
  };
}
