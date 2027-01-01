// The skier's shape: a normal body in clothes a size too big (p.24 "Fit"). The hem hangs below the
// hips, the pants get wider toward the boots and bunch up on top of them, the face is covered.
// One solid mesh on bones, about 6,400 triangles, so an elbow bends like a sleeve and not like a
// toy with joints.

import { SIDES, makeSolid, placeOf } from './loft.js';
import { PART } from './looks.js';
import { SIZE } from './skeleton.js';

const HIP = placeOf('pelvis').y;
const BACK = placeOf('chest').y;
const ARM = placeOf('upperArmR').y;
const HEAD = placeOf('head').y + SIZE.crown;

export function makeShape() {
  const solid = makeSolid();
  // The hood behind the helmet comes first and the one over the head last, so each outfit is one
  // unbroken stretch of triangles: black leaves off the end, white leaves off the beginning.
  hoodDown(solid);
  const first = solid.size();
  jacket(solid);
  head(solid);
  for (const [side, s] of SIDES) {
    sleeve(solid, side, s);
    leg(solid, side, s);
    glove(solid, side, s);
    boot(solid, side, s);
    ski(solid, side, s);
    pole(solid, side);
  }
  const last = solid.size();
  hoodUp(solid);
  const all = solid.size();
  return { ...solid.done(), draw: { black: [0, last], white: [first, all - first] } };
}

/** Folds in cloth: a few soft ridges that wander, different on every ring. */
const folds = (deep, count, turn) => (a) => 1 + deep * (Math.sin(count * a + turn) + 0.6 * Math.sin((count + 3) * a - 1.7 * turn));

// ------------------------------------------------------------------------------------ the jacket

/** The hem belongs to four flaps. Each point listens to the two next to it. */
function flaps(share, rest) {
  return (a) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const hold = [[c > 0 ? 'hemFront' : 'hemBack', share * c * c], [s > 0 ? 'hemR' : 'hemL', share * s * s]];
    if (share < 1) hold.push([rest, 1 - share]);
    return hold;
  };
}

