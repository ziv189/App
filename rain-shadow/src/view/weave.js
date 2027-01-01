// What people built, as triangles. Every piece with a `net` (sim/land/shapes.js) gets its rows and columns from lines.js
// and its heights from shape.js, which reads the same pieces the skis ride on.
//
// Squares between rows and columns are split until nothing is further off the real thing than a centimeter or two. Then
// stitch.js makes triangles out of them that fit together without a gap. Every piece is woven twice: once for when you
// are close to it, and once with few triangles, for far away.
//
// Two things make a shape look cut and not molten. At an edge there are two rows at the same place, one for each side of
// it, and each of them only knows its own side. And between them stands a wall that looks sideways (walls.js).

import { aside, drawLines } from './lines.js';
import { height, look, soften } from './shape.js';
import { stitch } from './stitch.js';
import { apart } from './tones.js';
import { leaning, makeWalls } from './walls.js';

const BESIDE = 0.045; // meters from an edge where its slope is read: that looks 3 cm to both sides
const DEEPEST = 9; // times that a square is split at most
const STAINED = 14; // how different two tones have to be for an edge between them

const last = (list) => list[list.length - 1];
const limit = (v, low, high) => Math.min(high, Math.max(low, v));
const far = (a, b) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
/** Where it is, how high, and what it looks like, as far as that is known. `to` and `k` are who numbered it last, and how. */
const newCorner = (s, v, rows, strip, lean) => ({
  x: 0, y: 0, z: 0, rx: 0, rz: 0, adds: false, s, v, rows, strip, lean,
  nx: 0, ny: 1, nz: 0, top: 0, side: 0, by: 0, dressed: false, blur: false, to: null, k: -1,
  toRight: null, right: false, toNext: null, next: false, across: 0, along: 0,
});
const flat = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 1e-4;

/**
 * How exact a net has to be. `most`: meters that a triangle may be off. `close`: sides shorter than this are never split.
 * `longest`: longer ones always are, or something small between two corners would be missed. `stain`: how finely an edge
 * between two colors is followed. `skirt`: how deep the outline goes into the ground.
 */
function wanted(size, soft) {
  // Near you the rings draw what is soft, so that is only ever seen from some way off (soft.js).
  if (soft) return { most: limit(size / 4000, 0.04, 0.08), close: 1.2, longest: 24, stain: 2.4, skirt: 1.2 };
  return { most: limit(0.008 + size / 6000, 0.008, 0.03), close: limit(size / 120, 0.25, 0.9), longest: 16, stain: 1.2, skirt: 1.2 };
}
const SIMPLE = { most: 0.3, close: 4, longest: 60, stain: 6, skirt: 3 };

/**
 * `add` takes what comes out: add.corner(x, y, z, nx, ny, nz, tone) returns the number of a corner, add.face(a, b, c)
 * takes three of them, counterclockwise, and add.covers(a, b, c) hears about everything that hides the ground below it.
 * Before a new section it hears add.section(x, z, size): where that one is and how large. `simple` takes the version for
 * far away in the same way. `hidden(a, b, c, d)` says whether something else lies on top of a whole square.
 */
