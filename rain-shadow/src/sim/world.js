// The ground. Physics and drawing both ask this file, so skis never sink or float (p.20:
// "One height for everything").
//
// World axes: x east, y up, z south, in meters. Both spots face west, like on the map.
// Button Shack's doorstep is the origin. Short Shift sits where the map puts it.

import * as Pour from './pour.js';
import * as Dune from './shortshift.js';
import { SURFACES } from './numbers.js';
import { makeRandom } from './random.js';

const DUNE_X = 2604;
const DUNE_Y = -200;
const DUNE_Z = -640;
const BORDER_X = 1300; // everything east of here belongs to the dune

const EPS = 0.03;

export function isSand(x) {
  return x > BORDER_X;
}

export function height(x, z) {
  if (x > BORDER_X) return DUNE_Y + Dune.height(DUNE_X - x, DUNE_Z - z);
  return Pour.height(-x, -z);
}

/** Height, normal, steepness and surface at a point. Fills `out`, allocates nothing. */
export function sample(x, z, out) {
  if (x > BORDER_X) {
    const s = DUNE_X - x;
    const t = DUNE_Z - z;
    const y = Dune.height(s, t);
    const ds = (Dune.height(s + EPS, t) - Dune.height(s - EPS, t)) / (2 * EPS);
    const dt = (Dune.height(s, t + EPS) - Dune.height(s, t - EPS)) / (2 * EPS);
    return finish(out, DUNE_Y + y, ds, dt, Dune.surface(s, t, Math.hypot(ds, dt)));
  }
  const s = -x;
  const t = -z;
  const y = Pour.height(s, t);
  // Right at the lip only look back up the kicker: the far side is thin air.
  let s0 = s - EPS;
  let s1 = s + EPS;
  if (s <= Pour.LIP.s && s1 > Pour.LIP.s) s1 = s;
  else if (s > Pour.LIP.s && s0 <= Pour.LIP.s) s0 = s;
  const ds = (Pour.height(s1, t) - Pour.height(s0, t)) / (s1 - s0);
  const dt = (Pour.height(s, t + EPS) - Pour.height(s, t - EPS)) / (2 * EPS);
  return finish(out, y, ds, dt, Pour.surface(s, t));
}

function finish(out, y, ds, dt, surface) {
  // s runs to -x and t runs to -z, so the slopes flip twice and the normal is (ds, 1, dt).
  const l = 1 / Math.sqrt(1 + ds * ds + dt * dt);
  out.y = y;
  out.nx = ds * l;
  out.ny = l;
  out.nz = dt * l;
  out.surface = surface;
  return out;
}

/** Past the end of what is drawn there is nothing to ski on. */
export function offTheMap(x, z) {
  if (x > BORDER_X) return Math.hypot(x - DUNE_X, z - DUNE_Z) > 900;
  return x > 30 || x < -(Pour.RUN_END + 40) || Math.abs(z) > 120;
}

/** Past the lip, or down off the dune: from here the only way to another try is back up. */
export const below = (x) => x < (isSand(x) ? SHIFT.brinkX : POUR.lipX);

/** Down next to the landing instead of on it. */
export function beside(x, z) {
  return !isSand(x) && x < POUR.lipX && x > POUR.softEndX && Math.abs(z) > Pour.jumpHalf(-x).half;
}

/** Is this the crumbly edge at the top of the dune? */
export function onBrink(x, z) {
  if (x <= BORDER_X) return false;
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
export const sunk = (x, z) => (x > BORDER_X ? Dune.sunk(DUNE_X - x, DUNE_Z - z) : 0);

export function makeSample() {
  return { y: 0, nx: 0, ny: 1, nz: 0, surface: SURFACES.groomed };
}

/**
 * Places you can stand. `x, z` is where the boots go, `fx, fz` is which way you face.
 * `shack` is the top of the run, `pour` the gate above the jump, `shift` the top of the dune.
 * `rolling` is where the game drops you in instead: halfway down the run-in and already moving,
 * at the speed one push would have given you there. Four seconds to the lip, every time.
 */
export const PLACES = {
  shack: { name: 'Button Shack', x: -6, z: 0, fx: -1, fz: 0 },
  pour: { name: 'Pour', x: -(Pour.GATE.s + 0.4), z: 0, fx: -1, fz: 0, rolling: { x: -(Pour.LIP.s - 53), speed: 31 / 3.6 } },
  shift: { name: 'Short Shift', x: DUNE_X - Dune.START_S, z: DUNE_Z, fx: -1, fz: 0 },
};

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

// ---------------------------------------------------------------------------------------------
// Trees: gray cones with a trunk you can hit. Planted once, the same way every time.

export const TREES = plantTrees();
const CELL = 8;
const forest = new Map();
for (const tree of TREES) {
  const key = cellKey(tree.x, tree.z);
  if (!forest.has(key)) forest.set(key, []);
  forest.get(key).push(tree);
}

function cellKey(x, z) {
  return Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
}

function plantTrees() {
  const random = makeRandom(1951); // the year Odile drew the first map
  const trees = [];
  const plant = (s, t, tall) => {
    trees.push({ x: -s, z: -t, y: Pour.height(s, t), height: tall, trunk: 0.13 + tall * 0.018 });
  };
  // Both edges of the run.
  for (let s = 14; s < Pour.RUN_END - 30; s += 2.1) {
    for (const side of [-1, 1]) {
      for (let row = 0; row < 7; row++) {
        const thin = row < 2 ? 0.42 : 0.62;
        if (random() > thin) continue;
        const t = Pour.center(s) + side * (Pour.TREE_LINE + row * 4.4 + random() * 3.6);
        plant(s + random() * 2, t, 6 + random() * 7 + row * 0.5);
      }
    }
  }
  // An island in the middle of the run, with gaps you can ski through.
  const island = [
    [122, -1.5], [128, 3.8], [131, -5.2], [137, -0.4], [141, 5.6], [146, -4.6],
    [150, 1.4], [156, -2.2], [160, 4.4], [166, -0.8],
  ];
  for (const [s, off] of island) plant(s, Pour.center(s) + off, 7 + random() * 4);
  return trees;
}

/** The first tree whose trunk is within `reach` of this point, or null. */
export function treeAt(x, z, reach) {
  if (x > BORDER_X) return null;
  const cx = Math.floor(x / CELL);
  const cz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const list = forest.get((cx + i) * 4096 + cz + j);
      if (!list) continue;
      for (let k = 0; k < list.length; k++) {
        const tree = list[k];
        const dx = tree.x - x;
        const dz = tree.z - z;
        const r = tree.trunk + reach;
        if (dx * dx + dz * dz < r * r) return tree;
      }
    }
  }
  return null;
}
