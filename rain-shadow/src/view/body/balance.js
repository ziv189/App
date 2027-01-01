// Trunk, hips and knees. The rule that keeps the body honest: the middle of its weight, skis
// included, is where the physics says it is. So nobody ever stands where they would fall over, knees
// that come up push the hips back, arms that go up push the rest down, and a flip turns about the
// right point (p.13: "Bodies move from physics").

import { snowAt } from './here.js';
import {
  addScaled, clamp, copy, cross, dot, length, normalize, ramp, scale, set, share, tilt, vec,
} from '../../sim/vec.js';
import { swingArm } from './arms.js';
import { moveFoot, softer } from './feet.js';
import { aim, along, between, step, trunk } from './frame.js';
import { reach } from './limbs.js';
import { AT } from './poses.js';
import { SIZE } from './skeleton.js';

// Kilos. Body 72, clothes and gear 13. Skis and boots are weight on the ends of the legs (p.46).
const KG = { foot: 5.8, shin: 3.4, thigh: 7.4, hips: 13, chest: 22, head: 6.8, upperArm: 2.2, forearm: 2 };
const ALL = 2 * (KG.foot + KG.shin + KG.thigh + KG.upperArm + KG.forearm) + KG.hips + KG.chest + KG.head;

const _was = vec();

/** The middle of the weight. */
export function placeWeight(b, s, dt, fresh) {
  const { x, m, body, drift } = b;
  const { weight } = b.at;
  copy(_was, weight);
  if (s.mode === 0) {
    copy(weight, s.base);
    addScaled(weight, body.u, s.leg);
  } else copy(weight, s.p);
  // Leaving the snow or landing leaning over, physics starts counting from another point. Fade that out.
  if ((m.left || m.touched || m.stepped) && !fresh) {
    set(drift, _was.x + s.v.x * dt - weight.x, _was.y + s.v.y * dt - weight.y, _was.z + s.v.z * dt - weight.z);
    addScaled(drift, body.u, softer(s.leg) + x[AT.sink]);
    addScaled(drift, body.a, -x[AT.shift]);
    if (length(drift) > 1.3) set(drift, 0, 0, 0);
  } else scale(drift, Math.exp(-dt * 7));
  weight.x += drift.x;
  weight.y += drift.y + b.lift.by;
  weight.z += drift.z;
  b.near = s.mode === 0 || s.mode === 3 ? 1 : s.mode === 2 ? 0 : Math.max(1 - ramp(s.airTime, 0, 0.3), 1 - ramp(s.landIn, 0.02, 0.35));
  addScaled(weight, body.u, -(softer(s.leg) * b.near + x[AT.sink]));
  addScaled(weight, body.a, x[AT.shift]);
}

export function placeTrunk(b) {
  const { x, f, body } = b;
  trunk(f.hips, body, x[AT.hipRoll], x[AT.hipYaw], x[AT.hipPitch]);
  trunk(f.chest, body, x[AT.roll], x[AT.yaw], x[AT.pitch]);
  // Arms swing with the shoulders, but they hang more upright than the chest leans.
  trunk(f.swing, body, x[AT.roll] * 0.6, x[AT.yaw], x[AT.pitch] * 0.18);
  aim(f.head, f.chest, x[AT.look], -x[AT.nod], x[AT.tilt]);
  between(f.neck, f.chest, f.head, 0.45);
}

/** Everything above the hips, placed from them. */
function stack(b) {
  const { x, f, arms } = b;
  const { hips, back, neck, nape, head } = b.at;
  copy(back, hips);
  step(back, f.hips, 0, SIZE.waist, 0);
  copy(neck, back);
  step(neck, f.chest, 0, SIZE.neck, 0);
  copy(nape, neck);
  step(nape, f.neck, 0, SIZE.nape, 0.012);
  copy(head, nape);
  step(head, f.head, 0, SIZE.crown, 0.008);
  for (let i = 0; i < 2; i++) {
    const arm = arms[i];
    const swing = x[AT.swing[i]];
    const high = ramp(swing, 0.9, 2.6);
    copy(arm.root, back);
    // Shoulders come up and forward with the arms.
    step(arm.root, f.chest, arm.side * (SIZE.shoulderHalf - 0.02 * high), SIZE.shoulder + 0.045 * high, 0.03 * Math.sin(clamp(swing, -1.5, 1.6)));
  }
}

