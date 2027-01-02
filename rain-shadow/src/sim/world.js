// The ground. Physics and drawing both ask this file, so skis never sink or float (p.20:
// "One height for everything").
//
// World axes: x east, y up, z south, in meters. Button Shack's doorstep is the origin. The mountain itself is in
// land/mountain.js, what has been built on it in land/pieces.js, and who builds what where in land/regions/.

import * as Dune from './shortshift.js';
import * as Floor from './land/floor.js';
import * as Forest from './land/forest.js';
import * as Pour from './pour.js';
import { hitAt, inTheWay, letThemBe, raise } from './land/hits.js';
import { arrow } from './land/frames.js';
import { makeKit } from './land/kit.js';
import { mapX, mapZ, gx, gz } from './land/map.js';
import { BANK, GORGE, gorgeLine, ground, groomed, prepare, ridgeLine, riverLine, rock, snowLine, SQUARES } from './land/mountain.js';
import { noise } from './land/noise.js';
import { clock, movers } from './land/movers.js';
import { near, pieces } from './land/pieces.js';
import { extras, lifts, spots, stops } from './land/places.js';
import { railsNear, rails } from './land/rails.js';
import { regions } from './land/regions/index.js';
import { postAt } from './land/things.js';
import { SURFACES } from './numbers.js';

const EPS = 0.03;
const _slope = { dx: 0, dz: 0 };

// --------------------------------------------------------------------------------------------- height

/** How high the ground is, with everything that stands on it. */
export function height(x, z) {
  let y = ground(x, z);
  const hit = hitAt(x, z);
  if (hit >= 0) y += raise(hit, x, z);
  const list = near(x, z);
  if (list) for (let i = 0; i < list.length; i++) y = list[i].at(x, z, y);
  return y;
}

/**
 * The same without the pieces that bring their own picture: that is what the rings of ground show (view/rings.js).
 * Two more ways to ask, for whoever draws them: `order` from 1 on leaves out only the pieces that came after that number,
 * and tells in `out.rise` how much that very piece adds. And -1 takes along everything soft enough for the rings.
 */
export function bare(x, z, order = 0, out = null) {
  let y = ground(x, z);
  const hit = hitAt(x, z);
  if (hit >= 0) y += raise(hit, x, z);
  const list = near(x, z);
  if (list) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.unseen || (p.net && (order < 0 ? !p.net.soft : p.order > order))) continue;
      const before = y;
      y = p.at(x, z, y);
      if (out !== null && p.order === order) out.rise = y - before;
    }
  }
  return y;
}

/** Height, which way it faces, and what it is made of. Fills `out`, allocates nothing. */
export function sample(x, z, out) {
  const list = near(x, z);
  if (!list && hitAt(x, z) < 0) {
    out.y = ground(x, z, _slope);
    out.surface = nature(x, z, _slope.dx * _slope.dx + _slope.dz * _slope.dz);
    out.cut = false;
    out.mover = null;
    return face(out, _slope.dx, _slope.dz);
  }
  const y = height(x, z);
  const dx = slope(y - height(x - EPS, z), height(x + EPS, z) - y);
  const dz = slope(y - height(x, z - EPS), height(x, z + EPS) - y);
  out.y = y;
  out.surface = null;
  out.cut = false;
  out.mover = null;
  if (list) for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    if (!out.surface && p.made) {
      out.surface = p.made(x, z, dx, dz);
      if (out.surface && p.mover) out.mover = p.mover;
    }
    if (!out.cut && p.cut) out.cut = p.cut(x, z);
  }
  out.surface ||= nature(x, z, dx * dx + dz * dz);
  return face(out, dx, dz);
}

/** How steep it is between two sides. Right at a clean edge only the side you stand on counts: the other is thin air, or a wall. */
function slope(before, after) {
  const a = before / EPS;
  const b = after / EPS;
  const steep = Math.max(Math.abs(a), Math.abs(b)) > 2.6 && Math.abs(a - b) > 1.2;
  return steep ? (Math.abs(a) < Math.abs(b) ? a : b) : (a + b) / 2;
}

function face(out, dx, dz) {
  const l = 1 / Math.sqrt(1 + dx * dx + dz * dz);
  out.nx = -dx * l;
  out.ny = l;
  out.nz = -dz * l;
  return out;
}

