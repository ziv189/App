// What people built, as triangles. Every piece with a `net` (sim/land/shapes.js) gets its rows and columns from lines.js
// and its heights from shape.js, which reads the same pieces the skis ride on.
//
// Squares between rows and columns are split until nothing is further off the real thing than a few millimeters. Every
// side of a square decides for itself whether it needs a point in its middle, so two neighbors always agree and there is
// never a crack between them.
//
// Two things make a shape look cut and not molten. At an edge there are two rows at the same place, one for each side of
// it, and each of them only knows its own side. And between them stands a wall that looks sideways.

import { aside, drawLines, HAIR, LONGEST } from './lines.js';
import { adds, buried, height, look } from './shape.js';
import { apart, blend } from './tones.js';

const BESIDE = 0.045; // meters from an edge where its slope is read: that looks 3 cm to both sides
const SKIRT = 1.2; // the outline goes this far into the ground, so that no gap shows where the rings are coarse
const DEEPEST = 9; // times that a square is split at most
const TESTS = [0.5, 0.23, 0.77];

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const last = (list) => list[list.length - 1];

/**
 * `add` takes what comes out: add.corner(x, y, z, nx, ny, nz, tone) returns the number of a corner, add.face(a, b, c)
 * takes three of them, counterclockwise, and add.covers(a, b, c) hears about everything that hides the ground below it.
 */
