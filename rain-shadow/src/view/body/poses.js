// "Tricks are poses. The game moves between them with springs, and the physics does the spinning."
// (p.25). This file is the poses: plain tables, in degrees and meters, set by eye against the four
// reference videos. layers.js decides how much of each one there is right now.
//
// The trunk:  hipPitch, pitch   how far hips and chest tip forward      hipRoll, roll   to the right
//             hipYaw, yaw       how far they are turned to the left     nod, look, tilt the head: down, left, right
//             shift, sink       the middle of the body moved forward, and lower (m)
//             skew, side        both skis turned to the left, both feet moved to the right (m)
// Each arm:   swing  0 hangs down, 90 straight ahead, 180 straight up, below 0 behind the back
//             out    away from the body   bend  the elbow   turn  which way it bends, + inward
//             wrist  tips the pole: - trails behind the hand, + points on past it
// Each leg:   footX, footY, footZ  moved outward, up, forward (m)   toe, edge, knee  turned outward
//             tip    the front of the ski up

const TRUNK = ['shift', 'sink', 'skew', 'side', 'hipPitch', 'hipRoll', 'hipYaw', 'pitch', 'roll', 'yaw', 'nod', 'look', 'tilt'];
const LIMB = ['swing', 'out', 'bend', 'turn', 'wrist', 'footX', 'footY', 'footZ', 'toe', 'tip', 'edge', 'knee'];
const METRES = ['shift', 'sink', 'side', 'footX', 'footY', 'footZ'];

export const NAMES = [...TRUNK, ...LIMB.map((n) => `${n}L`), ...LIMB.map((n) => `${n}R`)];
export const COUNT = NAMES.length;
/** Where each number sits in a pose. For arms and legs: [left, right]. */
export const AT = {};
TRUNK.forEach((n, i) => { AT[n] = i; });
LIMB.forEach((n, i) => { AT[n] = [TRUNK.length + i, TRUNK.length + LIMB.length + i]; });

const unit = (name) => (METRES.includes(name) ? 1 : Math.PI / 180);

/** A table of names, with `both`, `L` and `R` for the limbs, into one row of numbers. */
export function pose(table) {
  const out = new Float64Array(COUNT);
  const { both = {}, L = {}, R = {}, ...trunk } = table;
  for (const n in trunk) out[AT[n]] = trunk[n] * unit(n);
  for (const n of LIMB) {
    out[AT[n][0]] = (L[n] ?? both[n] ?? 0) * unit(n);
    out[AT[n][1]] = (R[n] ?? both[n] ?? 0) * unit(n);
  }
  return out;
}

/** The same pose the other way round. */
export function mirror(p) {
  const out = new Float64Array(p);
  for (const n of ['skew', 'side', 'hipRoll', 'hipYaw', 'roll', 'yaw', 'look', 'tilt']) out[AT[n]] = -p[AT[n]];
  for (const n of LIMB) {
    out[AT[n][0]] = p[AT[n][1]];
    out[AT[n][1]] = p[AT[n][0]];
  }
  return out;
}

// --------------------------------------------------------------------------------- on the ground

/** Rolling along: knees at 60 degrees, hands low and apart, the two sides never the same (Video 1 at 15 s). */
export const RIDE = pose({
  hipPitch: 5, pitch: 27, sink: 0.03,
  L: { swing: -4, out: 27, bend: 36, turn: 4, wrist: -10, knee: 5 },
  R: { swing: 6, out: 30, bend: 44, turn: 0, wrist: -28, knee: 7 },
});

/** Faster: lower, chest further down, hands in front of the knees (Video 1 at 11 s). */
export const RIDE_FAST = pose({
  hipPitch: 10, pitch: 34, sink: 0.07, shift: -0.02,
  L: { swing: 3, out: 33, bend: 44, turn: 2, wrist: -26, knee: 6 },
  R: { swing: -2, out: 28, bend: 60, turn: 0, wrist: -36, knee: 8 },
});

/** Standing about. */
export const STAND = pose({
  hipPitch: 3, pitch: 9, nod: 4,
  L: { swing: 13, out: 21, bend: 46, turn: 4, wrist: -8, knee: 8 },
  R: { swing: 8, out: 18, bend: 54, turn: 2, wrist: -10, knee: 10 },
});