function jacket(solid) {
  const chest = [['chest', 1]];
  const rings = [
    { y: BACK + 0.53, wide: 0.078, front: 0.07, back: 0.074, z: -0.012, hold: [['neck', 0.6], ['chest', 0.4]] },
    { y: BACK + 0.5, wide: 0.094, front: 0.088, back: 0.09, z: -0.004, hold: [['neck', 0.45], ['chest', 0.55]] },
    { y: BACK + 0.462, wide: 0.108, front: 0.096, back: 0.102, z: 0.004, hold: [['chest', 0.85], ['neck', 0.15]] },
    { y: BACK + 0.436, wide: 0.15, front: 0.104, back: 0.12, z: 0.008, hold: chest },
    { y: BACK + 0.4, wide: 0.196, front: 0.118, back: 0.138, z: 0.01, square: 2.2, hold: chest },
    { y: BACK + 0.35, wide: 0.222, front: 0.136, back: 0.152, z: 0.008, square: 2.4, hold: chest },
    { y: BACK + 0.28, wide: 0.232, front: 0.156, back: 0.162, z: 0.004, square: 2.5, hold: chest, dent: folds(0.008, 2, 0.4) },
    { y: BACK + 0.2, wide: 0.23, front: 0.162, back: 0.164, square: 2.5, hold: [['chest', 0.9], ['belly', 0.1]], slack: 0.15, dent: folds(0.014, 3, 1.1) },
    { y: BACK + 0.13, wide: 0.226, front: 0.164, back: 0.166, square: 2.5, hold: [['chest', 0.62], ['belly', 0.38]], slack: 0.25, dent: folds(0.018, 3, 2.3) },
    { y: BACK + 0.06, wide: 0.228, front: 0.168, back: 0.17, square: 2.5, hold: [['belly', 0.65], ['chest', 0.25], ['pelvis', 0.1]], slack: 0.3, dent: folds(0.02, 3, 3.9) },
    { y: BACK - 0.005, wide: 0.234, front: 0.172, back: 0.175, square: 2.5, hold: [['belly', 0.55], ['pelvis', 0.45]], slack: 0.4, dent: folds(0.02, 3, 5.2) },
    { y: HIP + 0.05, wide: 0.242, front: 0.176, back: 0.182, square: 2.5, hold: flaps(0.35, 'pelvis'), slack: 0.55, dent: folds(0.018, 3, 0.2) },
    { y: HIP - 0.01, wide: 0.249, front: 0.182, back: 0.19, square: 2.5, hold: flaps(0.75, 'pelvis'), slack: 0.75, dent: folds(0.018, 3, 1.5) },
    { y: HIP - 0.075, wide: 0.253, front: 0.187, back: 0.196, square: 2.5, hold: flaps(1), slack: 0.95, dent: folds(0.02, 3, 2.6) },
    { y: HIP - 0.135, wide: 0.25, front: 0.186, back: 0.196, square: 2.5, hold: flaps(1), slack: 1, dent: folds(0.026, 3, 3.4) },
    { y: HIP - 0.15, wide: 0.236, front: 0.172, back: 0.182, square: 2.5, hold: flaps(1), slack: 1 },
    // The inside, so nobody can look through the jacket when it is upside down.
    { y: HIP - 0.1, wide: 0.214, front: 0.15, back: 0.16, square: 2.4, hold: flaps(1), slack: 1 },
    { y: HIP + 0.03, wide: 0.17, front: 0.12, back: 0.13, hold: flaps(0.3, 'pelvis'), slack: 0.5 },
  ];
  solid.tube(26, rings, PART.jacket, 'both');
  // The seat of the pants, under the jacket.
  solid.tube(16, [
    { y: HIP + 0.1, wide: 0.15, front: 0.11, back: 0.12, hold: [['pelvis', 1]] },
    { y: HIP + 0.02, wide: 0.192, front: 0.13, back: 0.152, hold: [['pelvis', 1]] },
    { y: HIP - 0.05, wide: 0.196, front: 0.124, back: 0.158, hold: [['pelvis', 1]] },
    { y: HIP - 0.11, wide: 0.15, front: 0.098, back: 0.126, hold: [['pelvis', 1]] },
    { y: HIP - 0.145, wide: 0.075, front: 0.055, back: 0.07, hold: [['pelvis', 1]] },
  ], PART.pants);
}

function sleeve(solid, side, s) {
  const x = s * SIZE.shoulderHalf;
  const up = `upperArm${side}`;
  const el = `elbow${side}`;
  const fore = `forearm${side}`;
  const hand = `hand${side}`;
  const ring = (d, wide, hold, slack, dent) => ({ y: ARM - d, x, wide, front: wide * 1.04, back: wide * 1.02, hold, slack, dent });
  solid.tube(14, [
    ring(-0.092, 0.03, [[up, 0.6], ['chest', 0.4]], 0),
    ring(-0.078, 0.062, [[up, 0.65], ['chest', 0.35]], 0),
    ring(-0.05, 0.09, [[up, 0.75], ['chest', 0.25]], 0),
    ring(-0.01, 0.104, [[up, 0.85], ['chest', 0.15]], 0),
    ring(0.045, 0.103, [[up, 1]], 0.2, folds(0.02, 2, s)),
    ring(0.105, 0.096, [[up, 1]], 0.35, folds(0.028, 2, 2 * s)),
    ring(0.17, 0.09, [[up, 1]], 0.4, folds(0.034, 2, 3.4 * s)),
    ring(0.23, 0.087, [[up, 0.85], [el, 0.15]], 0.4, folds(0.04, 2, 4.6 * s)),
    ring(0.275, 0.089, [[up, 0.35], [el, 0.65]], 0.3, folds(0.04, 3, s)),
    ring(0.3, 0.09, [[el, 1]], 0.3, folds(0.045, 3, 2.2 * s)),
    ring(0.325, 0.088, [[el, 0.65], [fore, 0.35]], 0.3, folds(0.04, 3, 3 * s)),
    ring(0.375, 0.084, [[el, 0.12], [fore, 0.88]], 0.4, folds(0.036, 2, 4 * s)),
    ring(0.435, 0.08, [[fore, 1]], 0.4, folds(0.034, 2, 5 * s)),
    ring(0.49, 0.076, [[fore, 1]], 0.35, folds(0.03, 2, 0.5 * s)),
    ring(0.535, 0.072, [[fore, 1]], 0.2),
    ring(0.566, 0.066, [[fore, 0.8], [hand, 0.2]], 0.1),
    ring(0.578, 0.052, [[fore, 0.5], [hand, 0.5]], 0),
  ], PART.jacket);
}

