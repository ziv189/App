// How the body folds for each grab (p.53 and p.54, "What touches what"). sim/tricks.js says which
// ski and where along it; this says what the rest of the body does so the hand can get there.
// Written for the right hand. For the left everything is mirrored.
//
// edge: which side of that ski the fingers go round, 1 its right, -1 its left, 0 the very end.
// deep: how far under the middle of the body the skis are pulled (m).
//
// A grab is not one shape. Tipped over you are a ball. Each time the head comes up you get longer, one leg
// hangs, and you look for the snow (four of the later clips). That second shape is `up`.

import { mirror, pose } from './poses.js';

const free = { swing: 62, out: 74, bend: 20, turn: 0, wrist: -6 }; // the hand that isn't holding anything

const TABLE = {
  safety: {
    edge: 1, deep: 0.47,
    body: {
      hipPitch: 20, pitch: 47, roll: 15, hipRoll: 4, yaw: -10, nod: 4,
      L: { ...free, footX: -0.02, footZ: -0.02, tip: -4, knee: 8 },
      R: { swing: 0, out: 26, bend: 10, footX: 0.05, footY: 0.09, footZ: -0.1, tip: -8, edge: -16, knee: 30 },
    },
    up: {
      deep: 0.6,
      body: {
        hipPitch: 12, pitch: 34, roll: 19, hipRoll: 8, yaw: -12, nod: 18, look: 14,
        L: { swing: 34, out: 46, bend: 42, turn: 10, wrist: -16, footX: -0.08, footY: -0.17, footZ: 0.02, toe: -12, tip: -4, knee: 2 },
        R: { swing: -4, out: 30, bend: 10, footX: 0.13, footY: 0.18, footZ: -0.16, toe: 12, tip: -20, edge: -20, knee: 34 },
      },
    },
  },
  mute: {
    edge: -1, deep: 0.5,
    body: {
      hipPitch: 18, pitch: 50, roll: -2, yaw: 16, nod: 2, skew: 4,
      L: { ...free, swing: 50, out: 104, bend: 34, footX: -0.24, footY: 0.13, footZ: 0.05, toe: -26, tip: 6, edge: -8, knee: -4 },
      R: { swing: 40, out: 2, bend: 10, footX: -0.2, footY: -0.05, footZ: -0.05, toe: -16, tip: -4, knee: 4 },
    },
    up: { // a big X
      deep: 0.6,
      body: {
        hipPitch: 18, pitch: 46, roll: 2, yaw: 12, nod: 18, look: 12,
        L: { swing: 18, out: 56, bend: 46, turn: 8, wrist: -10, footX: -0.22, footY: 0.06, footZ: 0.06, toe: -44, tip: 6, edge: -8, knee: -2 },
        R: { swing: 36, out: 2, bend: 8, footX: -0.18, footY: -0.14, footZ: -0.06, toe: -34, tip: -6, knee: 4 },
      },
    },
  },
  japan: { // one long leg ahead, the other folded, and the skis make an X
    edge: 1, deep: 0.56,
    body: {
      hipPitch: 16, pitch: 50, roll: 10, hipRoll: 3, yaw: -34, nod: 10, look: -4,
      L: { ...free, swing: 90, out: 50, footX: -0.05, footY: 0.17, footZ: -0.04, toe: 8, tip: -26, edge: -10, knee: 4 },
      R: { swing: -18, out: 24, bend: 10, footX: 0.03, footY: -0.02, footZ: 0.14, toe: -14, tip: 2, knee: 10 },
    },
    up: {
      deep: 0.66,
      body: {
        hipPitch: 20, pitch: 54, roll: 6, hipRoll: 2, yaw: -40, nod: 14, look: -6,
        L: { ...free, swing: 46, out: 40, bend: 32, footX: -0.03, footY: 0.18, footZ: 0, toe: 12, tip: -28, edge: -4, knee: 6 },
        R: { swing: -18, out: 24, bend: 10, footX: 0.02, footY: -0.06, footZ: 0.18, toe: -16, tip: 5, knee: 6 },
      },
    },
  },
  critical: {
    edge: 1, deep: 0.5,
    body: {
      hipPitch: 16, pitch: 46, roll: -6, yaw: 22, nod: 2,
      L: { ...free, swing: 10, out: 80, footX: 0.0, footY: 0.16, footZ: 0.16, toe: 4, tip: 24, edge: 14, knee: 14 },
      R: { swing: 44, out: 0, bend: 10, footX: 0.0, footY: -0.12, footZ: -0.1, tip: -16, knee: 6 },
    },
  },
  tail: {
    edge: 1, deep: 0.6,
    body: {
      // Both feet back, and the skis cross: both clips that show one do that.
      hipPitch: -9, hipRoll: 2, hipYaw: 0, pitch: 6, roll: 10, yaw: -28, nod: -2, look: -10,
      L: { ...free, swing: 70, out: 78, footX: -0.045, footY: 0.02, footZ: -0.1, toe: -26, tip: -20, edge: 16, knee: 8 },
      R: { swing: -58, out: 30, bend: 12, footX: -0.035, footY: 0.13, footZ: -0.16, toe: -20, tip: -50, knee: 5 },
    },
  },
  blunt: {
    edge: 0, deep: 0.56,
    body: {
      hipPitch: -8, pitch: -4, roll: 14, yaw: -36, hipYaw: -12, nod: -10,
      L: { ...free, swing: 118, out: 46, footZ: -0.2, footY: 0.12, tip: -48, footX: -0.03, knee: 2 },
      R: { swing: -58, out: 24, bend: 10, footZ: -0.22, footY: 0.17, tip: -57, footX: 0.02, knee: 8 },
    },
  },
  nose: {
    edge: 0, deep: 0.58,
    body: {
      hipPitch: 22, pitch: 58, roll: 4, yaw: 10, nod: -2,
      L: { ...free, swing: -10, out: 72, footZ: -0.1, footY: -0.08, tip: -12, knee: 6 },
      R: { swing: 70, out: 6, bend: 10, footZ: 0.3, footY: 0.16, tip: 50, footX: -0.01, knee: 4 },
    },
  },
  stalefish: {
    edge: 1, deep: 0.56,
    body: {
      hipPitch: 4, pitch: 22, roll: 16, yaw: -30, hipYaw: 6, nod: -2, skew: 34, side: 0.05,
      L: { ...free, swing: 110, out: 56, footZ: -0.12, footY: 0.14, tip: -30, footX: -0.08, knee: 0 },
      R: { swing: -44, out: 22, bend: 10, footZ: -0.04, footY: 0.02, tip: -20, footX: 0.02, knee: 12 },
    },
  },
  'truck driver': {
    edge: 0, deep: 0.56,
    body: {
      hipPitch: 26, pitch: 64, nod: -8,
      both: { swing: 76, out: 6, bend: 10, footZ: 0.26, footY: 0.12, tip: 50, footX: 0.0, knee: 4 },
    },
  },
  'bow and arrow': {
    edge: 0, deep: 0.56,
    body: {
      hipPitch: 24, pitch: 60, nod: -6, yaw: 4,
      L: { swing: 76, out: 6, bend: 10, footZ: 0.32, footY: 0.06, tip: 44, footX: 0.0, knee: 4 },
      R: { swing: 66, out: 6, bend: 10, footZ: 0.02, footY: 0.18, tip: 66, footX: 0.02, knee: 20 },
    },
  },
  'double safety': {
    edge: 1, deep: 0.44,
    body: {
      hipPitch: 22, pitch: 54, nod: 0,
      L: { swing: 8, out: 26, bend: 10, footX: 0.04, footY: -0.02, footZ: 0.05, toe: 6, tip: 6, edge: -12, knee: 30 },
      R: { swing: -6, out: 26, bend: 10, footX: 0.04, footY: 0.06, footZ: -0.14, toe: 6, tip: -16, edge: -12, knee: 30 },
    },
  },
};

/** name: { right, left (poses), edge, deep, and the same three with the head up }, ready to mix in. */
export const HOLDS = {};
for (const name in TABLE) {
  const { body, edge, deep, up = { deep: deep + 0.06, body } } = TABLE[name];
  const right = pose(body);
  const rightUp = pose(up.body);
  HOLDS[name] = { edge, right, left: mirror(right), deep, rightUp, leftUp: mirror(rightUp), deepUp: up.deep };
}
