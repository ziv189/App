// The clothes were hung in four poses: standing upright like on the owner's sheet, rolling along with bent knees, folded up, and with
// both arms held away. Here the bones say how near each leg, each arm and the trunk are to the last three. What is left of 1 stands.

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

// How the joints are bent in the four poses, in degrees (art/skier_hang.py): knees, hips, the upper arm away from the trunk, elbows.
const KNEE = [3, 68, 126];
const HIPS = [5, 45, 106];
const AWAY = [10, 34, 92];
const ELBOW = [17, 42, 90];
/** From one to the next in an even pace: cloth that is half way bent hangs half way between. */
const way = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));

/** Fills the four limbs, `ride`, `deep` and `long` from 0 to 1 each, and the trunk. */
export function bends(m, limbs, trunk) {
  const ride = limbs.ride.value;
  const deep = limbs.deep.value;
  const long = limbs.long.value;
  let hips = 0;
  let arms = 0;
  let moved = 0;
  for (let i = 0; i < 2; i++) {
    const s = SIDES[i];
    const knee = corner(m, s.thigh, s.shin);
    const elbow = corner(m, s.upper, s.fore);
    const away = corner(m, BONE.chest, s.upper);
    const low = way(knee, KNEE[1], KNEE[2]);
    deep.setComponent(i, low);
    ride.setComponent(i, way(knee, KNEE[0], KNEE[1]) * (1 - low));
    long.setComponent(i, 0);
    const up = ramp(away, AWAY[1], AWAY[2]);
    const folded = way(elbow, ELBOW[1], ELBOW[2]) * (1 - 0.6 * up) * (1 - up);
    const busy = Math.max(way(away, AWAY[0], AWAY[1]), way(elbow, ELBOW[0], ELBOW[1]));
    long.setComponent(i + 2, up);
    deep.setComponent(i + 2, folded);
    ride.setComponent(i + 2, busy * (1 - up - folded));
    hips += corner(m, BONE.pelvis, s.thigh) / 2;
    arms += up / 2;
    moved += busy / 2;
  }
  trunk.deep.value = way(hips, HIPS[1], HIPS[2]) * (1 - 0.5 * arms);
  trunk.long.value = 0.8 * arms * (1 - trunk.deep.value);
  trunk.ride.value = Math.max(way(hips, HIPS[0], HIPS[1]), 0.5 * moved) * (1 - trunk.deep.value - trunk.long.value);
}

/** Bones that only the gloves need, behind those of the pose: two fists, then two rows of knuckles on each hand. */
export const HANDS = 6;
const MOST = Math.PI / 6;
const KNUCKLES = [-0.082, -0.11]; // meters under the wrist, as in art/skier_bones.py
const CLOSE = [1.05, 1.15]; // radians that a joint bends from open to closed
const SIDES_OF = ['L', 'R'].map((s, i) => ({ hand: BONE[`hand${s}`] * 16, pole: BONE[`pole${s}`] * 16, place: PLACES[BONE[`pole${s}`]], wrist: PLACES[BONE[`hand${s}`]], side: i ? 1 : -1 }));
const closed = [0, 0];

/** One bone more, turned by `angle` about the line from thumb to little finger, at a joint of the glove standing straight. */
function bent(out, from, to, x, y, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (let k = 0; k < 3; k++) {
    const r = out[from + k];
    const u = out[from + 4 + k];
    const a = r * c + u * s;
    const b = u * c - r * s;
    out[to + k] = a;
    out[to + 4 + k] = b;
    out[to + 8 + k] = out[from + 8 + k];
    out[to + 12 + k] = out[from + 12 + k] + r * x + u * y - a * x - b * y;
  }
  out[to + 15] = 1;
}

/**
 * The fist is a bone of its own, which only the glove needs. Without poles it is the end of the arm. With them it turns half
 * way with the pole it holds, as far as a wrist can. Then the fingers: open while they swing, and closed round a ski or a pole.
 * Writes six more matrices behind the others.
 */
export function fists(m, out, from, holding, poles, dt) {
  for (let i = 0; i < 2; i++) {
    const { hand: h, pole: p, place, wrist, side } = SIDES_OF[i];
    const o = from + i * 16;
    if (poles) {
      const x = -m[p + 4], y = -m[p + 5], z = -m[p + 6]; // the way the pole points
      const up = m[h + 4] * x + m[h + 5] * y + m[h + 6] * z;
      const back = m[h + 8] * x + m[h + 9] * y + m[h + 10] * z;
      const turn = Math.max(-MOST, Math.min(MOST, -0.6 * Math.atan2(up, back)));
      const c = Math.cos(turn);
      const s = Math.sin(turn);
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
    } else for (let k = 0; k < 16; k++) out[o + k] = m[h + k];
    const want = poles ? 1 : holding[i];
    closed[i] += (want - closed[i]) * (dt > 0 ? 1 - Math.exp(-dt * 16) : 1);
    bent(out, o, o + 32, wrist.x, wrist.y + KNUCKLES[0], -side * CLOSE[0] * closed[i]);
    bent(out, o + 32, o + 64, wrist.x, wrist.y + KNUCKLES[1], -side * CLOSE[1] * closed[i]);
  }
}
