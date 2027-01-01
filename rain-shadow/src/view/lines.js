// The rows and columns of something built. A piece says where it bends and where it was cut (`net` in sim/land/shapes.js).
// Here they are put in order: rows in groups that end at a cut, columns in strips, and every one left out that lies on a
// straight line between its neighbors anyway. Where more of them are needed is up to weave.js.
//
// Something very long, like a dune or a cliff, comes in sections, so that what is far away of it can be drawn simpler.

import { nearest } from '../sim/land/frames.js';
import { measure } from './shape.js';

export const HAIR = 0.001; // meters from an edge where its height is read: a hair to the right side of it
const SECTION = 200; // meters along something long
const LOOKS = 7; // places along a row or a column where it is compared with its neighbors

const give = (v) => (typeof v === 'function' ? v : () => v);
const same = (a, b) => Math.abs(a - b) < 1e-4;
/** Numbers in order, each of them once. */
const inOrder = (list) => [...list].sort((a, b) => a - b).filter((v, i, all) => i === 0 || !same(v, all[i - 1]));

/** Cut a list in two at each of these places. Both halves keep the number itself. */
function split(list, cuts) {
  const parts = [[]];
  list.forEach((v, i) => {
    parts.at(-1).push(v);
    if (i > 0 && i < list.length - 1 && cuts.some((c) => same(c, v))) parts.push([v]);
  });
  return parts;
}

/** A few of a list, both ends included. */
const some = (list, most) => {
  const n = Math.min(list.length, most);
  return Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / Math.max(1, n - 1))]);
};

/**
 * Columns side by side. `given` are functions of s. A column is a number: 2.5 runs halfway between the third and the
 * fourth of them. `wall` marks the steep side of something cut square.
 */
function makeStrip(given, wall) {
  const at = (v, s) => {
    const i = Math.min(given.length - 2, Math.floor(v));
    const a = given[i](s);
    return v === i ? a : a + (given[i + 1](s) - a) * (v - i);
  };
  return { cols: given.map((_, i) => i), wall, at };
}

/**
 * Answers { sections, strips, place, inside, spot, read, thin }. A section is a group of rows. `thin(most, longest)` gives
 * the same with fewer rows and columns: nothing is further off than `most` meters, and no two are further apart than
 * `longest`.
 */
export function drawLines(piece, order) {
  const { net } = piece;
  const out = { x: 0, z: 0 };
  const put = piece.curve ? placeBeside(piece.curve) : net.place;
  const place = (s, t) => (put(s, t, out), out);

  const cuts = net.cuts ?? [];
  const sideCuts = net.sideCuts ?? [];
  const isCut = (s) => cuts.some((c) => same(c, s));
  const sections = split(inOrder([...net.rows, ...cuts]), cuts).flatMap((rows) => (piece.curve ? inSections(rows) : [rows]));
  const first = sections[0][0];
  const room = piece.curve ? roomBeside(piece.curve) : (s, t) => t;
  const straight = net.cols.every((c) => typeof c === 'number');
  const tops = straight ? split(inOrder([...net.cols, ...sideCuts]), sideCuts) : [net.cols];
  const strips = tops.map((list) => makeStrip(list.map((c) => (s) => room(s, give(c)(s))), false));
  const left = strips[0].at(0, first);
  for (const pair of net.walls ?? []) {
    const wall = makeStrip(pair.map(give), true);
    if (wall.at(0, first) < left) strips.unshift(wall);
    else strips.push(wall);
  }
  const edged = Boolean(net.walls?.length || sideCuts.length); // or its sides just run out

  /** Row s, but this far inside of a cut. */
  function inside(s, rows, by) {
    const end = rows[rows.length - 1];
    const way = Math.min(by, (end - rows[0]) * 0.25);
    return s === rows[0] && isCut(s) ? s + way : s === end && isCut(s) ? s - way : s;
  }
  /** Where to read what belongs to row s and column v: this far inside, if that is right on an edge. */
  function read(s, rows, strip, v, by) {
    const r = inside(s, rows, by);
    const t = strip.at(v, r);
    const from = strip.cols[0];
    const to = strip.cols[strip.cols.length - 1];
    if (strip.wall || !edged || (v !== from && v !== to)) return place(r, t);
    const across = strip.at(v === from ? to : from, r) - t;
    return place(r, t + Math.sign(across) * Math.min(by, Math.abs(across) * 0.25));
  }
  /** A corner: where it is, how high, whether the piece changes anything there, and the place next to it where that was read. */
  function spot(s, rows, strip, v, c = { x: 0, y: 0, z: 0, rx: 0, rz: 0, adds: false }) {
    const p = read(s, rows, strip, v, HAIR);
    c.rx = p.x;
    c.rz = p.z;
    measure(c.rx, c.rz, order, c);
    // A deck can begin wider than the lip before it, right at the cut. So its width is read inside as well.
    place(s, strip.at(v, inside(s, rows, HAIR)));
    c.x = out.x;
    c.z = out.z;
    return c;
  }

  /** What some corners of each row or column look like, worked out once for both versions of the net. */
  const across = strips.flatMap((strip) => some(strip.cols, LOOKS).map((v) => [strip, v]));
  const along = sections.flatMap((rows) => some(rows, LOOKS).map((s) => [s, rows]));
  const ofRows = sections.map((rows) => rows.map((s) => across.map(([strip, v]) => spot(s, rows, strip, v))));
  const ofCols = strips.map((strip) => strip.cols.map((v) => along.map(([s, rows]) => spot(s, rows, strip, v))));

  /** Leave out every one that lies on the line between two others. */
  function fewer(list, seen, most, longest) {
    const kept = [list[0]];
    for (let i = 0; i < list.length - 1; ) {
      const fits = (k) => seen[i].every((a, n) => {
        const c = seen[k][n];
        if (Math.hypot(c.x - a.x, c.z - a.z) > longest) return false;
        for (let m = i + 1; m < k; m++) if (aside(a, seen[m][n], c) > most * 0.9) return false;
        return true;
      });
      let to = i + 1;
      while (to + 1 < list.length && fits(to + 1)) to++;
      kept.push(list[to]);
      i = to;
    }
    return kept;
  }
  const thin = (most, longest) => ({
    sections: sections.map((rows, i) => fewer(rows, ofRows[i], most, longest)),
    strips: strips.map((strip, i) => ({ ...strip, cols: fewer(strip.cols, ofCols[i], most, longest) })),
  });
  return { sections, strips, place, inside, spot, read, thin };
}

