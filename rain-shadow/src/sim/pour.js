// Pour: 22 m gap, 31 degree lip, 52 km/h (p.36 and p.47), at the bottom of a groomed run
// from Button Shack. Local coordinates: s runs down the hill, t runs to the skier's right.
//
// Two profiles make the shape. The hill is the ground a groomer would leave. The jump is the
// snow Wen pushed up on top of it, cut square with walls taller than a person (p.11, Video 4).

import { drawProfile } from './profile.js';
import { SURFACES } from './numbers.js';

export const LIP_ANGLE = 31;
export const GAP = 22;

const RUN_IN = 45.8; // meters of 20 degree run-in: 52 km/h at the lip from one push and a crouch
const KICKER_R = 16;

const hill = drawProfile(0, 0, -2)
  .line(9)
  .arc(-15, 40)
  .line(80)
  .arc(-10, 70)
  .line(32)
  .arc(-17, 70)
  .line(62)
  .arc(-11, 70)
  .line(46)
  .arc(-3, 45)
  .line(12)
  .mark('gate') // where you stand above Pour
  .line(1.6)
  .arc(-20, 14)
  .line(RUN_IN)
  .arc(-4, 26)
  .line(2)
  .mark('kicker')
  .line(25.5)
  .arc(-29, 24)
  .line(27)
  .arc(-6, 44)
  .line(48)
  .arc(-12, 110) // and on down the park, to the pipe and the foot of Button
  .line(60)
  .done();

const k = hill.marks.kicker;
const jump = drawProfile(k.s, k.y, k.angle)
  .arc(LIP_ANGLE, KICKER_R)
  .mark('lip')
  .drop(0.2)
  .mark('deck')
  .line(16, -2)
  .arc(-33, 14) // a long, round knuckle: coming up a little short is survivable
  .mark('landing')
  .line(60)
  .done();

export const LIP = jump.marks.lip;
export const GATE = hill.marks.gate;
export const KNUCKLE_S = LIP.s + GAP; // halfway round the roll, where flat becomes landing
export const RUN_END = hill.endS;

// Half widths, in meters.
const LIP_HALF = 3.2;
const DECK_HALF = 5;
const LANDING_HALF = 8;
export const GROOMED_HALF = 15;
export const TREE_LINE = 21;
/** Trees in the middle of the run: how far down, and how far off the middle. */
export const ISLAND = [
  [122, -1.5], [128, 3.8], [131, -5.2], [137, -0.4], [141, 5.6], [146, -4.6],
  [150, 1.4], [156, -2.2], [160, 4.4], [166, -0.8],
];

const a = { y: 0, slope: 0 };
const b = { y: 0, slope: 0 };

/** The run wanders a little on its way down, then lines up with the jump. */
export function center(s) {
  if (s <= 20 || s >= 250) return 0;
  const u = (s - 20) / 230;
  return 9 * Math.sin(u * Math.PI * 2) * Math.sin(u * Math.PI);
}

function smooth(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x * x * (3 - 2 * x);
}

const w = { half: 0, wall: 0, edge: 0 };

/** Half the width of the jump at s, how wide its side walls are, and where they end. */
export function jumpHalf(s) {
  if (s <= LIP.s) {
    // The kicker narrows toward the lip and its walls are cut square.
    const u = Math.max(0, (s - k.s) / (LIP.s - k.s));
    w.half = LIP_HALF + (1 - u) * 1.6;
    w.wall = 0.35;
  } else {
    const u = smooth((s - LIP.s - 12) / 14);
    w.half = DECK_HALF + (LANDING_HALF - DECK_HALF) * u;
    w.wall = 0.35 + 3.2 * u;
  }
  w.edge = w.half + w.wall;
  return w;
}

/** How much of the jump is here, 0 to 1, across its width. */
function jumpWidth(s, t) {
  const { half, wall } = jumpHalf(s);
  return 1 - smooth((Math.abs(t) - half) / wall);
}

/** Zero at or below nothing, then rises without a kink. */
function ease(d) {
  const e = 0.12;
  if (d <= 0) return 0;
  if (d < e) return (d * d) / (2 * e);
  return d - e / 2;
}

/** What Wen pushed up on top of the hill: how much higher the jump is than the run under it. */
export function raised(s, t) {
  if (s <= k.s || s >= jump.endS) return 0;
  const here = jumpWidth(s, t);
  if (here <= 0) return 0;
  hill.at(s, a);
  jump.at(s, b);
  return ease(b.y - a.y) * here;
}

/** The run without the jump. */
export function run(s, t) {
  hill.at(s, a);
  let y = a.y;
  // Beyond the corduroy the ground banks up on both sides, so the hill always leads you back.
  const off = Math.abs(t - center(s));
  if (off > GROOMED_HALF) {
    const o = off - GROOMED_HALF;
    y += o < 2 ? 0.035 * o * o : 0.14 + 0.14 * (o - 2) + 0.0011 * (o - 2) * (o - 2);
  }
  // Rolls in the groomer, gone before the gate.
  if (s > 60 && s < 250) {
    const f = smooth((s - 60) / 25) * smooth((250 - s) / 25);
    y += f * 0.32 * Math.sin((s - 60) * 0.21);
  }
  return y;
}

export const height = (s, t) => run(s, t) + raised(s, t);

export function surface(s, t) {
  const off = Math.abs(t - center(s));
  if (off > GROOMED_HALF + 1) return SURFACES.powder;
  return s > GATE.s ? SURFACES.salted : SURFACES.groomed;
}

export const profiles = { hill, jump };
