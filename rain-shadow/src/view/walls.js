// The upright parts of what people built: the steep sides of something cut square, and the walls that stand wherever a
// piece ends and the ground beyond it is lower.

import { HAIR } from './lines.js';
import { height, look } from './shape.js';
import { blend } from './tones.js';

const last = (list) => list[list.length - 1];
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const o = { nx: 0, ny: 1, nz: 0, top: 0, side: 0 };

/**
 * For the steep side of a ramp, one strip wide: what turns its corners the way the whole side looks. From top to foot it
 * is one flat face, or its edge would look melted.
 */
export function leaning({ spot, place }, rows, strip, order, beside) {
  const known = new Map();
  const [from, to] = [strip.cols[0], last(strip.cols)];
  function at(s) {
    const before = Math.max(rows[0], s - 0.1);
    const after = Math.min(last(rows), s + 0.1);
    const [p, q] = [spot(s, rows, strip, from), spot(s, rows, strip, to)];
    const down = p.y > q.y;
    const [top, foot] = down ? [p, q] : [q, p];
    const [a, b] = [spot(before, rows, strip, down ? from : to), spot(after, rows, strip, down ? from : to)];
    const [ax, ay, az] = [b.x - a.x, b.y - a.y, b.z - a.z]; // the way it runs
    const [dx, dy, dz] = [foot.x - top.x, foot.y - top.y, foot.z - top.z]; // and down it
    const n = [ay * dz - az * dy, az * dx - ax * dz, ax * dy - ay * dx];
    const l = (Math.hypot(...n) || 1) * (n[0] * dx + n[2] * dz < 0 ? -1 : 1);
    // What it is made of is read at its upper edge, a little inside. A bank that is as wide as it is tall is no wall, and
    // where it has nearly run out it looks like the ground.
    const t = strip.at(down ? from : to, s);
    const r = place(s, t - Math.sign(strip.at(down ? to : from, s) - t) * beside);
    const steep = -dy / (Math.hypot(dx, dz) || 1);
    return { n: n.map((v) => v / l), tone: look(r.x, r.z, order, o).side, much: smooth((-dy - 0.05) / 0.3) * smooth((steep - 0.9) / 0.9) };
  }
  return (c) => {
    let side = known.get(c.s);
    if (!side) known.set(c.s, (side = at(c.s)));
    c.nx += (side.n[0] - c.nx) * side.much;
    c.ny += (side.n[1] - c.ny) * side.much;
    c.nz += (side.n[2] - c.nz) * side.much;
    c.top = c.side = blend(c.top, side.tone, side.much);
  };
}

/** Puts up walls for one piece. `skirt` is how far its outline goes into the ground, so that no gap shows there. */
export function makeWalls({ place, inside }, order, dress, skirt) {
  /** The level way from one place to the next, a meter long. */
  function way(s0, t0, s1, t1) {
    const { x, z } = place(s0, t0);
    const p = place(s1, t1);
    const l = Math.hypot(p.x - x, p.z - z) || 1;
    return [(p.x - x) / l, (p.z - z) / l];
  }

  /**
   * An upright wall under one side of a triangle, from a to b, down to these two heights and `more` meters further. It
   * looks the way `out` says at both ends. Where nothing of it shows, it only closes the gap and looks like the ground.
   */
  function wall(add, a, b, la, lb, outA, outB, more) {
    const tall = Math.max(a.y - la, b.y - lb);
    if ((tall < 0.004 && !more) || Math.hypot(b.x - a.x, b.z - a.z) < 0.002) return;
    const much = smooth((tall - 0.04) / 0.2);
    const corner = (c, y, [x, z]) => (dress(c), add.corner(c.x, y, c.z, c.nx + (x - c.nx) * much, c.ny * (1 - much), c.nz + (z - c.nz) * much, blend(c.top, c.side, much)));
    const k = [corner(a, a.y, outA), corner(b, b.y, outB), corner(a, Math.min(la, a.y) - more, outA), corner(b, Math.min(lb, b.y) - more, outB)];
    // Which of the two is on the left when you stand in front of it?
    const [p, q, r, s] = (b.x - a.x) * outA[1] - (b.z - a.z) * outA[0] > 0 ? k : [k[1], k[0], k[3], k[2]];
    add.face(p, r, q);
    add.face(r, s, q);
  }

  /** Along a line of corners. `beyond` tells the height on the other side of it, `out` the way out, `rim` if it is the outline. */
  function put(add, line, beyond, out, rim) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      if (!a || !b) continue; // nothing was drawn in between
      const [la, lb] = [beyond(a), beyond(b)];
      if (rim || a.y - la > 0.004 || b.y - lb > 0.004) wall(add, a, b, la, lb, out(a), out(b), rim ? skirt : 0.02);
    }
  }

  return {
    /** Walls along row s, at the end of a sheet. `on` is 1 if it goes on beyond, -1 if it comes before. */
    across(add, line, rows, strip, s, on, rim) {
      const r = inside(s, rows, HAIR);
      const beyond = (c) => {
        const p = place(s + on * HAIR, strip.at(c.v, r));
        return height(p.x, p.z, order);
      };
      put(add, line, beyond, (c) => way(s - on * 0.05, strip.at(c.v, r), s, strip.at(c.v, r)), rim);
    },
    /** The same along the first or the last column of a strip. */
    beside(add, line, strip, on, rim) {
      const v = on > 0 ? last(strip.cols) : strip.cols[0];
      const beyond = (c) => {
        const p = place(c.s, strip.at(v, c.s) + on * HAIR);
        return height(p.x, p.z, order);
      };
      put(add, line, beyond, (c) => way(c.s, strip.at(v, c.s) - on * 0.05, c.s, strip.at(v, c.s)), rim);
    },
  };
}