export function makeSample() {
  return { y: 0, nx: 0, ny: 1, nz: 0, surface: SURFACES.groomed, cut: false, mover: null };
}

// -------------------------------------------------------------------------------------- what it is made of

/** East of this the old lake left salt instead of sand. */
export const saltEdge = (Z) => (Z < 2670 ? 5680 : Z > 2760 ? 4700 : 5680 - ((Z - 2670) / 90) * 980) + 14 * Math.sin(Z / 37);

/** Nobody has built anything here: snow, sand, salt or rock. `steep` is the slope, squared. */
function nature(x, z, steep) {
  const X = mapX(x);
  const Z = mapZ(z);
  if (X < 260 && Math.abs(X - riverLine(Z)) < BANK) return SURFACES.water;
  if (X > saltEdge(Z)) return SURFACES.saltflat;
  if (X > snowLine(Z)) return steep > 0.18 ? SURFACES.loose : SURFACES.rippled;
  if (groomed(x, z) > 0) return SURFACES.groomed;
  if (steep > 2.4 || (X > 3000 && rock(X, Z) > 0.5)) return SURFACES.rock;
  // The wind packs what lies near the ridge and beyond it. Below, it stays as it fell.
  if (X + 60 * noise(X / 90, Z / 90, 7) > ridgeLine(Z) - 110) return SURFACES.slab;
  return Math.hypot((X - 640) / 330, (Z - 2080) / 420) < 1 + 0.1 * noise(X / 40, Z / 40, 8) ? SURFACES.hardpack : SURFACES.powder;
}

export const isSand = (x, z) => mapX(x) > snowLine(mapZ(z));

// ------------------------------------------------------------------------------------ the two from stage 1

const DUNE_X = gx(5030);
const DUNE_Y = -200;
const DUNE_Z = gz(2600);

export const POUR = {
  lipX: -Pour.LIP.s,
  lipY: Pour.LIP.y,
  knuckleX: -Pour.KNUCKLE_S,
  landingX: -Pour.profiles.jump.marks.landing.s,
  softEndX: -(Pour.LIP.s + 44), // past here the hill has stopped falling away under you
  endX: -Pour.RUN_END,
  startX: 0,
};

export const SHIFT = {
  x: DUNE_X,
  y: DUNE_Y,
  z: DUNE_Z,
  brinkX: DUNE_X - Dune.BRINK.s,
  brinkY: DUNE_Y + Dune.BRINK.y,
  toeX: DUNE_X - Dune.TOE.s,
};

/** Is this the crumbly edge at the top of the dune? */
export function onBrink(x, z) {
  const s = DUNE_X - x - Dune.BRINK.s;
  return s > -1.5 && s < 0.7 && Math.abs(DUNE_Z - z) < 6;
}

/** Let the brink go a little more under somebody standing at z. Returns how far it has gone. */
export function crumble(z, by) {
  if (Dune.slump.amount === 0) Dune.slump.t = DUNE_Z - z;
  Dune.slump.amount = Math.min(1, Dune.slump.amount + by);
  return Dune.slump.amount;
}

/** The wind puts the brink back while you are on your way to the marker. */
export function mendBrink() {
  Dune.slump.amount = 0;
}

export const slump = Dune.slump;

/** How much lower the sand is here than before the brink gave way. */
export const sunk = (x, z) => (Dune.slump.amount > 0 && Math.abs(x - SHIFT.brinkX) < 8 && Math.abs(z - DUNE_Z) < 12 ? Dune.sunk(DUNE_X - x, DUNE_Z - z) : 0);

// ------------------------------------------------------------------------------------------ everybody builds

const world = { height, ground };
const kits = regions.map((r) => makeKit(world, r.name));
regions.forEach((r, i) => r.shape?.(kits[i]));
regions.forEach((r, i) => r.build?.(kits[i]));
clock.on = true; // and from now on the trains run

/** Work out the whole mountain ahead of time, a part `n` of `PARTS` at a time, so nothing has to wait for it later. */
export const PARTS = SQUARES;
export { prepare };

// --------------------------------------------------------------------------------------------------- places

/**
 * Places you can go to. `x, z` is where the boots go, `fx, fz` which way you face, `speed` how fast you already are.
 * `end` is how many meters further on the only way to another try is back up.
 */