// -------------------------------------------------------------------------------------- the legs

function leg(solid, side, s) {
  const x = s * SIZE.hipHalf;
  const th = `thigh${side}`;
  const kn = `knee${side}`;
  const sh = `shin${side}`;
  const cu = `cuff${side}`;
  const ring = (d, wide, front, back, hold, slack, dent) => ({ y: HIP - d, x: x + s * 0.004, wide, front, back, square: 2.2, hold, slack, dent });
  solid.tube(16, [
    ring(-0.12, 0.05, 0.05, 0.055, [[th, 0.6], ['pelvis', 0.4]], 0),
    ring(-0.09, 0.094, 0.09, 0.1, [[th, 0.7], ['pelvis', 0.3]], 0),
    ring(-0.04, 0.122, 0.122, 0.136, [[th, 0.8], ['pelvis', 0.2]], 0),
    ring(0.03, 0.128, 0.132, 0.146, [[th, 0.92], ['pelvis', 0.08]], 0.1),
    ring(0.1, 0.126, 0.132, 0.14, [[th, 1]], 0.25, folds(0.016, 2, s)),
    ring(0.18, 0.12, 0.126, 0.13, [[th, 1]], 0.4, folds(0.024, 2, 2.4 * s)),
    ring(0.26, 0.114, 0.12, 0.12, [[th, 1]], 0.5, folds(0.03, 2, 3.7 * s)),
    ring(0.335, 0.11, 0.115, 0.115, [[th, 0.9], [kn, 0.1]], 0.45, folds(0.034, 3, 0.8 * s)),
    ring(0.395, 0.109, 0.116, 0.113, [[th, 0.45], [kn, 0.55]], 0.35, folds(0.034, 3, 2 * s)),
    ring(0.436, 0.109, 0.118, 0.112, [[kn, 1]], 0.3, folds(0.036, 3, 3.1 * s)),
    ring(0.478, 0.108, 0.115, 0.113, [[kn, 0.55], [sh, 0.45]], 0.35, folds(0.034, 3, 4.3 * s)),
    ring(0.54, 0.107, 0.111, 0.116, [[kn, 0.1], [sh, 0.9]], 0.45, folds(0.034, 2, 5.4 * s)),
    ring(0.61, 0.109, 0.112, 0.121, [[sh, 1]], 0.55, folds(0.034, 2, 0.3 * s)),
    ring(0.68, 0.113, 0.117, 0.127, [[sh, 0.8], [cu, 0.2]], 0.6, folds(0.032, 2, 1.7 * s)),
    // Bunched up on top of the boot, then wide over it.
    ring(0.735, 0.121, 0.127, 0.135, [[sh, 0.5], [cu, 0.5]], 0.6, folds(0.034, 3, 2.9 * s)),
    ring(0.775, 0.118, 0.124, 0.132, [[sh, 0.25], [cu, 0.75]], 0.6, folds(0.03, 3, 4 * s)),
    ring(0.82, 0.126, 0.134, 0.143, [[cu, 1]], 0.8, folds(0.026, 3, 5.1 * s)),
    ring(0.872, 0.13, 0.14, 0.152, [[cu, 1]], 0.9, folds(0.026, 3, 0.9 * s)),
    ring(0.884, 0.12, 0.13, 0.142, [[cu, 1]], 0.9),
    ring(0.85, 0.08, 0.09, 0.095, [[cu, 0.7], [sh, 0.3]], 0.5),
  ], PART.pants);
}

