// Short Shift: the 25 m practice dune beside the station (p.42). One push, one back flip,
// soft landing. Local coordinates: s runs down the steep west face, t to the skier's right.
//
// Dry sand at 34 degrees lets you slide, flat sand stops you (p.49), so the speed has to come
// from a short steep brow above the brink. Dunes that get wind from two sides really do grow
// that little second ridge near the top.

import { drawProfile } from './profile.js';
import { SURFACES } from './numbers.js';

export const HEIGHT = 25;
export const REPOSE = 34; // the steepest dry sand will stand (p.49)

const TOE_R = 15;
const toeDrop = TOE_R * (1 - Math.cos((REPOSE * Math.PI) / 180));

/** The gentle side, the same for both lines: up from the flat to a 25 m crest at s = 0. */
function fromTheEast() {
  const climb = 13 * (Math.PI / 180);
  const bends = (40 + 24) * (1 - Math.cos(climb));
  const run = (HEIGHT - bends) / Math.tan(climb) + (40 + 24) * Math.sin(climb);
  return drawProfile(-run - 1.2 - 80, 0, 0).line(80).arc(13, 40).lineToHeight(HEIGHT - 24 * (1 - Math.cos(climb))).arc(0, 24).line(1.2);
}

// The line everybody hits: brow, brink, steep face.
const hit = fromTheEast()
  .mark('top')
  .arc(-REPOSE, 4)
  .line(16.5)
  .arc(0, 6)
  .line(0.4)
  .mark('brink')
  .arc(-REPOSE, 0.9)
  .lineToHeight(toeDrop)
  .arc(0, TOE_R)
  .mark('toe')
  .line(200)
  .done();

// Either side of it the face is just a face.
const plain = fromTheEast()
  .arc(-REPOSE, 3.5)
  .lineToHeight(toeDrop)
  .arc(0, TOE_R)
  .mark('toe')
  .line(200)
  .done();

export const TOP = hit.marks.top;
export const BRINK = hit.marks.brink;
export const TOE = hit.marks.toe;
// You start with your tips over the edge. One push and you are going.
export const START_S = 4 * Math.sin((9 * Math.PI) / 180);

const HIT_HALF = 4.5;
const HIT_BLEND = 20; // any quicker and the sides would be steeper than dry sand can stand

const a = { y: 0, slope: 0 };
const b = { y: 0, slope: 0 };

function smooth(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x * x * (3 - 2 * x);
}

/** How far the crest has dropped, and how far its horns have crept downwind, at this width. */
function lower(t) {
  const u = Math.abs(t) / 95;
  const gone = HEIGHT + 2;
  return u >= 1 ? gone : gone * (1 - (1 - u * u) * (1 - u * u));
}

/** Where the steep face runs out onto the flat, measured from the crest. */
export function toeAt(t) {
  return Math.max(3.4, 45 - lower(t) / Math.tan((REPOSE * Math.PI) / 180));
}

// Hit the brink slowly and it crumbles under you (p.50). One slump at a time is plenty.
export const SLUMP = { deep: 0.62, long: 1.8, wide: 1.9 }; // meters: down, along the way you go, across it
export const slump = { t: 0, amount: 0 };

function slumped(x, t) {
  const u = (x - BRINK.s) / SLUMP.long;
  const w = (t - slump.t) / SLUMP.wide;
  const d = u * u + w * w;
  return d >= 1 ? 0 : SLUMP.deep * slump.amount * (1 - d) * (1 - d);
}

/** How much lower the sand is here than before anybody came. */
export const sunk = (s, t) => (slump.amount > 0 ? slumped(s - (t * t) / 260, t) : 0);

export function height(s, t) {
  const down = lower(t);
  const horn = (t * t) / 260;
  const x = s - horn;
  const w = 1 - smooth((Math.abs(t) - HIT_HALF) / HIT_BLEND);
  plain.at(x, b);
  let y = b.y;
  if (w > 0) {
    hit.at(x, a);
    y = b.y + (a.y - b.y) * w;
  }
  y -= down;
  if (slump.amount > 0) y -= slumped(x, t);
  // Lower dunes reach the flat sooner, at the same steepness.
  const soft = down < 1.6 ? down : 1.6;
  if (y < soft) {
    if (y <= -soft) return 0;
    const u = y + soft;
    return (u * u) / (4 * soft);
  }
  return y;
}

export function surface(s, t, slope) {
  // Steep faces are loose. The wind ripples everything gentler than that.
  return slope > 0.42 ? SURFACES.loose : SURFACES.rippled;
}

export const profiles = { hit, plain };