/** Rows of something long in pieces that share their first and last row with their neighbors. */
function inSections(rows) {
  const long = rows[rows.length - 1] - rows[0];
  const n = Math.round(long / SECTION);
  if (n < 2) return [rows];
  const parts = [[]];
  rows.forEach((s, i) => {
    parts.at(-1).push(s);
    if (i < rows.length - 1 && parts.length < n && s >= rows[0] + (long * parts.length) / n) parts.push([s]);
  });
  return parts;
}

/** How far b lies off the line from a to c. */
export function aside(a, b, c) {
  const dx = c.x - a.x;
  const dy = c.y - a.y;
  const dz = c.z - a.z;
  const u = ((b.x - a.x) * dx + (b.y - a.y) * dy + (b.z - a.z) * dz) / (dx * dx + dy * dy + dz * dz || 1);
  return Math.hypot(b.x - a.x - dx * u, b.y - a.y - dy * u, b.z - a.z - dz * u);
}

/** A place beside a curve, `s` along it and `t` to its right. It turns evenly from one point of the curve to the next. */
function placeBeside(c) {
  return (s, t, out) => {
    const at = Math.min(c.length, Math.max(0, s));
    const u = Math.min(c.count - 1.0001, at / c.step);
    const i = Math.floor(u);
    const k = u - i;
    const fx = c.fx[i] + (c.fx[i + 1] - c.fx[i]) * k;
    const fz = c.fz[i] + (c.fz[i + 1] - c.fz[i]) * k;
    const l = Math.hypot(fx, fz) || 1;
    out.x = c.x[i] + (c.x[i + 1] - c.x[i]) * k + (fx * (s - at) - fz * t) / l;
    out.z = c.z[i] + (c.z[i + 1] - c.z[i]) * k + (fz * (s - at) + fx * t) / l;
  };
}

/**
 * On the inside of a bend the rows of something long run into each other. They end where they meet: past that line the
 * ground belongs to another part of the curve. Answers a function that keeps a column on its own side.
 */
function roomBeside(curve) {
  const o = {};
  const p = { x: 0, z: 0 };
  const q = { x: 0, z: 0 };
  const known = new Map(); // for every row and side: how far it goes, or how far we know that it does
  const put = placeBeside(curve);
  const closed = Math.hypot(curve.x[0] - curve.x[curve.count - 1], curve.z[0] - curve.z[curve.count - 1]) < 0.5;
  function mine(s, t) {
    // Do two rows close to each other still run the way the curve does, this far out?
    put(Math.max(0, s - 0.3), t, p);
    put(Math.min(curve.length, s + 0.3), t, q);
    const i = Math.min(curve.count - 1, Math.round(s / curve.step));
    if ((q.x - p.x) * curve.fx[i] + (q.z - p.z) * curve.fz[i] < 0.03) return false;
    put(s, t, p);
    nearest(curve, p.x, p.z, 0, curve.count - 1, o);
    const off = Math.abs(o.s - s);
    return Math.min(off, closed ? Math.abs(curve.length - off) : Infinity) < curve.step * 1.2 + Math.abs(t) * 0.03;
  }
  return (s, t) => {
    if (s < 0 || s > curve.length || Math.abs(t) < 0.5) return t;
    const key = Math.round(s * 1000) * 2 + (t < 0 ? 1 : 0);
    const far = Math.abs(t);
    let end = known.get(key);
    if (end === undefined) known.set(key, (end = { free: 0, most: Infinity }));
    if (far > end.free && end.most === Infinity) {
      if (mine(s, t)) end.free = far;
      else {
        let b = far;
        for (let n = 0; n < 12; n++) {
          const m = (end.free + b) / 2;
          if (mine(s, Math.sign(t) * m)) end.free = m;
          else b = m;
        }
        end.most = end.free;
      }
    }
    return Math.sign(t) * Math.min(far, end.most);
  };
}