function boot(solid, side, s) {
  const x = s * SIZE.hipHalf;
  const foot = [[`boot${side}`, 1]];
  const shin = `shin${side}`;
  const sec = (z, half, low, high, hold = foot) => ({ z, x, half, low, high, hold });
  solid.bar([
    sec(-0.215, 0.03, 0.036, 0.062),
    sec(-0.2, 0.046, 0.034, 0.082),
    sec(-0.14, 0.052, 0.034, 0.098),
    sec(-0.075, 0.051, 0.034, 0.136),
    sec(-0.02, 0.05, 0.034, 0.182),
    sec(0.05, 0.05, 0.034, 0.186),
    sec(0.09, 0.046, 0.034, 0.15),
    sec(0.108, 0.034, 0.038, 0.1),
  ], PART.boot);
  // The shaft leans forward with the shin. Mostly under the pants, seen when a leg folds.
  const tube = (y, wide, z, hold) => ({ y, x, wide, front: wide * 1.05, back: wide * 1.2, z, hold });
  solid.tube(10, [
    tube(0.46, 0.066, 0.004, [[shin, 1]]),
    tube(0.36, 0.07, 0.006, [[shin, 1]]),
    tube(0.24, 0.062, 0.004, [[shin, 1]]),
    tube(0.15, 0.056, 0, [[shin, 0.5], [`boot${side}`, 0.5]]),
    tube(0.1, 0.05, 0, foot),
  ], PART.boot);
  // Toe piece and heel piece stay with the ski.
  const ski = [[`ski${side}`, 1]];
  solid.bar([sec(-0.262, 0.026, 0.014, 0.05, ski), sec(-0.196, 0.032, 0.014, 0.066, ski)], PART.grip);
  solid.bar([sec(0.104, 0.03, 0.014, 0.084, ski), sec(0.176, 0.024, 0.014, 0.05, ski)], PART.grip);
}

// ----------------------------------------------------------------------------------------- skis

/** 1.8 m long and a tenth wide, turned up at both ends, and it bends. */
function ski(solid, side, s) {
  const x = s * SIZE.hipHalf;
  const sec = (z, half, low, thick) => {
    // How much of the bend each end has taken on by here.
    const k = Math.min(1, Math.max(0, (Math.abs(z) - 0.2) / 0.62));
    const end = z < 0 ? `tip${side}` : `tail${side}`;
    return { z, x, half, low, high: low + thick, hold: k > 0 ? [[end, k], [`ski${side}`, 1 - k]] : [[`ski${side}`, 1]] };
  };
  solid.bar([
    sec(-0.94, 0.014, 0.112, 0.007),
    sec(-0.932, 0.034, 0.104, 0.007),
    sec(-0.905, 0.05, 0.083, 0.008),
    sec(-0.865, 0.0585, 0.057, 0.009),
    sec(-0.81, 0.0625, 0.031, 0.01),
    sec(-0.74, 0.0625, 0.012, 0.012),
    sec(-0.65, 0.059, 0.002, 0.014),
    sec(-0.5, 0.054, 0, 0.017),
    sec(-0.3, 0.05, 0, 0.021),
    sec(0, 0.0485, 0, 0.024),
    sec(0.3, 0.0505, 0, 0.02),
    sec(0.46, 0.054, 0, 0.017),
    sec(0.6, 0.0575, 0.002, 0.014),
    sec(0.69, 0.0595, 0.011, 0.012),
    sec(0.76, 0.058, 0.028, 0.01),
    sec(0.81, 0.052, 0.047, 0.009),
    sec(0.845, 0.04, 0.063, 0.008),
    sec(0.86, 0.018, 0.071, 0.007),
  ], PART.base, PART.ski);
}

// ---------------------------------------------------------------------------- hands and what's in them

