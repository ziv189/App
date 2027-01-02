// The body on a rail (p.54). The same tables as in poses.js and the same words. All of them are written for skis turned
// to the left: you slide to your right, so the right foot goes first and the left one is the one behind. mirror() for
// the other way.
//
// Most of the numbers were fitted joint by joint to the two rails in one of the later clips, one of them long with two
// kinks. The seconds are his, counted from the touch. Straight on a box and falling off are set by eye: nobody does that in there.

import { pose } from './poses.js';

/** 0.1 s: touched, and still tall. Knees hardly bent, chest upright, both arms straight out at shoulder height. */
export const TOUCHED = pose({
  hipPitch: 6, pitch: 12, hipYaw: -6, yaw: -24, nod: 2, skew: -8, sink: -0.07,
  L: { swing: 8, out: 88, bend: 24, turn: 0, wrist: 6, footX: 0.04, knee: 3 },
  R: { swing: 22, out: 82, bend: 8, turn: 0, wrist: -14, footX: 0.08, toe: 8, knee: 3 },
});

/**
 * 0.35 s, as low as it gets: bowed over the knees, two thirds of the weight on the foot behind, and the leg in front
 * long, its ski pointing further down the rail. That arm reaches ahead and down, the other one is high and out behind.
 */
export const ACROSS = pose({
  hipPitch: 30, pitch: 61, roll: 3, hipYaw: -8, yaw: -32, nod: -12, skew: -14, sink: 0.02, shift: -0.05,
  L: { swing: 0, out: 104, bend: 48, turn: 0, wrist: -6, footX: 0.04, knee: 3 },
  R: { swing: 55, out: 26, bend: 10, turn: 0, wrist: 22, footX: 0.38, toe: 24, knee: 0 },
});

/**
 * From half a second on, and for as long as it goes (four of the twelve clips): tall. The legs are nearly long and the bend
 * is in the hips, and the arms lie on one tipped line: the hand in front at head height, the one behind at the hip.
 */
export const TALL = pose({
  hipPitch: 18, pitch: 36, roll: 2, hipYaw: -6, yaw: -26, nod: -8, skew: -12, sink: -0.06, shift: -0.02,
  L: { swing: -10, out: 50, bend: 12, turn: 0, wrist: -8, footX: 0.05, knee: 3 },
  R: { swing: 60, out: 80, bend: 8, turn: 0, wrist: 6, footX: 0.24, toe: 12, knee: 1 },
});

/** 0.55 s: both knees share it now, the skis lie side by side again, and the arm behind has come round to the front. */
export const SETTLED = pose({
  hipPitch: 32, pitch: 58, roll: 4, hipYaw: -6, yaw: -24, nod: -12, skew: -14, sink: 0.05, shift: -0.05,
  L: { swing: 34, out: 50, bend: 45, turn: 0, wrist: 2, footX: 0.06, knee: 8 },
  R: { swing: 62, out: 20, bend: 6, turn: 0, wrist: 16, footX: 0.29, toe: 8, knee: 2 },
});

/** The last quarter of a second on it: boots closer together, tips coming up, the chest lifts a little, both hands in front. */
export const READY = pose({
  hipPitch: 28, pitch: 42, hipYaw: 2, yaw: -28, nod: -4, skew: -24, sink: 0,
  L: { swing: 58, out: 12, bend: 8, turn: 0, wrist: -40, footX: 0.03, footZ: -0.04, tip: 6, knee: 6 },
  R: { swing: 56, out: 50, bend: 44, turn: 8, wrist: -20, footX: 0.05, footZ: 0.05, toe: 6, tip: 6, knee: 2 },
});

/** And off the end of it: still small, skis side by side, one hand ahead, the other one at the belly. */
export const DROPPED_OFF = pose({
  hipPitch: 18, pitch: 38, nod: -4, shift: -0.02,
  L: { swing: 62, out: 20, bend: 46, turn: 6, wrist: 30, footX: -0.03, footZ: 0.1, tip: 6, knee: 4 },
  R: { swing: 24, out: 14, bend: 78, turn: 14, wrist: -30, footX: -0.03, footZ: 0.07, tip: 6, knee: 4 },
});

/** Straight along a wide box: no edge to hold on to, so the knees are soft and the arms do the work. */
export const ALONG = pose({
  hipPitch: 14, pitch: 32, nod: -2, sink: 0.02,
  L: { swing: 18, out: 62, bend: 22, turn: 0, wrist: -14, footX: -0.01, footZ: 0.03, knee: 4 },
  R: { swing: 30, out: 54, bend: 34, turn: 0, wrist: -22, footX: -0.01, footZ: -0.03, knee: 5 },
});

/** Half round in the middle of a swap: everything close to the middle, or it would take twice as long. */
export const SWAPPING = pose({
  hipPitch: 16, pitch: 30, nod: 2,
  L: { swing: 20, out: 22, bend: 56, turn: 10, wrist: -24, footX: -0.05, tip: 3, knee: 3 },
  R: { swing: 26, out: 18, bend: 50, turn: 10, wrist: -24, footX: -0.05, tip: 3, knee: 3 },
});

/** Small on purpose, before you let go: chest on the knees, hands swept back. */
export const SMALL = pose({
  hipPitch: 34, pitch: 66, hipYaw: -4, yaw: -16, nod: -14,
  L: { swing: -34, out: 46, bend: 30, turn: 0, wrist: 0, footX: 0.08, knee: 6 },
  R: { swing: -12, out: 40, bend: 36, turn: 0, wrist: -10, footX: 0.17, toe: 6, knee: 4 },
});

// Falling off, once the balance is gone. Whatever the feet do, the arms go the other way.

/** Over the tips: hips shoved ahead, chest thrown up and back, both arms back and high. */
export const OVER_TOES = pose({
  hipPitch: -6, pitch: 4, yaw: -10, nod: 18, sink: 0.06,
  L: { swing: -62, out: 76, bend: 16, turn: 0, wrist: -4, footX: 0.08, knee: 10 },
  R: { swing: -40, out: 92, bend: 20, turn: 0, wrist: -4, footX: 0.14, knee: 8 },
});

/** Over the heels: folded in the middle, seat out behind the rail, both arms thrown ahead. */
export const OVER_HEELS = pose({
  hipPitch: 44, pitch: 74, yaw: -14, nod: -26, sink: 0.02,
  L: { swing: 104, out: 34, bend: 8, turn: 0, wrist: -10, footX: 0.08, tip: 2, knee: 2 },
  R: { swing: 88, out: 46, bend: 14, turn: 0, wrist: -10, footX: 0.14, tip: 2, knee: 2 },
});

/** Straight along a box and over its right side: the trunk bends back to the left, that arm goes down, the other one up. */
export const OVER_RIGHT = pose({
  hipPitch: 10, pitch: 24, hipRoll: 10, roll: -26, nod: 2, sink: 0.05,
  L: { swing: 10, out: 62, bend: 12, turn: 0, wrist: -10, footX: 0.02, knee: 12 },
  R: { swing: 16, out: 122, bend: 18, turn: 0, wrist: 0, footX: 0.02, knee: 2 },
});
