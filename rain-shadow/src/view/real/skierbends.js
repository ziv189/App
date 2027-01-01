// The clothes were hung in Blender in three poses: rolling along with bent knees, folded up, and stretched out with both arms
// held away. Here the bones say how far each leg, each arm and the trunk are from the first of them to one of the other two.

import { ramp } from '../../sim/vec.js';
import { BONE, PLACES } from '../body/skeleton.js';

const DEG = 180 / Math.PI;

/** Degrees between the directions in which two bones point up. */
function corner(m, a, b) {
  const i = a * 16 + 4;
  const j = b * 16 + 4;
  const d = m[i] * m[j] + m[i + 1] * m[j + 1] + m[i + 2] * m[j + 2];
  return Math.acos(Math.min(1, Math.max(-1, d))) * DEG;
}

const SIDES = ['L', 'R'].map((s) => ({ thigh: BONE[`thigh${s}`], shin: BONE[`shin${s}`], upper: BONE[`upperArm${s}`], fore: BONE[`forearm${s}`] }));

/** Fills the four limbs, `deep` and `long` from 0 to 1 each, and the trunk. */
export function bends(m, limbs, trunk) {
  const deep = limbs.deep.value;
  const long = limbs.long.value;
  let hips = 0;
  let arms = 0;
  let legs = 0;
  for (let i = 0; i < 2; i++) {
    const s = SIDES[i];
    const knee = corner(m, s.thigh, s.shin);
    const elbow = corner(m, s.upper, s.fore);
    const away = corner(m, BONE.chest, s.upper);
    const up = ramp(away, 36, 92);
    deep.setComponent(i, ramp(knee, 68, 126));
    long.setComponent(i, ramp(knee, 68, 12));
    deep.setComponent(i + 2, ramp(elbow, 42, 92) * (1 - 0.6 * up));
    long.setComponent(i + 2, up);
    hips += corner(m, BONE.pelvis, s.thigh) / 2;
    arms += up / 2;
    legs += ramp(knee, 68, 12) / 2;
  }
  trunk.deep.value = ramp(hips, 46, 106) * (1 - 0.5 * arms);
  trunk.long.value = 0.65 * arms + 0.35 * legs;
}

const MOST = Math.PI / 6;
const HANDS = ['L', 'R'].map((s) => ({ hand: BONE[`hand${s}`] * 16, pole: BONE[`pole${s}`] * 16, place: PLACES[BONE[`pole${s}`]] }));

/**
 * The fist is a bone of its own, which only the glove needs: it turns half way with the pole it holds, as far as a wrist can.
 * Writes two more matrices behind the others, left and right.
 */
export function fists(m, out, from) {
  for (let i = 0; i < 2; i++) {
    const { hand: h, pole: p, place } = HANDS[i];
    const x = -m[p + 4], y = -m[p + 5], z = -m[p + 6]; // the way the pole points
    const up = m[h + 4] * x + m[h + 5] * y + m[h + 6] * z;
    const back = m[h + 8] * x + m[h + 9] * y + m[h + 10] * z;
    const turn = Math.max(-MOST, Math.min(MOST, -0.6 * Math.atan2(up, back)));
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const o = from + i * 16;
    for (let k = 0; k < 3; k++) {
      const r = m[h + k];
      const u = m[h + 4 + k];
      const b = m[h + 8 + k];
      out[o + k] = r;
      out[o + 4 + k] = c * u + s * b;
      out[o + 8 + k] = c * b - s * u;
      const at = m[p + k] * place.x + m[p + 4 + k] * place.y + m[p + 8 + k] * place.z + m[p + 12 + k];
      out[o + 12 + k] = at - (out[o + k] * place.x + out[o + 4 + k] * place.y + out[o + 8 + k] * place.z);
    }
    out[o + 15] = 1;
  }
}