/** Sand: weight a little back, knees soft, feet together, arms wide (p.49, Video 3 at 0 s). */
export const RIDE_SAND = pose({
  hipPitch: 0, pitch: 16, shift: -0.11, sink: 0.11,
  L: { swing: 10, out: 36, bend: 58, turn: 0, wrist: -34, footX: -0.03, knee: 3 },
  R: { swing: -24, out: 42, bend: 34, turn: -4, wrist: -14, footX: -0.03, knee: 4 },
});

/** Set down for a jump: chest over the knees, hands swept back and low. */
export const CROUCH = pose({
  hipPitch: 19, pitch: 42, shift: -0.05,
  L: { swing: -14, out: 24, bend: 42, turn: 0, wrist: -18, knee: 9 },
  R: { swing: -24, out: 22, bend: 48, turn: -2, wrist: -22, knee: 11 },
});

/** The last half second before the lip: hands as far back as they go. */
export const LOADED = pose({
  hipPitch: 20, pitch: 43, shift: -0.035,
  L: { swing: -44, out: 28, bend: 26, turn: 0, wrist: 4, knee: 8 },
  R: { swing: -54, out: 26, bend: 34, turn: 0, wrist: 0, knee: 10 },
});

/** Down: sit into it, hips low and far back, chest nearly upright, arms dropping through (Video 1 at 4 s). */
export const LANDED = pose({
  hipPitch: 1, pitch: 20, shift: -0.12,
  L: { swing: 32, out: 28, bend: 30, turn: 4, wrist: -24, knee: 9 },
  R: { swing: -14, out: 36, bend: 50, turn: 0, wrist: -22, knee: 12 },
});

/** Shoulders wound up to the right, for a spin to the left. mirror() for the other way. */
export const WOUND = pose({
  hipPitch: 25, pitch: 44, hipYaw: -15, yaw: -46, roll: 5, look: 34, shift: 0.02,
  L: { swing: 52, out: -6, bend: 58, turn: 30, wrist: -30, knee: 5 },
  R: { swing: -46, out: 40, bend: 30, turn: -10, wrist: -4, knee: 10 },
});

/**
 * Setting a spin to the left on the way up a jump: tall over the right leg, the left one braced far out with its
 * ski brushing across, chest wound to the right (nine more clips, all of them). It is the braced ski that turns you.
 */
export const SET = pose({
  hipPitch: 8, pitch: 15, hipYaw: -12, yaw: -36, look: 34, nod: -3, sink: 0,
  L: { swing: 34, out: -6, bend: 52, turn: 34, wrist: -30, footX: 0.52, footZ: -0.05, toe: -34, edge: -14, knee: -4 },
  R: { swing: -18, out: 34, bend: 30, turn: 0, wrist: -10, footX: 0.22, footZ: 0.05, toe: -4, edge: -8, knee: 6 },
});

/** Letting that spin go, right at the lip: the chest is thrown round far ahead of the hips, one arm swings across. */
export const FLUNG = pose({
  hipPitch: 11, pitch: 20, hipYaw: 18, yaw: 64, roll: -7, look: 12, nod: 20,
  L: { swing: -44, out: 24, bend: 26, turn: 10, wrist: -8 },
  R: { swing: 98, out: -8, bend: 30, turn: 0, wrist: -34 },
});

export const PLOW = pose({
  hipPitch: 12, pitch: 26, sink: 0.05,
  L: { swing: 26, out: 36, bend: 58, turn: 4, wrist: -40, knee: -16 },
  R: { swing: 22, out: 33, bend: 64, turn: 4, wrist: -44, knee: -16 },
});

/** Feet drifting apart. Nobody's arms stay quiet in this one. */
export const SPLIT = pose({
  hipPitch: 14, pitch: 34, sink: 0.04,
  L: { swing: 44, out: 72, bend: 22, wrist: -20, knee: 4 },
  R: { swing: 20, out: 80, bend: 30, wrist: -10, knee: 4 },
});

