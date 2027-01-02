// Reads the real shape of something built, for whoever turns it into triangles (weave.js): how high it is, how it slopes
// and what it is made of. Always with this piece and everything before it. What was put on top of it later brings its
// own picture, and would leave dents in this one.

import { near } from '../sim/land/pieces.js';
import { bare as height } from '../sim/world.js';
import { bareTone, blend, even, SIDE, TOP } from './tones.js';

const EPS = 0.03;
const WIDE = 0.12;
const MUCH = 0.0005; // meters. Less than this is nothing

export { height };

/** As in world.js: right at an edge only the side you stand on counts. */
function slope(before, after) {
  const a = before / EPS;
  const b = after / EPS;
  const steep = Math.max(Math.abs(a), Math.abs(b)) > 2.6 && Math.abs(a - b) > 1.2;
  return steep ? (Math.abs(a) < Math.abs(b) ? a : b) : (a + b) / 2;
}

let _by = 0; // the number of the piece that answered last
/** What the ground is made of here, as far as somebody built it. `dx` and `dz` are how it slopes. */
function made(x, z, dx, dz, order) {
  const list = near(x, z);
  for (let i = list ? list.length - 1 : -1; i >= 0; i--) {
    const p = list[i];
    const s = !p.unseen && (!p.net || p.order <= order) && p.made ? p.made(x, z, dx, dz) : null;
    if (!s) continue;
    _by = p.order;
    return s;
  }
  _by = 0;
  return null;
}

/**
 * The way it faces as nx, ny, nz, and two tones: `top` as it lies there, `side` for a wall cut into it. `by` is the
 * number of the piece it is made by. `y` is the height, if it is known already. Something soft has no edges, so looking
 * to one side is enough.
 */
export function look(x, z, order, o, y = height(x, z, order), soft = false) {
  let dx, dz;
  if (soft) {
    dx = (height(x + WIDE, z, order) - y) / WIDE;
    dz = (height(x, z + WIDE, order) - y) / WIDE;
  } else {
    dx = slope(y - height(x - EPS, z, order), height(x + EPS, z, order) - y);
    dz = slope(y - height(x, z - EPS, order), height(x, z + EPS, order) - y);
  }
  const l = 1 / Math.sqrt(1 + dx * dx + dz * dz);
  o.nx = -dx * l;
  o.ny = l;
  o.nz = -dz * l;
  const s = made(x, z, dx, dz, order);
  o.by = _by;
  o.top = s ? TOP[s.id] : bareTone(x, z, dx * dx + dz * dz, 0.5);
  o.side = s ? SIDE[s.id] : blend(o.top, SIDE[0], 0.8);
  return o;
}

/**
 * The tone of a corner, mixed from four places `wide` meters around it. Only what the same piece is made of counts, or a
 * lip would fade into the snow behind it. Something without an edge, like a dune, is mixed with whatever is there.
 */
export function soften(c, order, wide, soft) {
  const dx = -c.nx / (c.ny || 1);
  const dz = -c.nz / (c.ny || 1);
  const at = (x, z) => {
    const s = made(c.rx + x * wide, c.rz + z * wide, dx, dz, order);
    if (!soft && _by !== c.by) return c.top;
    return s ? TOP[s.id] : bareTone(c.rx + x * wide, c.rz + z * wide, dx * dx + dz * dz, 0.5);
  };
  return even(at(-0.7, -0.7), at(0.7, -0.7), at(-0.7, 0.7), at(0.7, 0.7));
}

const _out = { rise: 0 };

/** Height into `o.y`, and into `o.adds` whether this piece changes anything here, or is only what was there before. */
export function measure(x, z, order, o) {
  _out.rise = 0;
  o.y = height(x, z, order, _out);
  o.adds = _out.rise > MUCH || paints(x, z, order);
  return o;
}

/** A piece may also lie flat on the ground and only be made of something else. */
function paints(x, z, order) {
  const list = near(x, z);
  if (list) for (let i = 0; i < list.length; i++) if (list[i].order === order) return Boolean(list[i].made?.(x, z, 0, 0));
  return false;
}

