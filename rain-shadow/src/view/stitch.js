// Turns squares of every size into triangles that fit together without a gap. Where a large square lies beside small
// ones, their corners are on its side. If it didn't know about them, pinholes would sparkle there. So first every square
// is known, and then each of them takes along every corner it finds on its four sides.

/**
 * Squares lie one after the other in `leaves`, four corners each: a and b in one row, c and d in the next. `also` are
 * corners along the edge that only somebody else's squares have. `middle(a, b, c, d)` makes a corner in the middle.
 */
export function stitch(leaves, also, middle, face, otherWay) {
  const rows = new Map(); // corners in use, by row and by column
  const cols = new Map();
  const put = (lines, key, c) => {
    const line = lines.get(key);
    if (line) line.push(c);
    else lines.set(key, [c]);
  };
  for (const c of new Set(leaves.concat(also))) {
    put(rows, c.s, c);
    put(cols, c.v, c);
  }
  for (const line of rows.values()) line.sort((p, q) => p.v - q.v).forEach((c, i) => (c.across = i));
  for (const line of cols.values()) line.sort((p, q) => p.s - q.s).forEach((c, i) => (c.along = i));

  /** Everything from p up to, but not including, q. They are in the same row or in the same column. */
  function side(p, q, out) {
    if (p.s === q.s) {
      const line = rows.get(p.s);
      for (let i = p.across, by = p.across < q.across ? 1 : -1; i !== q.across; i += by) out.push(line[i]);
    } else {
      const line = cols.get(p.v);
      for (let i = p.along, by = p.along < q.along ? 1 : -1; i !== q.along; i += by) out.push(line[i]);
    }
  }

  const round = [];
  for (let i = 0; i < leaves.length; i += 4) {
    const [a, b, c, d] = [leaves[i], leaves[i + 1], leaves[i + 2], leaves[i + 3]];
    round.length = 0;
    side(a, b, round);
    side(b, d, round);
    side(d, c, round);
    side(c, a, round);
    if (round.length === 4) {
      if (otherWay(a, b, c, d)) {
        face(a, b, d);
        face(a, d, c);
      } else {
        face(a, b, c);
        face(b, d, c);
      }
      continue;
    }
    const from = best(round, c.s - a.s, b.v - a.v);
    const n = round.length;
    if (from >= 0) for (let k = 1; k < n - 1; k++) face(round[from], round[(from + k) % n], round[(from + k + 1) % n]);
    else {
      const m = middle(a, b, c, d);
      for (let k = 0; k < n; k++) face(m, round[k], round[(k + 1) % n]);
    }
  }

  /** The corner from which all others can be reached without a triangle as thin as a hair, or -1. */
  function best(list, long, wide) {
    let found = -1;
    let most = 0.02;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      let least = Infinity;
      for (let k = 1; k < list.length - 1 && least > most; k++) {
        const p = list[(i + k) % list.length];
        const q = list[(i + k + 1) % list.length];
        least = Math.min(least, Math.abs(((p.v - o.v) * (q.s - o.s) - (q.v - o.v) * (p.s - o.s)) / (long * wide)));
      }
      if (least > most) {
        most = least;
        found = i;
      }
    }
    return found;
  }

  return { side };
}