const _knee = vec();
const _way = vec();

/** How far each knee leans out to the side: where its ski points, plus a little. Comes round quickly, not at once. */
export function pointKnees(b, dt, fresh) {
  const { x, f } = b;
  for (let i = 0; i < 2; i++) {
    const foot = b.feet[i];
    const out = foot.side * 0.7 * dot(foot.ski.a, f.hips.r) + Math.tan(clamp(x[AT.knee[i]], -0.6, 0.9));
    // Up there skis cross and knees don't, or one would go through the other. In a grab the hand decides where the legs are.
    const want = foot.side * (b.m.mode === 1 ? out + Math.max(0, 0.02 - out) * (1 - b.deepK) : out);
    foot.splay += (want - foot.splay) * (fresh ? 1 : share(dt, 0.03));
  }
}

/** A knee is a hinge across the hips: whichever way the leg goes, it folds forward. `up` lifts it off the snow. */
export function bendLeg(b, i, up = 0) {
  const { f, hipJoint, legs } = b;
  const foot = b.feet[i];
  const j = hipJoint[i];
  copy(j, b.at.hips);
  step(j, f.hips, foot.side * SIZE.hipHalf, 0, 0);
  set(_way, foot.ankle.x - j.x, foot.ankle.y - j.y, foot.ankle.z - j.z);
  normalize(cross(_knee, f.hips.r, _way));
  addScaled(_knee, f.hips.r, foot.splay);
  _knee.y += up;
  return reach(legs[i], j, foot.ankle, _knee);
}

/** Knees stay out of the ground in a tumble. Each one remembers how far it was lifted, so it doesn't jump. */
export function kneesUp(b, dt) {
  for (let i = 0; i < 2; i++) {
    const foot = b.feet[i];
    foot.up *= Math.exp(-dt * 5);
    if (foot.up > 0.02) bendLeg(b, i, foot.up);
    for (let n = 0; n < 9 && under(b.legs[i].mid, 0.07) > 0; n++) {
      foot.up += 0.12;
      bendLeg(b, i, foot.up);
    }
  }
}

const ROUND = 16; // radians a second, seen from the hips: how fast a knee swings round
const _from = vec();

/** Like the elbows in hands.js: a knee comes round, it never flips to the other side. */
export function kneesRound(b, dt) {
  const { r, u, a } = b.f.hips;
  for (let i = 0; i < 2; i++) {
    const foot = b.feet[i];
    const leg = b.legs[i];
    const { points } = foot; // where it pointed in the last picture, in the hips' own arrows
    set(_from, r.x * points.x + u.x * points.y + a.x * points.z, r.y * points.x + u.y * points.y + a.y * points.z, r.z * points.x + u.z * points.y + a.z * points.z);
    if (foot.knows && dt > 0 && 2 - 2 * dot(leg.out, _from) > ROUND * dt * ROUND * dt) reach(leg, b.hipJoint[i], foot.ankle, tilt(_from, leg.out, ROUND * dt));
    foot.knows = true;
    set(points, dot(leg.out, r), dot(leg.out, u), dot(leg.out, a));
  }
}

const _sum = vec();
const _p = vec();
const heavy = (p, kg) => addScaled(_sum, p, kg);
const between_ = (a, c, k) => set(_p, a.x + (c.x - a.x) * k, a.y + (c.y - a.y) * k, a.z + (c.z - a.z) * k);

