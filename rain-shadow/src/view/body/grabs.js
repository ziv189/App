// How the body folds for each grab (p.53 and p.54, "What touches what"). sim/tricks.js says which
// ski and where along it; this says what the rest of the body does so the hand can get there.
// Written for the right hand. For the left everything is mirrored.
//
// edge: which side of that ski the fingers go round, 1 its right, -1 its left, 0 the very end.
// deep: how far under the middle of the body the skis are pulled (m).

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
  },
  mute: {
    edge: -1, deep: 0.5,
    body: {
      hipPitch: 18, pitch: 50, roll: -2, yaw: 16, nod: 2, skew: 4,
      L: { ...free, swing: 30, out: 86, footX: -0.24, footY: 0.13, footZ: 0.05, toe: -34, tip: 6, edge: -8, knee: -4 },
      R: { swing: 40, out: 2, bend: 10, footX: -0.2, footY: -0.05, footZ: -0.05, toe: -22, tip: -4, knee: 4 },
    },
  },
  japan: {
    edge: 1, deep: 0.52,
    body: {
      hipPitch: 6, pitch: 30, roll: 20, hipRoll: 6, yaw: -16, nod: -4, skew: 12,
      L: { ...free, swing: 128, out: 58, footX: -0.13, footY: 0.13, footZ: -0.2, toe: -8, tip: -20, edge: -26, knee: -2 },
      R: { swing: -20, out: 20, bend: 10, footX: 0.05, footY: 0.02, footZ: 0.04, toe: 4, tip: -8, knee: 22 },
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
      hipPitch: -6, pitch: 2, roll: 12, yaw: -30, hipYaw: -10, nod: -8,
      L: { ...free, swing: 100, out: 50, footZ: -0.2, footY: 0.1, tip: -44, footX: -0.02, knee: 2 },
      R: { swing: -52, out: 24, bend: 10, footZ: -0.22, footY: 0.14, tip: -50, footX: 0.02, knee: 8 },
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
      both: { swing: 0, out: 26, bend: 10, footX: 0.04, footY: 0.02, footZ: -0.07, tip: -6, edge: -12, knee: 30 },
    },
  },
};

/** name: { right, left (poses), edge, deep }, ready to mix in. */
export const HOLDS = {};
for (const name in TABLE) {
  const right = pose(TABLE[name].body);
  HOLDS[name] = { right, left: mirror(right), edge: TABLE[name].edge, deep: TABLE[name].deep };
}