export const PLACES = {};
let keepClear = null; // (x, z) => true where nature must not put anything
for (const p of [...spots, ...stops, ...extras, ...lifts]) {
  if (!p.start) continue;
  const [fx, fz] = arrow(p.start.faces);
  const { X, Z, speed, end, gate } = p.start;
  PLACES[p.key] = { ...p, x: gx(X), z: gz(Z), fx, fz, speed, end, gate: gate && { x: gx(gate[0]), z: gz(gate[1]) } };
}

// Now that everything stands and everybody knows where they arrive, nature may have the rest.
keepClear = (x, z) => {
  for (const key in PLACES) {
    // Around a start, and for the first meters of the way down from it.
    const p = PLACES[key];
    const on = (x - p.x) * p.fx + (z - p.z) * p.fz;
    const aside = (z - p.z) * p.fx - (x - p.x) * p.fz;
    if (on > -20 && on < 70 && Math.abs(aside) < 16) return true;
  }
  return Forest.cleared(x, z); // where a builder keeps trees away, something is going on already
};
letThemBe(keepClear);

/** Past the lip of the place you came for, or down off its dune: from here the only way to another try is back up. */
export function below(x, z, home) {
  const p = PLACES[home];
  if (!p) return false;
  const on = (x - p.x) * p.fx + (z - p.z) * p.fz;
  return on > p.end && on < p.end + 420 && Math.abs((z - p.z) * p.fx - (x - p.x) * p.fz) < 200;
}

/**
 * "There are no invisible walls. Every edge has a reason" (p.29). Past the end of the map this says which one: the river in
 * the west, the patrol's rope in the north, the gorge in the south, the haze over the salt in the east. Or nothing.
 */
export function endAt(x, y, z) {
  const X = mapX(x);
  const Z = mapZ(z);
  if (X < 60) return 'river';
  if (X > 6120) return 'haze';
  if (Z < -60) return 'rope';
  const line = Z > 4000 ? gorgeLine(X) : Infinity;
  if (Z > line + GORGE.half + 6) return 'gorge';
  return Z > line - GORGE.half && y < ground(x, gz(line - GORGE.half - 12)) - 8 ? 'gorge' : '';
}

export const offTheMap = (x, z) => endAt(x, ground(x, z), z) !== '';

/** Is this the edge of a cliff or a cornice, give or take three meters? */
export function onCliff(x, z) {
  const list = near(x, z);
  if (!list) return false;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if ((p.of || p).kind === 'cliff' && height(x, z) - ground(x, z) > 0.8) return true;
  }
  return false;
}

/** The name of whatever stands at this point and is higher than `y` there: the last thing that was put on top. Nothing if it is the hill itself. */
export function standsAt(x, z, y = -Infinity) {
  const list = near(x, z);
  let name = '';
  let high = ground(x, z);
  if (list) for (let i = 0; i < list.length; i++) {
    const before = high;
    high = list[i].at(x, z, high);
    if (high > y && high - before > 0.1) name = list[i].name || name;
  }
  return name;
}

const AROUND = [[0, 0], [1.7, 0], [-1.7, 0], [0, 1.7], [0, -1.7]];

/** Water to go under in. A creek that your skis reach across is none. */
export function deep(x, z) {
  let wet = 0;
  for (let i = 0; i < AROUND.length; i++) if (sample(x + AROUND[i][0], z + AROUND[i][1], _g).surface.kind === 'water') wet++;
  return wet >= 4;
}

const RIDDEN = { pipe: true, sweep: true, ramp: true, field: true };

/**
 * Has something been built here that you can ride up like a wall? Mountains, dunes, cliffs, boulders and roofs are none,
 * however steep: on those you only ever go down.
 */
export function wallAt(x, z) {
  const list = near(x, z);
  if (!list) return false;
  let y = ground(x, z);
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    const before = y;
    y = p.at(x, z, y);
    if (y - before > 0.05 && RIDDEN[(p.of || p).kind]) return true;
  }
  return false;
}

/** Inside a pipe: the way it runs here, how far along you are and how long it is, into `out`. False anywhere else. */
export function pipeAt(x, z, out) {
  const list = near(x, z);
  if (list) for (let i = 0; i < list.length; i++) if (list[i].flow && list[i].flow(x, z, out)) return true;
  return false;
}