/** The right hand combs the snow, the left one keeps the balance (Video 1 at 8.1 s). */
export const COMB = pose({
  hipPitch: 8, pitch: 29, roll: 30, hipRoll: 14, yaw: -6, sink: 0.16, shift: -0.06, look: 14,
  L: { swing: 38, out: 78, bend: 26, turn: 0, wrist: -14, knee: 4 },
  R: { swing: 2, out: 40, bend: 12, turn: 0, wrist: -66, knee: 14 },
});

/** Sitting right back until both hands drag (p.55): hips far behind the boots, chest up, arms down at the sides. */
export const LAYBACK = pose({
  hipPitch: -34, pitch: -26, nod: 26, shift: -0.38, sink: 0.35,
  L: { swing: -30, out: 34, bend: 8, turn: 0, wrist: -40, footZ: 0.1, tip: 6, knee: 14 },
  R: { swing: -24, out: 38, bend: 10, turn: 0, wrist: -46, footZ: 0.06, tip: 6, knee: 16 },
});

/** Riding backward, looking over the left shoulder: half open, that hand reaching down the hill. */
export const SWITCH = pose({
  hipPitch: 10, pitch: 24, hipYaw: 24, yaw: 54, look: 66, nod: 2, roll: -3, shift: -0.01, sink: 0.03,
  L: { swing: -16, out: 56, bend: 26, turn: -6, wrist: -20, knee: 6, footZ: -0.07 },
  R: { swing: 14, out: 40, bend: 46, turn: 4, wrist: -36, knee: 9, footZ: 0.07 },
});

// ------------------------------------------------------------------------------------ in the air

/** The pop: everything straightens at once and the arms go up, one of them ahead, the other out to the side. */
export const THROWN = pose({
  hipPitch: -4, pitch: 4, nod: -4,
  L: { swing: 118, out: 26, bend: 24, turn: 4, wrist: -20, footZ: -0.02, tip: -4, knee: 3 },
  R: { swing: 46, out: 68, bend: 28, turn: 2, wrist: -16, footZ: -0.02, tip: -4, knee: 3 },
});

/** Long and hanging, right after: one arm ahead, one out behind (Video 4 at 19.5 s). */
export const LONG = pose({
  hipPitch: -3, pitch: 7,
  L: { swing: 56, out: 24, bend: 12, turn: 0, wrist: -14, footZ: -0.05, tip: -9, knee: 4 },
  R: { swing: -26, out: 58, bend: 36, turn: 0, wrist: -8, footZ: -0.03, tip: -6, knee: 5 },
});

/** Knees up, heels under the seat, skis turned aside, one arm ahead and one behind (Video 4 at 20 s). */
export const FLOAT = pose({
  hipPitch: 4, pitch: 20, yaw: -13, roll: -4, hipYaw: 5, skew: 21, side: 0.04,
  L: { swing: 72, out: 20, bend: 8, turn: 4, wrist: -24, footZ: -0.07, tip: -26, footX: -0.01, knee: 6 },
  R: { swing: -52, out: 42, bend: 28, turn: 0, wrist: -4, footZ: -0.1, tip: -30, footX: 0.01, knee: 9 },
});

/** The same, with both arms out to the sides (Video 4 at 18 seconds). */
export const WINGS = pose({
  hipPitch: 3, pitch: 14, yaw: -8, roll: 5, hipYaw: 6, skew: 24, side: -0.05,
  L: { swing: 34, out: 74, bend: 30, turn: 6, wrist: -20, footZ: -0.06, tip: -20, knee: 7 },
  R: { swing: 8, out: 62, bend: 30, turn: -4, wrist: -10, footZ: -0.09, tip: -26, knee: 9 },
});

/** Legs going down to meet the snow, arms out wide to catch whatever is wrong (Video 1 at 3.7 s). */
export const REACH = pose({
  hipPitch: 2, pitch: 14, nod: 3,
  L: { swing: 20, out: 54, bend: 16, turn: 0, wrist: -14, footZ: 0.0, tip: 1, knee: 4 },
  R: { swing: 28, out: 47, bend: 26, turn: 0, wrist: -24, footZ: -0.01, tip: 1, knee: 5 },
});

/** As small as it gets: knees in the chest, hands down past the shins. */
export const TUCKED = pose({
  hipPitch: 22, pitch: 54, nod: 8,
  L: { swing: 52, out: 28, bend: 30, turn: 6, wrist: -20, footZ: -0.05, tip: -6, knee: 7 },
  R: { swing: 36, out: 32, bend: 38, turn: 4, wrist: -24, footZ: -0.05, tip: -6, knee: 9 },
});