function glove(solid, side, s) {
  const x = s * SIZE.shoulderHalf;
  const y = placeOf(`hand${side}`).y;
  const hold = [[`hand${side}`, 1]];
  const ring = (d, wide, front, back, z = 0) => ({ y: y - d, x, wide, front, back, z, square: 2.3, hold });
  // A closed fist in a padded glove, knuckles down when the arm hangs.
  solid.tube(10, [
    ring(-0.04, 0.046, 0.05, 0.05),
    ring(0.0, 0.05, 0.054, 0.054),
    ring(0.028, 0.045, 0.05, 0.05),
    ring(0.055, 0.047, 0.06, 0.055),
    ring(0.09, 0.047, 0.062, 0.056),
    ring(0.116, 0.036, 0.05, 0.046),
    ring(0.126, 0.014, 0.024, 0.022),
  ], PART.glove);
  // Thumb, on the front and a bit to the inside.
  solid.tube(6, [
    { y: y - 0.03, x: x - s * 0.02, wide: 0.014, z: -0.048, hold },
    { y: y - 0.05, x: x - s * 0.024, wide: 0.02, z: -0.062, hold },
    { y: y - 0.08, x: x - s * 0.026, wide: 0.02, z: -0.066, hold },
    { y: y - 0.104, x: x - s * 0.026, wide: 0.012, z: -0.06, hold },
  ], PART.glove);
}

function pole(solid, side) {
  const { x, y } = placeOf(`pole${side}`);
  const hold = [[`pole${side}`, 1]];
  const ring = (d, wide) => ({ y: y - d, x, wide, hold });
  solid.tube(6, [ring(-0.085, 0.012), ring(-0.075, 0.019), ring(-0.05, 0.015), ring(0.06, 0.015), ring(0.075, 0.009)], PART.grip);
  solid.tube(5, [ring(0.05, 0.0095), ring(0.6, 0.0088), ring(1.02, 0.0075), ring(1.08, 0.0065), ring(SIZE.pole, 0.002)], PART.pole);
  solid.tube(8, [ring(1.005, 0.012), ring(1.018, 0.046), ring(1.026, 0.044), ring(1.032, 0.012)], PART.grip);
}

// ---------------------------------------------------------------------------------------- the head

function head(solid) {
  const hold = [['head', 1]];
  // Neck warmer pulled up over the nose. Never a face.
  solid.tube(14, [
    { y: HEAD - 0.005, wide: 0.088, front: 0.112, back: 0.1, hold },
    { y: HEAD - 0.055, wide: 0.09, front: 0.126, back: 0.1, hold },
    { y: HEAD - 0.095, wide: 0.08, front: 0.118, back: 0.094, hold },
    { y: HEAD - 0.13, wide: 0.072, front: 0.09, back: 0.086, hold: [['head', 0.7], ['neck', 0.3]] },
    { y: HEAD - 0.175, wide: 0.07, front: 0.07, back: 0.078, hold: [['neck', 1]] },
    { y: HEAD - 0.22, wide: 0.076, front: 0.07, back: 0.08, hold: [['neck', 0.6], ['chest', 0.4]] },
  ], PART.mask);
  // Goggles: a band round the front that sticks out under the rim of the helmet.
  const lens = (y, k) => ({
    y: HEAD + y, wide: 0.112 * k, front: 0.17 * k, back: 0.02, square: 2.7, z: -0.004, hold,
  });
  solid.tube(16, [lens(0.05, 0.9), lens(0.043, 0.98), lens(0.024, 1), lens(-0.008, 1), lens(-0.03, 0.97), lens(-0.038, 0.88)], PART.goggles);
  // The helmet, cut higher over the goggles and lower at the back of the neck.
  const rim = (deep) => (a) => {
    const c = Math.cos(a);
    return c > 0 ? deep * c * c : -0.034 * c * c;
  };
  const shell = [
    [0.142, 0.02, 0.024, 0.026, 0],
    [0.139, 0.05, 0.06, 0.062, 0],
    [0.127, 0.081, 0.1, 0.1, 0],
    [0.104, 0.107, 0.131, 0.13, 0.002],
    [0.072, 0.124, 0.149, 0.148, 0.008],
    [0.034, 0.131, 0.155, 0.156, 0.022],
    [-0.006, 0.131, 0.156, 0.156, 0.052],
    [-0.04, 0.127, 0.152, 0.148, 0.084],
    [-0.054, 0.12, 0.144, 0.138, 0.094],
    [-0.046, 0.102, 0.122, 0.12, 0.092],
  ].map(([y, wide, front, back, deep]) => ({ y: HEAD + y, wide, front, back, z: 0.006, tilt: deep ? rim(deep) : undefined, hold }));
  solid.tube(20, shell, PART.helmet);
}