let lips = []; // all the pieces that have one...
let counted = 0; // ...out of so many
/** The jump whose lip this is, give or take two meters, or null. */
export function jumpAt(x, z) {
  if (counted !== pieces.length) {
    counted = pieces.length;
    lips = pieces.filter((p) => p.lip);
  }
  for (let i = 0; i < lips.length; i++) {
    const p = lips[i];
    const s = (x - p.lip.x) * p.frame.fx + (z - p.lip.z) * p.frame.fz;
    const t = (z - p.lip.z) * p.frame.fx - (x - p.lip.x) * p.frame.fz;
    if (s > -14 && s < 2 && Math.abs(t) < 9) return p;
  }
  return null;
}

// ---------------------------------------------------------------------------------- what you can run into

/** Groomed snow, roofs and ramps keep trees away. */
const _g = makeSample();
const planting = {
  height,
  free(x, z) {
    if (groomed(x, z) > -5 || inTheWay(x, z)) return false;
    const list = near(x, z);
    const y = ground(x, z);
    if (list) for (let i = 0; i < list.length; i++) if (!list[i].trees && Math.abs(list[i].at(x, z, y) - y) > 0.02) return false;
    sample(x, z, _g);
    return _g.ny > 0.72 && _g.surface.kind !== 'water';
  },
};

/** The trees of one square of 64 m: x, y, z, height and trunk of each, one after the other. */
export const trees = (i, j) => Forest.plant(i, j, planting);
export const WOODS = Forest.PATCH;
/** The ones somebody planted by hand. */
export const TREES = Forest.single;

/** Nothing hard lies on a run, in front of a small kicker, where somebody arrives or where a builder wants it clear. */
const laying = {
  free: (x, z) => groomed(x, z) <= -2 && !inTheWay(x, z) && !(keepClear && keepClear(x, z)) && !standsAt(x, z),
  look: (x, z) => (sample(x, z, _g).surface.kind === 'water' || _g.ny < 0.7 ? null : _g),
};
/** Boulders, stumps and logs of one square of 64 m (land/floor.js), twelve numbers for each. */
export const lying = (i, j) => Floor.lying(i, j, trees(i, j), laying);

const _tree = { x: 0, y: 0, z: 0, height: 0, trunk: 0, name: 'tree' };

const _lies = { ..._tree };

/** The first thing standing within `reach` of this point, a tree, a lamp, a lift tower, a boulder, or null. */
export function treeAt(x, z, reach) {
  const near = postAt(x, z, reach);
  if (near) return near;
  const i0 = Math.floor((x - 1) / WOODS);
  const i1 = Math.floor((x + 1) / WOODS);
  const j0 = Math.floor((z - 1) / WOODS);
  const j1 = Math.floor((z + 1) / WOODS);
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const list = trees(i, j);
      for (let k = 0; k < list.length; k += 5) {
        const dx = list[k] - x;
        if (dx > 1.2 || dx < -1.2) continue;
        const dz = list[k + 2] - z;
        const r = list[k + 4] + reach;
        if (dx * dx + dz * dz >= r * r) continue;
        _tree.x = list[k];
        _tree.y = list[k + 1];
        _tree.z = list[k + 2];
        _tree.height = list[k + 3];
        _tree.trunk = list[k + 4];
        return _tree;
      }
    }
  }
  // They lie up to 4 m away from the tree they belong to, and now and then in the square beside it.
  const a1 = Math.floor((x + 4) / WOODS);
  const b0 = Math.floor((z - 4) / WOODS);
  const b1 = Math.floor((z + 4) / WOODS);
  for (let a = Math.floor((x - 4) / WOODS); a <= a1; a++) {
    for (let b = b0; b <= b1; b++) {
      const found = Floor.lyingAt(lying(a, b), x, z, reach, _lies);
      if (found) return found;
    }
  }
  return null;
}

/** What is rolling over this very point, or null. */
export function moverAt(x, z, room) {
  for (let i = 0; i < movers.length; i++) {
    const m = movers[i].move(clock.t);
    if (m.covers(x, z, room)) return m;
  }
  return null;
}

export { ground };
export { gust, wind } from './land/wind.js';
export { clock, movers, pieces, rails, railsNear };