export function weave(piece, order, add) {
  const size = Math.max(piece.x1 - piece.x0, piece.z1 - piece.z0);
  // How far off a triangle may be, in meters, and how short its sides may get. Near you the rings draw what is soft, so
  // that is only ever seen from some way off (soft.js).
  const { soft } = piece.net;
  const most = soft ? Math.min(0.1, Math.max(0.03, size / 3000)) : Math.min(0.02, Math.max(0.008, size / 10000));
  const close = soft ? 1 : Math.min(0.8, Math.max(0.2, size / 400));
  const { groups, strips, place, inside, read, spot } = drawLines(piece, order, most);
  const o = { nx: 0, ny: 1, nz: 0, top: 0, side: 0 };

  /** The number of a corner. It gets one when the first triangle needs it. */
  const num = (c) => (c.k < 0 ? (dress(c), (c.k = add.corner(c.x, c.y, c.z, c.nx, c.ny, c.nz, c.top))) : c.k);
  function face(a, b, c) {
    if (flat(a, b) || flat(b, c) || flat(c, a)) return;
    add.face(num(a), num(b), num(c));
    add.covers(a, b, c);
  }
  const flat = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 1e-4;

  /** Everything between one cut and the next, as rows s and columns v of one strip. */
  function sheet(rows, strip) {
    const known = new Map(); // corners by row and column
    const edge = [rows[0], last(rows), strip.cols[0], last(strip.cols)];
    const rims = [[], [], [], []]; // what ended up along each of these four, in pairs of corners
    const lean = strip.wall ? sideOf(rows, strip) : null;
    // Nobody skis on the side of a kicker, so there one flat face from top to foot will do.
    const narrow = strip.wall && rows.every((s) => Math.abs(strip.at(strip.cols[0], s) - strip.at(last(strip.cols), s)) < 0.8);
    const off = narrow ? 0.05 : most;

    function corner(s, v) {
      let row = known.get(s);
      if (!row) known.set(s, (row = new Map()));
      let c = row.get(v);
      if (!c) {
        c = Object.assign(spot(s, rows, strip, v), { s, v, rows, strip, lean, k: -1, nx: 0, ny: 1, nz: 0, top: 0, side: 0, dressed: false, sides: null, under: null });
        row.set(v, c);
      }
      return c;
    }
    /** The middle of a side: a point of its own, or only one on the straight line, which its neighbor doesn't see. */
    function middle(a, b, own) {
      const s = (a.s + b.s) / 2;
      const v = (a.v + b.v) / 2;
      if (own) return corner(s, v);
      const c = { ...corner(s, v), k: -1, dressed: false, sides: null };
      for (const k of ['x', 'y', 'z', 'rx', 'rz']) c[k] = (a[k] + b[k]) / 2;
      return c;
    }

    /** Does the side from a to b need a point in the middle? Both squares beside it ask, and get the same answer. */
    function needs(a, b) {
      let yes = a.sides?.get(b);
      if (yes === undefined) (a.sides ||= new Map()).set(b, (yes = bends(a, b)));
      return yes;
    }
    function bends(a, b) {
      const long = far(a, b);
      if (long < close || Math.hypot(b.x - a.x, b.z - a.z) < 0.05) return false;
      if (long > LONGEST * 1.01) return true;
      const along = (a.s === b.s && (a.s === edge[0] || a.s === edge[1])) || (a.v === b.v && (a.v === edge[2] || a.v === edge[3]));
      if (along && aside(a, corner((a.s + b.s) / 2, (a.v + b.v) / 2), b) > off * 1.5) return true; // the outline is round here
      const level = Math.hypot(b.rx - a.rx, b.rz - a.rz) || 1e-3;
      const most_ = (off * Math.hypot(level, b.y - a.y)) / level; // on a steep side a lot of height is a small distance
      let ours = a.adds || b.adds;
      if (!along) {
        for (const u of TESTS) {
          const x = a.rx + (b.rx - a.rx) * u;
          const z = a.rz + (b.rz - a.rz) * u;
          if (Math.abs(height(x, z, order) - a.y - (b.y - a.y) * u) <= most_) continue;
          if (ours || (ours = adds(x, z, order))) return true;
        }
      }
      return ours && long > 1.2 && apart(dress(a).top, dress(b).top) > 14; // where its color changes
    }

    /** a and b are in one row, c and d in the next. The flags say which sides may still be split: ab, cd, ac, bd. */
    function cell(a, b, c, d, ab, cd, ac, bd, deep) {
      const long = Math.max(far(a, c), far(b, d));
      const wide = Math.max(far(a, b), far(c, d));
      // What was built later may have swallowed it whole. Then nobody will ever see it.
      if (long < LONGEST * 1.5 && wide < LONGEST * 1.5) {
        const deep_ = 0.25 + Math.max(long, wide) * 0.08;
        if (under(a) > deep_ && under(b) > deep_ && under(c) > deep_ && under(d) > deep_ && middleUnder(a, b, c, d) > deep_) return;
      }
      const [nab, ncd, nac, nbd] = [ab && needs(a, b), cd && needs(c, d), ac && needs(a, c), bd && needs(b, d)];
      let rowwise = nac || nbd;
      let colwise = nab || ncd;
      const other = otherWay(a, b, c, d);
      if (!rowwise && !colwise && Math.max(long, wide) > close * 1.5 && hollow(a, b, c, d, other, off)) {
        // Only the middle is off. Is it bent along the rows or across them?
        const real = center(a, b, c, d);
        const mid = (p, q) => height((p.x + q.x) / 2, (p.z + q.z) / 2, order);
        rowwise = Math.abs((mid(a, b) + mid(c, d)) / 2 - real) >= Math.abs((mid(a, c) + mid(b, d)) / 2 - real);
        colwise = !rowwise;
      }
      if (deep < DEEPEST && (rowwise || colwise)) {
        if (rowwise && (!colwise || long >= wide)) {
          const m = middle(a, c, nac);
          const n = middle(b, d, nbd);
          cell(a, b, m, n, ab, true, nac, nbd, deep + 1);
          cell(m, n, c, d, true, cd, nac, nbd, deep + 1);
        } else {
          const m = middle(a, b, nab);
          const n = middle(c, d, ncd);
          cell(a, m, c, n, nab, ncd, ac, true, deep + 1);
          cell(m, b, n, d, nab, ncd, true, bd, deep + 1);
        }
        return;
      }
      // Where a piece has run out into the hill, the hill is there already.
      if (!a.adds && !b.adds && !c.adds && !d.adds && !adds((a.x + d.x) / 2, (a.z + d.z) / 2, order)) return;
      if (other) {
        face(a, b, d);
        face(a, d, c);
      } else {
        face(a, b, c);
        face(b, d, c);
      }
      if (a.s === edge[0]) rims[0].push([a, b]);
      if (c.s === edge[1]) rims[1].push([c, d]);
      if (a.v === edge[2]) rims[2].push([a, c]);
      if (b.v === edge[3]) rims[3].push([b, d]);
    }

    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < strip.cols.length - 1; j++) {
        const [s0, s1, v0, v1] = [rows[i], rows[i + 1], strip.cols[j], strip.cols[j + 1]];
        cell(corner(s0, v0), corner(s0, v1), corner(s1, v0), corner(s1, v1), true, true, true, true, 0);
      }
    }
    return { rows, strip, rims, corner };
  }

  /** How many meters later pieces lie above this corner. */
  const under = (c) => (c.under ??= buried(c.rx, c.rz, order));
  const middleUnder = (a, b, c, d) => buried((a.x + b.x + c.x + d.x) / 4, (a.z + b.z + c.z + d.z) / 4, order);
  const far = (a, b) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const center = (a, b, c, d) => height((a.x + b.x + c.x + d.x) / 4, (a.z + b.z + c.z + d.z) / 4, order);
  /** A twisted square can be split in two ways. Is the one from a to d closer to the real thing? */
  function otherWay(a, b, c, d) {
    if (Math.abs(a.y + d.y - b.y - c.y) < 0.006) return false;
    const real = center(a, b, c, d);
    return Math.abs((a.y + d.y) / 2 - real) < Math.abs((b.y + c.y) / 2 - real);
  }
  /** Is its middle still off? */
  function hollow(a, b, c, d, other, off) {
    const y = other ? (a.y + d.y) / 2 : (b.y + c.y) / 2;
    const tall = Math.max(a.y, b.y, c.y, d.y) - Math.min(a.y, b.y, c.y, d.y);
    const wide = Math.hypot(d.x - a.x, d.z - a.z) || 1;
    if (Math.abs(center(a, b, c, d) - y) <= (off * Math.hypot(wide, tall)) / wide) return false;
    return a.adds || b.adds || c.adds || d.adds || adds((a.x + b.x + c.x + d.x) / 4, (a.z + b.z + c.z + d.z) / 4, order);
  }

  // ------------------------------------------------------------------------------------- how it looks

  /** Slope and tone of a corner. */
  function dress(c) {
    if (c.dressed) return c;
    c.dressed = true;
    const p = read(c.s, c.rows, c.strip, c.v, BESIDE);
    Object.assign(c, look(p.x, p.z, order, o));
    if (c.lean) c.lean(c);
    return c;
  }

  /** The steep side of something cut square. From top to foot it looks the same way, or its edge would look melted. */
  function sideOf(rows, strip) {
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
      // What it is made of is read at its upper edge, a little inside. A bank that is as wide as it is tall is no wall.
      const t = strip.at(down ? from : to, s);
      const r = place(s, t - Math.sign(strip.at(down ? to : from, s) - t) * BESIDE);
      const steep = -dy / (Math.hypot(dx, dz) || 1);
      return { n: n.map((v) => v / l), tone: look(r.x, r.z, order, o).side, much: smooth((-dy - 0.04) / 0.3) * smooth((steep - 0.9) / 0.9) };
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

  // -------------------------------------------------------------------------------------- the walls

  /**
   * An upright wall under one side of a triangle, from a to b, down to these two heights and `more` meters further. It
   * looks the way `out` says at both ends. Where nothing of it shows, it only closes the gap and looks like the ground.
   */
  function wall(a, b, la, lb, outA, outB, more) {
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

  /** The level way from one place to the next, a meter long. */
  function way(s0, t0, s1, t1) {
    const { x, z } = place(s0, t0);
    const p = place(s1, t1);
    const l = Math.hypot(p.x - x, p.z - z) || 1;
    return [(p.x - x) / l, (p.z - z) / l];
  }

  const sheets = groups.map((rows) => strips.map((strip) => sheet(rows, strip)));
  const circle = piece.curve ? sheets[0][0].corner(groups[0][0], 0) : null;

  /** Walls along row s, at the end of a sheet. `on` is 1 if it goes on beyond, -1 if it comes before. */
  function across({ rims, rows, strip }, s, on, rim) {
    const r = inside(s, rows, HAIR);
    for (const [a, b] of rims[on > 0 ? 1 : 0]) {
      const beyond = (c) => {
        const p = place(s + on * HAIR, strip.at(c.v, r));
        return height(p.x, p.z, order);
      };
      const out = (c) => way(s - on * 0.05, strip.at(c.v, r), s, strip.at(c.v, r));
      const [la, lb] = [beyond(a), beyond(b)];
      if (rim || a.y - la > 0.004 || b.y - lb > 0.004) wall(a, b, la, lb, out(a), out(b), rim ? SKIRT : 0.02);
    }
  }
  /** The same along the first or the last column of a strip. */
  function beside({ rims, strip }, on, rim) {
    const v = on > 0 ? last(strip.cols) : strip.cols[0];
    for (const [a, b] of rims[on > 0 ? 3 : 2]) {
      const beyond = (c) => {
        const p = place(c.s, strip.at(v, c.s) + on * HAIR);
        return height(p.x, p.z, order);
      };
      const out = (c) => way(c.s, strip.at(v, c.s) - on * 0.05, c.s, strip.at(v, c.s));
      const [la, lb] = [beyond(a), beyond(b)];
      if (rim || a.y - la > 0.004 || b.y - lb > 0.004) wall(a, b, la, lb, out(a), out(b), rim ? SKIRT : 0.02);
    }
  }

  const end = last(last(groups));
  const round = circle && Math.hypot(...['x', 'z'].map((k) => place(end, strips[0].at(0, end))[k] - circle[k])) < 0.05;
  const full = meets(groups[0], strips);
  sheets.forEach((row, b) => {
    row.forEach((one, q) => {
      if (b > 0) across(one, groups[b][0], -1, false);
      else if (!round) across(one, groups[0][0], -1, true);
      if (b < sheets.length - 1) across(one, last(groups[b]), 1, false);
      else if (!round) across(one, end, 1, true);
      // Where the top of a ramp runs over into its steep side there is no gap to close.
      if (q > 0) strips[q - 1].wall || strips[q].wall || beside(one, -1, false);
      else if (!full) beside(one, -1, true);
      if (q < strips.length - 1) strips[q + 1].wall || strips[q].wall || beside(one, 1, false);
      else if (!full) beside(one, 1, true);
    });
  });

  /** Do the first and the last column lie on top of each other, like all the way around something round? */
  function meets(rows, all) {
    return rows.every((s) => {
      const { x, z } = place(s, all[0].at(all[0].cols[0], s));
      const p = place(s, last(all).at(last(last(all).cols), s));
      return Math.hypot(p.x - x, p.z - z) < 0.02;
    });
  }
}
