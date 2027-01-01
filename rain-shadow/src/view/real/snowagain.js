// "Save lines, not snow" (p.20). The real grooves around the skier are forgotten when you ski away from them, but every
// line is still there as a ribbon (tracks.js). When you come back to one, it is pressed into the snow once more. To find
// them quickly, the last piece of every line in a square of 2.5 meters is known, and each piece knows the one before it.

const SQUARE = 2.5; // meters
const DRAWERS = 4096;
const WAIT = 2048; // pieces that can wait for their turn
const TURN = 20; // pieces at once

/** `pieces` is how many there are at most. `tell(n, dig)` presses piece number n in again. */
export function makeAgain(pieces, tell) {
  const last = new Int32Array(DRAWERS).fill(-1); // the newest piece in each drawer
  const before = new Int32Array(pieces).fill(-1); // the one before it in the same drawer
  const where = new Int32Array(pieces * 2); // the square it lies in
  const waiting = new Int32Array(WAIT);
  let from = 0;
  let to = 0;
  let newest = 0;
  const drawer = (i, j) => ((i * 73856093) ^ (j * 19349663)) & (DRAWERS - 1);

  return {
    /** Piece number n has its middle here. */
    add(n, x, z) {
      const k = n % pieces;
      const i = Math.floor(x / SQUARE);
      const j = Math.floor(z / SQUARE);
      const d = drawer(i, j);
      where[k * 2] = i;
      where[k * 2 + 1] = j;
      before[k] = last[d];
      last[d] = n;
      newest = n;
    },
    /** This ground is new around the skier, from x0 to x1 and from z0 to z1. Everything older than piece `until` belongs on it again. */
    look([x0, x1, z0, z1], until) {
      for (let j = Math.floor(z0 / SQUARE); j <= Math.floor(z1 / SQUARE); j++) {
        for (let i = Math.floor(x0 / SQUARE); i <= Math.floor(x1 / SQUARE); i++) {
          // Pieces that have been written over since end the chain: theirs comes from a later number.
          for (let n = last[drawer(i, j)], guard = 0; n >= 0 && n > newest - pieces && guard < 400; guard++) {
            const k = n % pieces;
            if (n < until && where[k * 2] === i && where[k * 2 + 1] === j && to - from < WAIT) waiting[to++ % WAIT] = n;
            const next = before[k];
            if (next >= n) break;
            n = next;
          }
        }
      }
    },
    /** Press in a few of those that wait. */
    work(dig) {
      if (from === to) return;
      dig.begin();
      for (let k = 0; k < TURN && from < to; k++) {
        if (!tell(waiting[from % WAIT], dig)) break;
        from++;
      }
      dig.end(true);
      if (from === to) from = to = 0;
    },
    clear() {
      last.fill(-1);
      from = to = newest = 0;
    },
  };
}