/** Flat out in a back flip: chest open, head leading, both arms up (Video 4 at 4 seconds). */
export const ARCHED = pose({
  hipPitch: -4, pitch: -17, nod: -30,
  L: { swing: 158, out: 30, bend: 14, turn: 0, wrist: 34, footZ: -0.09, tip: -10, knee: 3 },
  R: { swing: 138, out: 42, bend: 18, turn: 0, wrist: 26, footZ: -0.07, tip: -8, knee: 3 },
});

/** Long in a front flip: rolling over a barrel. */
export const PITCHED = pose({
  hipPitch: 8, pitch: 34, nod: 20,
  L: { swing: 66, out: 40, bend: 24, turn: 0, wrist: -10, footZ: 0.0, tip: -4, knee: 4 },
  R: { swing: 44, out: 52, bend: 28, turn: 0, wrist: -8, footZ: 0.01, tip: -4, knee: 4 },
});

/** Spinning left, open: arms wide, looking round the left shoulder. */
export const SPIN_WIDE = pose({
  hipPitch: 3, pitch: 12, yaw: 14, hipYaw: 4, look: 42, nod: 6,
  L: { swing: -8, out: 66, bend: 26, turn: -6, wrist: -16, footZ: -0.05, tip: -12, knee: 5 },
  R: { swing: 58, out: 48, bend: 32, turn: 12, wrist: -22, footZ: -0.04, tip: -10, knee: 5 },
});

/** Spinning left, closed: one arm wrapped across the chest, the other pulled in behind. */
export const SPIN_TIGHT = pose({
  hipPitch: 10, pitch: 30, yaw: 24, hipYaw: 6, look: 46, nod: 10,
  L: { swing: -26, out: 34, bend: 74, turn: -4, wrist: -30, footZ: -0.07, tip: -14, knee: 4 },
  R: { swing: 56, out: -4, bend: 84, turn: 44, wrist: -30, footZ: -0.05, tip: -12, knee: 4 },
});

// ------------------------------------------------------------------------------------------- corks
// All to the left. The numbers were fitted joint by joint to a double cork in one of the later clips, and
// the other corks go through the same shapes. The seconds are his, counted from the lip.

/** 0.3 s: the chest folds over the skis, both arms hang. */
export const BOWED = pose({
  hipPitch: 16, pitch: 40, yaw: 22, look: 14, nod: 8,
  L: { swing: 26, out: 24, bend: 22, turn: 0, wrist: -14, footZ: -0.04, tip: -10, footX: -0.03, knee: 6 },
  R: { swing: 34, out: 26, bend: 22, turn: 4, wrist: -20, footZ: -0.07, tip: -12, footX: -0.03, knee: 6 },
});

/** 0.5 s: chest thrown round ahead of the hips. One leg long, the other folded, arms trailing. */
export const SPLIT_LEGS = pose({
  hipPitch: 20, pitch: 34, yaw: 62, look: -4, nod: 26,
  L: { swing: -40, out: 26, bend: 26, turn: 8, wrist: -10, footX: -0.05, footY: 0.22, footZ: -0.14, toe: -20, tip: -14, knee: 8 },
  R: { swing: -28, out: 68, bend: 28, turn: 0, wrist: -20, footX: -0.02, footY: -0.06, footZ: -0.12, toe: 0, tip: -6, edge: -8, knee: 6 },
});

/** 0.9 s: as small as it gets, skis crossing, one hand down at them, the other arm high over the head. */
export const CROSSED = pose({
  hipPitch: 20, pitch: 42, yaw: 14, look: 4, nod: 4,
  L: { swing: 14, out: 142, bend: 34, turn: -10, wrist: 6, footX: -0.15, footY: 0.11, footZ: 0.07, toe: -30, tip: 2, edge: -8, knee: -4 },
  R: { swing: 40, out: 5, bend: 10, turn: 0, wrist: -6, footX: -0.12, footY: -0.02, footZ: -0.02, toe: -16, tip: -5, knee: 4 },
});