/** The hood bunched up behind the helmet (black outfit, p.24). */
function hoodDown(solid) {
  const y = placeOf('hoodDown').y;
  const soft = [['hoodDown', 1]];
  const low = [['hoodDown', 0.5], ['chest', 0.5]];
  solid.tube(18, [
    { y: y + 0.13, wide: 0.05, front: 0.02, back: 0.035, z: 0.17, hold: soft },
    { y: y + 0.118, wide: 0.098, front: 0.05, back: 0.062, z: 0.166, hold: soft, dent: folds(0.03, 2, 1) },
    { y: y + 0.085, wide: 0.134, front: 0.09, back: 0.088, z: 0.15, hold: soft, dent: folds(0.035, 2, 2.2) },
    { y: y + 0.045, wide: 0.15, front: 0.15, back: 0.108, z: 0.132, square: 2.3, hold: soft, dent: folds(0.035, 3, 3.1) },
    { y: y + 0.005, wide: 0.155, front: 0.2, back: 0.108, z: 0.118, square: 2.3, hold: soft, dent: folds(0.03, 3, 4.4) },
    { y: y - 0.035, wide: 0.15, front: 0.2, back: 0.092, z: 0.104, square: 2.2, hold: low },
    { y: y - 0.07, wide: 0.11, front: 0.15, back: 0.06, z: 0.09, hold: [['chest', 1]] },
  ], PART.hood);
}

/** The hood pulled over the head (white outfit): one egg with dark goggles looking out of it. */
function hoodUp(solid) {
  const up = [['hoodUp', 1]];
  // The opening: cloth steps back round the goggles.
  const open = (deep) => (a) => {
    const c = Math.cos(a);
    const k = c > 0.5 ? Math.min(1, (c - 0.5) / 0.22) : 0;
    return 1 - deep * k * k * (3 - 2 * k);
  };
  const ring = (y, wide, front, back, deep, hold = up) => ({
    y: HEAD + y, wide, front, back, z: 0.012, square: 2.1, hold, dent: deep ? open(deep) : undefined,
  });
  solid.tube(24, [
    ring(0.176, 0.02, 0.03, 0.03),
    ring(0.17, 0.062, 0.085, 0.08),
    ring(0.15, 0.1, 0.132, 0.122),
    ring(0.116, 0.13, 0.168, 0.152),
    ring(0.08, 0.146, 0.186, 0.17),
    ring(0.062, 0.15, 0.184, 0.175, 0.05),
    ring(0.044, 0.153, 0.18, 0.178, 0.3),
    ring(0.0, 0.155, 0.176, 0.18, 0.42),
    ring(-0.05, 0.151, 0.172, 0.174, 0.42),
    ring(-0.09, 0.142, 0.164, 0.162, 0.3),
    ring(-0.115, 0.136, 0.156, 0.152, 0.05, [['hoodUp', 0.8], ['neck', 0.2]]),
    ring(-0.15, 0.142, 0.146, 0.15, 0, [['hoodUp', 0.45], ['neck', 0.25], ['chest', 0.3]]),
    ring(-0.195, 0.16, 0.13, 0.15, 0, [['chest', 1]]),
    ring(-0.235, 0.15, 0.1, 0.12, 0, [['chest', 1]]),
  ], PART.hood);
}
