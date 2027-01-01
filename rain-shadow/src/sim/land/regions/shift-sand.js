// Three things the dune field needs that no other region does: crests you can ride along, level spots on a face, and
// slabs drawn from the side that stand on a dune instead of on the lake bed.
//
// Dry sand stops you on anything flatter than 21 degrees (p.49), so a crest of plain sand is a wall to look at. The
// wind keeps these packed hard and the salt belt has been spilling on them for seventy years. That is the crust.

import { SURFACES } from '../../numbers.js';
import { beside, curve, stretch } from '../frames.js';
import { add } from '../pieces.js';
import { gx, gz } from '../map.js';
import { ground } from '../mountain.js';
import { ease } from '../shapes.js';

export const BED = 2060; // meters over the sea, the floor of the old lake

/**
 * A level way `half` meters to each side of map points [x, z, meters over the lake bed], with sides that fall `fall`
 * meters for every meter. It only fills: where the ground is higher already it stays as it is. Leave the heights out
 * and nothing is raised, the ground is only made of something else. `rolls(s)` adds meters along the way, `dish` is how much higher
 * both edges are than the middle, so that it keeps you. `round` is how many meters its edges take to bend over into the
 * sides: along a sharp edge the skis come down on something else than the body does, and that tips you over.
 */
export function trail({ name, path, half, made = null, fall = 0.78, toe = 1.5, step = 4, rolls = null, dish = 0, round = 3.5 }) {
  const c = curve(path, step);
  const fills = path[0].length > 2;
  const most = fills ? Math.max(...path.map((p) => p[2])) : 0;
  const reach = half + (fills ? most / fall + round : 0);
  const surface = typeof made === 'string' ? () => SURFACES[made] : made && ((s, t) => SURFACES[made(s, t)] || null);
  const climbs = (2 * dish) / half; // how steep the dish is at its edge
  /** How much lower it is `off` meters past its edge. */
  const over = (off) => (off < round ? off * off * (climbs + fall) / (2 * round) - climbs * off : fall * off - (round * (climbs + fall)) / 2);
  const o = {};
  const version = (a, b) => ({
    name,
    at(x, z, y) {
      if (!fills) return y;
      beside(c, x, z, a, b, o);
      const past = Math.max(0, -o.s, o.s - c.length);
      const t = Math.abs(o.t);
      const off = Math.hypot(Math.max(0, t - half), past);
      if (off > reach - half) return y;
      const j = Math.min(c.count - 1, o.i + 1);
      const u = Math.min(1, Math.max(0, o.u));
      const h = BED - 2260 + c.rest[o.i][0] + (c.rest[j][0] - c.rest[o.i][0]) * u + (rolls ? rolls(o.s, c.length) : 0) + dish * Math.min(1, t / half) ** 2;
      return y + ease(h - over(off) - y, toe);
    },
    made(x, z) {
      if (!surface) return null;
      beside(c, x, z, a, b, o);
      return Math.abs(o.t) > half || o.s < 0 || o.s > c.length ? null : surface(o.s, o.t);
    },
  });
  return add({
    kind: 'trail', curve: c,
    x0: Math.min(...c.x) - reach, z0: Math.min(...c.z) - reach, x1: Math.max(...c.x) + reach, z1: Math.max(...c.z) + reach,
    ...version(0, c.count - 1),
    part(box) {
      const range = stretch(c, box, reach);
      return range && version(range[0], range[1]);
    },
  });
}

/** A lamp on a pole, for everybody on the night shift. */
export function lamp(k, x, z) {
  k.post({ name: 'a lamp', x, z, high: 8, trunk: 0.1 });
  k.box({ x, z, long: 0.9, wide: 0.5, high: 0.3, on: 8, tone: 'snow' });
}

/** A level spot with a round edge, `r` meters across to each side: room to stand on a crest or halfway down a face. */
export const ledge = (k, { name, x, z, r, top, fall = 0.78, round = 4, made = null }) =>
  k.field({
    name, x, z, faces: 0, long: 2 * r + 80, wide: 2 * r + 80,
    made: made && ((s, t) => (Math.hypot(s, t) < r ? made : null)),
    raise(s, t, y) {
      const off = Math.max(0, Math.hypot(s, t) - r);
      return y + ease(BED - 2260 + top - (off < round ? (off * off * fall) / (2 * round) : fall * (off - round / 2)) - y, 1.5);
    },
  });

/**
 * How wide the sides of a kicker are, for `wall` of a ramp that bends up with radius `r`: the higher it is, the wider.
 * Half a meter beside its middle you still ride up, and off its side you roll instead of falling.
 */
export const shoulder = (r, more = 1.5) => (s) => 0.35 + more * (r - Math.sqrt(Math.max(0, r * r - Math.min(s, r) ** 2)));

/** A ramp (shapes.js) whose pen starts `on` meters over whatever stands at (x, z) already, and level. */
export const slab = (k, { x, z, on = 0, ...rest }) => k.ramp({ x, z, level: true, lift: k.sea(x, z) - 2260 - ground(gx(x), gz(z)) + on, ...rest });