/** 1.3 s and on: the skis make a big X, both hands are down at them, and the head looks round for the snow. */
export const X = pose({
  hipPitch: 25, pitch: 46, yaw: 30, look: 28, nod: 12,
  L: { swing: 46, out: 8, bend: 24, turn: 2, wrist: 4, footX: -0.2, footY: 0.1, footZ: 0.13, toe: -42, tip: 14, edge: -8, knee: -4 },
  R: { swing: 40, out: 16, bend: 4, turn: 0, wrist: 0, footX: -0.16, footY: -0.01, footZ: -0.06, toe: -20, tip: -6, edge: 4, knee: 4 },
});

/** The last half second: folded over at the hips with long legs reaching down for the snow, arms out wide. */
export const PIKED = pose({
  hipPitch: 22, pitch: 62, yaw: 8, look: -4, nod: 0,
  L: { swing: 12, out: 62, bend: 28, turn: 8, wrist: -14, footZ: -0.05, tip: -5, knee: 7 },
  R: { swing: 44, out: 78, bend: 38, turn: 0, wrist: -28, footZ: -0.09, tip: 8, knee: 9 },
});

/** The left shoulder dropped in the middle of a flip: one arm up, one down across the body (p.46). */
export const DROPPED = pose({
  roll: -17, yaw: 16, pitch: 4, look: 24,
  L: { swing: 34, out: -14, bend: 26, turn: 24, wrist: 10 },
  R: { swing: 164, out: 16, bend: 10, turn: 0, wrist: 40 },
});

// ---------------------------------------------------------------------------------- over one hand
// Written for the left hand. The seconds are counted from kicking off.

/** 0.15 s: the body is a plank on its way down onto that hand, legs together behind it. */
export const TOPPLE = pose({
  hipPitch: 4, pitch: 12, roll: -16, hipRoll: -5, yaw: -10, look: -10,
  L: { swing: 16, out: 84, bend: 4, turn: 0, wrist: -60, footX: -0.05, footZ: -0.02, tip: -6, knee: 2 },
  R: { swing: -34, out: 66, bend: 36, turn: 0, wrist: 6, footX: -0.05, footZ: -0.08, tip: -10, knee: 4 },
});

/** 0.45 s: upside down on a straight arm, knees bent, skis up, the free hand at the chest. */
export const OVER = pose({
  hipPitch: 10, pitch: 18, roll: -10, hipRoll: -2, yaw: 8, nod: -16,
  L: { swing: 172, out: 8, bend: 4, turn: 0, wrist: 40, footX: -0.05, footY: 0.1, footZ: -0.3, tip: -62, knee: 6 },
  R: { swing: 46, out: 18, bend: 104, turn: 34, wrist: -30, footX: -0.05, footY: 0.06, footZ: -0.34, tip: -66, knee: 8 },
});

/** 0.75 s: folded, skis coming round underneath, the free hand going ahead for the landing. */
export const DROP = pose({
  hipPitch: 24, pitch: 56, nod: -4,
  L: { swing: 40, out: 34, bend: 40, turn: 6, wrist: -20, footZ: -0.06, tip: -12, knee: 8 },
  R: { swing: 84, out: 26, bend: 22, turn: 0, wrist: 20, footZ: -0.02, tip: -8, knee: 10 },
});

// ------------------------------------------------------------------------------------- gone wrong

/** "Your skier covers up" (p.74): head in the arms, knees pulled in. */
export const COVERED = pose({
  hipPitch: 14, pitch: 34, nod: 26,
  L: { swing: 128, out: 26, bend: 116, turn: 46, wrist: 30, footZ: -0.04, tip: -16, footX: 0.03, knee: 12 },
  R: { swing: 116, out: 34, bend: 104, turn: 40, wrist: 24, footZ: 0.05, tip: 4, footX: 0.05, knee: 14 },
});

/** Legs and arms going wherever they like. */
export const LOOSE = pose({
  hipPitch: 6, pitch: 20, nod: 10,
  L: { swing: 60, out: 66, bend: 44, wrist: 20, footZ: 0.1, tip: 14, footX: 0.09, toe: 16, knee: 16 },
  R: { swing: 100, out: 40, bend: 62, wrist: 10, footZ: -0.14, tip: -20, footX: 0.05, toe: 8, knee: 10 },
});
