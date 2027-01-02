// Writes the finished pose as one row of matrices, sixteen numbers per bone, ready for the graphics
// chip. Bones that sit inside a bend (waist, elbow, knee) are half way between their neighbours, so
// cloth goes round the corner instead of breaking.

import { copy, set, vec } from '../../sim/vec.js';
import { moveCuff } from './cloth.js';
import { between, makeFrame, stand, step } from './frame.js';
import { bendOf } from './limbs.js';
import { BONE, PLACES, SIZE } from './skeleton.js';

const OTHER_SIDE = BONE.upperArmR - BONE.upperArmL;

const _p = vec();
const _u = vec();
const _mid = makeFrame();
const _end = makeFrame();
const _thigh = makeFrame();
const _shin = makeFrame();

/** One bone: how it is turned, where its joint is, and how much thicker it is from front to back. */
function bone(b, index, frame, p, thick = 1) {
  const { bones, origin } = b;
  const { r, u, a } = frame;
  const o = index * 16;
  const place = PLACES[index];
  const zx = -a.x * thick, zy = -a.y * thick, zz = -a.z * thick;
  bones[o] = r.x;
  bones[o + 1] = r.y;
  bones[o + 2] = r.z;
  bones[o + 4] = u.x;
  bones[o + 5] = u.y;
  bones[o + 6] = u.z;
  bones[o + 8] = zx;
  bones[o + 9] = zy;
  bones[o + 10] = zz;
  // Undo where the bone was when the shape was made right here, so nobody has to do it again.
  bones[o + 12] = p.x - origin.x - (r.x * place.x + u.x * place.y + zx * place.z);
  bones[o + 13] = p.y - origin.y - (r.y * place.x + u.y * place.y + zy * place.z);
  bones[o + 14] = p.z - origin.z - (r.z * place.x + u.z * place.y + zz * place.z);
  bones[o + 15] = 1;
}

export function writeBones(b, s, dt) {
  const { f, at, cloth, arms } = b;
  copy(b.origin, s.p); // everything is measured from here, so far from home nothing shakes
  bone(b, BONE.pelvis, f.hips, at.hips);
  between(_mid, f.hips, f.chest);
  bone(b, BONE.belly, _mid, at.back);
  bone(b, BONE.chest, f.chest, at.back);
  bone(b, BONE.neck, f.neck, at.neck);
  bone(b, BONE.head, f.head, at.nape);
  bone(b, BONE.chain, cloth.chain.frame, cloth.chain.at);
  copy(_p, at.neck);
  step(_p, f.chest, 0, 0, -0.07);
  const { move } = cloth.hood;
  set(_p, _p.x + move.x, _p.y + move.y, _p.z + move.z);
  between(_mid, f.chest, f.head, 0.2);
  bone(b, BONE.hoodDown, _mid, _p);
  bone(b, BONE.hemFront, cloth.flaps[0].frame, cloth.flaps[0].at);
  bone(b, BONE.hemBack, cloth.flaps[1].frame, cloth.flaps[1].at);
  bone(b, BONE.hemL, cloth.flaps[2].frame, cloth.flaps[2].at);
  bone(b, BONE.hemR, cloth.flaps[3].frame, cloth.flaps[3].at);
  for (let i = 0; i < 2; i++) {
    armBones(b, arms[i], cloth.poles[i].dir, i * OTHER_SIDE);
    legBones(b, s, i, i * OTHER_SIDE, dt);
  }
}

function armBones(b, arm, pole, o) {
  bone(b, BONE.upperArmL + o, arm.upper, arm.root);
  between(_mid, arm.upper, arm.lower);
  bone(b, BONE.elbowL + o, _mid, arm.elbow, 1 + 0.16 * Math.sin(bendOf(arm.limb, arm.root) / 2));
  bone(b, BONE.forearmL + o, arm.lower, arm.elbow);
  bone(b, BONE.handL + o, arm.hand, arm.wrist);
  set(_u, -pole.x, -pole.y, -pole.z);
  stand(_end, _u, arm.fore);
  bone(b, BONE.poleL + o, _end, arm.fist);
}

function legBones(b, s, i, o, dt) {
  const leg = b.legs[i];
  const hip = b.hipJoint[i];
  const { mid, end, out } = leg;
  const l1 = 1 / SIZE.thigh;
  set(_u, (hip.x - mid.x) * l1, (hip.y - mid.y) * l1, (hip.z - mid.z) * l1);
  stand(_thigh, _u, out);
  const l2 = 1 / SIZE.shin;
  set(_u, (mid.x - end.x) * l2, (mid.y - end.y) * l2, (mid.z - end.z) * l2);
  stand(_shin, _u, out);
  bone(b, BONE.thighL + o, _thigh, hip);
  between(_mid, _thigh, _shin);
  bone(b, BONE.kneeL + o, _mid, mid, 1 + 0.2 * Math.sin(bendOf(leg, hip) / 2));
  bone(b, BONE.shinL + o, _shin, mid);
  const cuff = b.cloth.cuffs[i];
  moveCuff(cuff, i, _shin, mid, s.speed, b.m.clock, dt);
  bone(b, BONE.cuffL + o, cuff.frame, cuff.at);
  const foot = b.feet[i];
  bone(b, BONE.bootL + o, foot.ski, foot.at);
  const gone = b.gear.skis[i];
  const ski = gone.off ? gone.frame : foot.ski;
  const at = gone.off ? gone.at : foot.at;
  bone(b, BONE.skiL + o, ski, at);
  endOfSki(b, BONE.tipL + o, ski, at, 0.2, gone.off ? 0.02 : foot.tip);
  endOfSki(b, BONE.tailL + o, ski, at, -0.2, gone.off ? -0.015 : -foot.tail);
}

/** The front or back third of a ski, bent up or down. */
function endOfSki(b, index, ski, at, from, bend) {
  const c = Math.cos(bend);
  const n = Math.sin(bend);
  copy(_end.r, ski.r);
  set(_end.a, ski.a.x * c + ski.u.x * n, ski.a.y * c + ski.u.y * n, ski.a.z * c + ski.u.z * n);
  set(_end.u, ski.u.x * c - ski.a.x * n, ski.u.y * c - ski.a.y * n, ski.u.z * c - ski.a.z * n);
  copy(_p, at);
  step(_p, ski, 0, 0.01, from);
  bone(b, index, _end, _p);
}