export function weave(piece, order, add, simple = null, hidden = null) {
  const size = Math.max(piece.x1 - piece.x0, piece.z1 - piece.z0);
  const lines = drawLines(piece, order);
  const { place, spot, read } = lines;
  const { soft } = piece.net;
  const memory = lines.sections.map(() => lines.strips.map(() => new Map())); // corners by row and column, for both versions
  const o = { nx: 0, ny: 1, nz: 0, top: 0, side: 0, by: 0 };

  version(wanted(size, piece.net.soft), add);
  if (simple) version(SIMPLE, simple);

  /** Slope and tone of a corner. */
  function dress(c) {
    if (c.dressed) return c;
    c.dressed = true;
    const p = read(c.s, c.rows, c.strip, c.v, BESIDE);
    if (Math.abs(p.x - c.rx) + Math.abs(p.z - c.rz) < 0.002) look(c.rx, c.rz, order, o, c.y, soft);
    else look(p.x, p.z, order, o);
    c.nx = o.nx;
    c.ny = o.ny;
    c.nz = o.nz;
    c.top = o.top;
    c.side = o.side;
    c.by = o.by;
    if (c.strip.wall) c.lean(c);
    return c;
  }

  function version({ most, close, longest, stain, skirt }, to) {
    const { sections, strips } = lines.thin(most, longest);
    const walls = makeWalls(lines, order, dress, skirt);
    const sheets = sections.map((rows, b) => strips.map((strip, q) => sheet(rows, strip, memory[b][q])));

    /** The number of a corner. It gets one when the first triangle needs it. */
    function num(c) {
      if (c.to === to) return c.k;
      dress(c);
      c.to = to;
      c.k = to.corner(c.x, c.y, c.z, c.nx, c.ny, c.nz, c.top);
      return c.k;
    }
    function face(a, b, c) {
      if (flat(a, b) || flat(b, c) || flat(c, a)) return;
      to.face(num(a), num(b), num(c));
      to.covers?.(a, b, c);
    }

    /** Everything between one cut and the next, as rows s and columns v of one strip. First only its squares. */
    function sheet(rows, strip, known) {
      const leaves = [];
      const also = []; // corners that only a neighbor needs
      const edge = [rows[0], last(rows), strip.cols[0], last(strip.cols)];
      const lean = strip.wall ? leaning(lines, rows, strip, order, BESIDE) : null;
      // Nobody skis on the side of a kicker, so there one flat face from top to foot will do.
      const narrow = strip.wall && rows.every((s) => Math.abs(strip.at(strip.cols[0], s) - strip.at(last(strip.cols), s)) < 0.8);
      const off = narrow ? Math.max(0.05, most) : most;

      let lastS = NaN;
      let lastRow = null;
      function corner(s, v) {
        if (s !== lastS) {
          lastS = s;
          lastRow = known.get(s);
          if (!lastRow) known.set(s, (lastRow = new Map()));
        }
        let c = lastRow.get(v);
        if (!c) lastRow.set(v, (c = spot(s, rows, strip, v, newCorner(s, v, rows, strip, lean))));
        return c;
      }

      /** The height halfway along, exactly on the straight line, which is not where the corner there is if the piece bends. */
      function real(c, x, z) {
        return Math.abs(c.x - x) + Math.abs(c.z - z) < 0.03 ? c.y : height(x, z, order);
      }
      /** Is the straight line from a to b off here, `u` of the way along? */
      function bent(a, b, u, along) {
        const c = corner(a.s + (b.s - a.s) * u, a.v + (b.v - a.v) * u);
        if (!a.adds && !b.adds && !c.adds) return false; // that is the hill below, and the hill is there already
        if (along) return aside(a, c, b) > off * 1.5; // the outline may be round
        const level = Math.hypot(b.x - a.x, b.z - a.z) || 1e-3;
        const allowed = (off * Math.hypot(level, b.y - a.y)) / level; // on a steep side a lot of height is a small distance
        return Math.abs(real(c, a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u) - a.y - (b.y - a.y) * u) > allowed;
      }
      /** Does the side from a to b have to be split? Both squares beside it ask. */
      function needs(a, b) {
        const row = a.s === b.s;
        if (row ? a.toRight === b : a.toNext === b) return row ? a.right : a.next;
        const yes = ask(a, b);
        if (row) [a.toRight, a.right] = [b, yes];
        else [a.toNext, a.next] = [b, yes];
        return yes;
      }
      function ask(a, b) {
        const long = far(a, b);
        if (long < close || Math.hypot(b.x - a.x, b.z - a.z) < 0.05) return false;
        if (long > longest * 1.01) return true;
        const along = (a.s === b.s && (a.s === edge[0] || a.s === edge[1])) || (a.v === b.v && (a.v === edge[2] || a.v === edge[3]));
        if (bent(a, b, 0.5, along)) return true;
        if (long > close * 4 && (bent(a, b, 0.25, along) || bent(a, b, 0.75, along))) return true;
        return long > stain && !strip.wall && (a.adds || b.adds) && apart(dress(a).top, dress(b).top) > STAINED;
      }
      /** Is the middle of a square off, however it is cut in two? */
      function hollow(a, b, c, d) {
        const m = corner((a.s + c.s) / 2, (a.v + b.v) / 2);
        if (!m.adds) return false;
        const y = real(m, (a.x + b.x + c.x + d.x) / 4, (a.z + b.z + c.z + d.z) / 4);
        const tall = Math.max(a.y, b.y, c.y, d.y) - Math.min(a.y, b.y, c.y, d.y);
        const wide = Math.hypot(d.x - a.x, d.z - a.z) || 1;
        return Math.min(Math.abs((a.y + d.y) / 2 - y), Math.abs((b.y + c.y) / 2 - y)) > (off * Math.hypot(wide, tall)) / wide;
      }

      /** a and b are in one row, c and d in the next. */
      function split(a, b, c, d, deep) {
        const long = Math.max(far(a, c), far(b, d));
        const wide = Math.max(far(a, b), far(c, d));
        // What was built later may lie on all of it. Then nobody will ever see it.
        if (hidden !== null && long < 24 && wide < 24 && hidden(a, b, c, d)) return;
        if (deep < DEEPEST) {
          let rowwise = needs(a, c) || needs(b, d);
          const colwise = needs(a, b) || needs(c, d);
          if (!rowwise && !colwise && Math.max(long, wide) > close * 1.5) rowwise = hollow(a, b, c, d);
          if (rowwise || colwise) {
            if (rowwise && (!colwise || long >= wide)) {
              const s = (a.s + c.s) / 2;
              const [m, n] = [corner(s, a.v), corner(s, b.v)];
              split(a, b, m, n, deep + 1);
              split(m, n, c, d, deep + 1);
            } else {
              const v = (a.v + b.v) / 2;
              const [m, n] = [corner(a.s, v), corner(c.s, v)];
              split(a, m, c, n, deep + 1);
              split(m, b, n, d, deep + 1);
            }
            return;
          }
        }
        // Where a piece has run out into the hill, the hill is there already.
        if (!a.adds && !b.adds && !c.adds && !d.adds && !corner((a.s + c.s) / 2, (a.v + b.v) / 2).adds) return;
        leaves.push(a, b, c, d);
      }

      for (let i = 0; i < rows.length - 1; i++) {
        for (let j = 0; j < strip.cols.length - 1; j++) {
          split(corner(rows[i], strip.cols[j]), corner(rows[i], strip.cols[j + 1]), corner(rows[i + 1], strip.cols[j]), corner(rows[i + 1], strip.cols[j + 1]), 0);
        }
      }
      return { leaves, also, edge, rows, strip, corner };
    }

    // Two sheets that go over into each other without a cut need the same corners along the line where they meet.
    for (let b = 0; b < sheets.length; b++) {
      for (let q = 0; q < strips.length; q++) {
        if (q > 0 && (strips[q - 1].wall || strips[q].wall)) share(sheets[b][q - 1], 3, sheets[b][q], 2);
        if (b > 0 && piece.curve) share(sheets[b - 1][q], 1, sheets[b][q], 0);
      }
    }
    function share(one, i, two, k) {
      const places = new Set();
      const by = i < 2 ? 'v' : 's';
      for (const c of one.leaves) if (c[i < 2 ? 's' : 'v'] === one.edge[i]) places.add(c[by]);
      for (const c of two.leaves) if (c[k < 2 ? 's' : 'v'] === two.edge[k]) places.add(c[by]);
      for (const u of places) {
        one.also.push(i < 2 ? one.corner(one.edge[i], u) : one.corner(u, one.edge[i]));
        two.also.push(k < 2 ? two.corner(two.edge[k], u) : two.corner(u, two.edge[k]));
      }
    }

    const end = last(last(sections));
    const first = sections[0][0];
    const circle = piece.curve && Math.hypot(...['x', 'z'].map((k) => sheets[0][0].corner(first, 0)[k] - last(sheets)[0].corner(end, 0)[k])) < 0.05;
    const full = meets(sections[0], strips);
    sheets.forEach((row, b) => {
      let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const { leaves } of row) {
        for (const c of leaves) {
          x0 = Math.min(x0, c.x);
          x1 = Math.max(x1, c.x);
          z0 = Math.min(z0, c.z);
          z1 = Math.max(z1, c.z);
        }
      }
      if (x0 > x1) return;
      to.section?.((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0));
      row.forEach((one, q) => {
        const { leaves, edge, rows, strip } = one;
        if (!strip.wall) blurEdges(leaves);
        const { side } = stitch(leaves, one.also, (p, r, s) => one.corner((p.s + s.s) / 2, (p.v + r.v) / 2), face, otherWay);
        const rims = [[], [], [], []]; // what ended up along each of its four edges
        for (let i = 0; i < leaves.length; i += 4) {
          const [p, r, s, t] = [leaves[i], leaves[i + 1], leaves[i + 2], leaves[i + 3]];
          if (p.s === edge[0]) side(p, r, rims[0]), rims[0].push(r, null);
          if (s.s === edge[1]) side(s, t, rims[1]), rims[1].push(t, null);
          if (p.v === edge[2]) side(p, s, rims[2]), rims[2].push(s, null);
          if (r.v === edge[3]) side(r, t, rims[3]), rims[3].push(t, null);
        }
        if (b > 0) piece.curve || walls.across(to, rims[0], rows, strip, rows[0], -1, false);
        else if (!circle) walls.across(to, rims[0], rows, strip, first, -1, true);
        if (b < sheets.length - 1) piece.curve || walls.across(to, rims[1], rows, strip, last(rows), 1, false);
        else if (!circle) walls.across(to, rims[1], rows, strip, end, 1, true);
        // Where the top of a ramp runs over into its steep side there is no gap to close.
        if (q > 0) strips[q - 1].wall || strip.wall || walls.beside(to, rims[2], strip, -1, false);
        else if (!full) walls.beside(to, rims[2], strip, -1, true);
        if (q < strips.length - 1) strips[q + 1].wall || strip.wall || walls.beside(to, rims[3], strip, 1, false);
        else if (!full) walls.beside(to, rims[3], strip, 1, true);
      });
    });

    /** Where a color ends inside of a piece, its edge becomes a soft line. Corner by corner it would be a saw. */
    function blurEdges(leaves) {
      for (let i = 0; i < leaves.length; i += 4) {
        const tones = [0, 1, 2, 3].map((k) => dress(leaves[i + k]).top);
        if (Math.max(apart(tones[0], tones[3]), apart(tones[1], tones[2]), apart(tones[0], tones[1])) <= STAINED) continue;
        for (let k = 0; k < 4; k++) leaves[i + k].blur = true;
      }
      for (const c of leaves) if (c.blur && c.to !== to) c.top = soften(c, order, stain * 0.5, piece.net.soft), c.blur = false;
    }
  }

  /** A twisted square can be cut in two ways. Is the one from a to d closer to the real thing? */
  function otherWay(a, b, c, d) {
    if (Math.abs(a.y + d.y - b.y - c.y) < 0.006) return false;
    const y = height((a.x + b.x + c.x + d.x) / 4, (a.z + b.z + c.z + d.z) / 4, order);
    return Math.abs((a.y + d.y) / 2 - y) < Math.abs((b.y + c.y) / 2 - y);
  }

  /** Do the first and the last column lie on top of each other, like all the way around something round? */
  function meets(rows, all) {
    return rows.every((s) => {
      const { x, z } = place(s, all[0].at(all[0].cols[0], s));
      const p = place(s, last(all).at(last(last(all).cols), s));
      return Math.hypot(p.x - x, p.z - z) < 0.02;
    });
  }
}