/** Put the hips where the whole weight ends up in the right place. Three guesses are plenty. */
export function balance(b) {
  const { x, m, f, body, arms, feet, legs, hipJoint, hipsFrom } = b;
  const { weight, hips, back, head } = b.at;
  along(_p, body, hipsFrom.x, hipsFrom.y, hipsFrom.z);
  set(hips, weight.x + _p.x, weight.y + _p.y, weight.z + _p.z);
  for (let n = 0; n < 3; n++) {
    stack(b);
    set(_sum, 0, 0, 0);
    for (let i = 0; i < 2; i++) {
      const arm = arms[i];
      swingArm(arm, f.swing, x, m.round);
      heavy(between_(arm.root, arm.elbow, 0.45), KG.upperArm);
      heavy(between_(arm.elbow, arm.fist, 0.6), KG.forearm);
      bendLeg(b, i);
      heavy(between_(hipJoint[i], legs[i].mid, 0.42), KG.thigh);
      heavy(between_(legs[i].mid, legs[i].end, 0.45), KG.shin);
      heavy(between_(feet[i].at, feet[i].ankle, 0.5), KG.foot);
    }
    copy(_p, hips);
    heavy(step(_p, f.hips, 0, 0.05, 0), KG.hips);
    copy(_p, back);
    heavy(step(_p, f.chest, 0, 0.21, 0.01), KG.chest);
    heavy(head, KG.head);
    scale(_sum, 1 / ALL);
    hips.x += (weight.x - _sum.x) * 1.15;
    hips.y += (weight.y - _sum.y) * 1.15;
    hips.z += (weight.z - _sum.z) * 1.15;
  }
  fitHips(b);
  set(_p, hips.x - weight.x, hips.y - weight.y, hips.z - weight.z);
  set(hipsFrom, dot(_p, body.r), dot(_p, body.u), dot(_p, body.a));
  stack(b);
}

/** How far a foot is from where its leg can put it: + too far away, - too close. Leaves the way in `_p`. */
function misfit(b, i) {
  const { hipJoint, legs, f } = b;
  const foot = b.feet[i];
  copy(hipJoint[i], b.at.hips);
  step(hipJoint[i], f.hips, foot.side * SIZE.hipHalf, 0, 0);
  const j = hipJoint[i];
  set(_p, foot.ankle.x - j.x, foot.ankle.y - j.y, foot.ankle.z - j.z);
  const far = length(_p);
  scale(_p, 1 / Math.max(1e-6, far));
  return far > legs[i].most ? far - legs[i].most : far < legs[i].least ? far - legs[i].least : 0;
}

/** Legs don't stretch. If a foot is out of reach the hips come down to it, if it is in the way they move off. */
function fitHips(b) {
  for (let n = 0; n < 5; n++) {
    let most = 0;
    for (let i = 0; i < 2; i++) {
      const off = misfit(b, i);
      if (off === 0) continue;
      addScaled(b.at.hips, _p, off * 1.01);
      most = Math.max(most, Math.abs(off));
    }
    if (most < 2e-4) return;
  }
}

/** Off the ground the feet are free, so what is left over is theirs. Boots never leave their legs. */
export function fitFeet(b) {
  for (let i = 0; i < 2; i++) {
    const off = misfit(b, i);
    if (off !== 0) moveFoot(b.feet[i], -_p.x * off, -_p.y * off, -_p.z * off);
  }
}

const under = (p, thick) => snowAt(p.x, p.z) + thick - p.y;

/** Head, shoulders and seat stay on top of the snow, however you come down. */
export function keepOut(b, s, dt) {
  const { lift, at, arms } = b;
  let need = 0;
  if (s.mode !== 0 && s.p.y - snowAt(s.p.x, s.p.z) < 1.6) {
    need = Math.max(0, under(at.head, 0.16), under(at.hips, 0.17), under(at.back, 0.17)); // below 0 it would drop the lift at once, and shake
    for (let i = 0; i < 2; i++) need = Math.max(need, under(arms[i].root, 0.11));
  }
  if (need > 0) {
    at.hips.y += need;
    at.weight.y += need;
    for (let i = 0; i < 2; i++) moveFoot(b.feet[i], 0, need, 0);
    stack(b);
  }
  lift.by = s.mode === 0 ? 0 : Math.max(0, lift.by + need - (need > 0 ? 0 : dt * 0.8));
}
