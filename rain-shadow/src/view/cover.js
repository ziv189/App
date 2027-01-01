// Where built things cover the ground, seen from straight above, in squares of half a meter. The rings (rings.js) ask
// this, because the ground under a deck or a landing has to stay out of sight.

const CELL = 0.5; // meters
const TILE = 64; // cells along a tile, one bit each
const SIZE = CELL * TILE;
const X0 = -2640;
const Z0 = -3760;
const COLS = 224;
const ROWS = 160;
const MARGIN = 0.45; // meters around a square that have to be covered as well, or a slit would show

export function makeCover() {
  const tiles = new Array(COLS * ROWS).fill(null);

  function set(i, j) {
    const a = i >> 6;
    const b = j >> 6;
    if (a < 0 || b < 0 || a >= COLS || b >= ROWS) return;
    const t = (tiles[b * COLS + a] ||= new Uint32Array((TILE * TILE) / 32));
    const k = ((j & 63) << 6) | (i & 63);
    t[k >> 5] |= 1 << (k & 31);
  }

  function has(x, z) {
    const i = Math.floor((x - X0) / CELL);
    const j = Math.floor((z - Z0) / CELL);
    const a = i >> 6;
    const b = j >> 6;
    if (a < 0 || b < 0 || a >= COLS || b >= ROWS) return false;
    const t = tiles[b * COLS + a];
    if (t === null) return false;
    const k = ((j & 63) << 6) | (i & 63);
    return ((t[k >> 5] >>> (k & 31)) & 1) === 1;
  }

  return {
    has,

    /** Everything whose middle lies in this triangle, row by row. */
    mark(ax, az, bx, bz, cx, cz) {
      const j0 = Math.ceil((Math.min(az, bz, cz) - Z0) / CELL - 0.5);
      const j1 = Math.floor((Math.max(az, bz, cz) - Z0) / CELL - 0.5);
      for (let j = j0; j <= j1; j++) {
        const z = Z0 + (j + 0.5) * CELL;
        // Two of the three sides cross this row. What lies between them is inside.
        let from = Infinity;
        let to = -Infinity;
        for (let k = 0; k < 3; k++) {
          const px = k === 0 ? ax : k === 1 ? bx : cx;
          const pz = k === 0 ? az : k === 1 ? bz : cz;
          const qx = k === 0 ? bx : k === 1 ? cx : ax;
          const qz = k === 0 ? bz : k === 1 ? cz : az;
          if (pz === qz || (pz < z && qz < z) || (pz > z && qz > z)) continue;
          const x = px + ((qx - px) * (z - pz)) / (qz - pz);
          if (x < from) from = x;
          if (x > to) to = x;
        }
        const i1 = Math.floor((to - X0) / CELL - 0.5);
        for (let i = Math.ceil((from - X0) / CELL - 0.5); i <= i1; i++) set(i, j);
      }
    },

    /** Is all of this square covered, and a little around it? Its corners are a and b in one row, c and d in the next. */
    hides(a, b, c, d) {
      if (!has(a.x, a.z) || !has(d.x, d.z) || !has(b.x, b.z) || !has(c.x, c.z)) return false;
      const round = [a, b, d, c];
      const turn = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x) < 0 ? -1 : 1;
      const long = round.map((p, i) => Math.hypot(round[(i + 1) % 4].x - p.x, round[(i + 1) % 4].z - p.z) * MARGIN);
      const i0 = Math.floor((Math.min(a.x, b.x, c.x, d.x) - MARGIN - X0) / CELL);
      const i1 = Math.floor((Math.max(a.x, b.x, c.x, d.x) + MARGIN - X0) / CELL);
      const j0 = Math.floor((Math.min(a.z, b.z, c.z, d.z) - MARGIN - Z0) / CELL);
      const j1 = Math.floor((Math.max(a.z, b.z, c.z, d.z) + MARGIN - Z0) / CELL);
      for (let j = j0; j <= j1; j++) {
        const z = Z0 + (j + 0.5) * CELL;
        for (let i = i0; i <= i1; i++) {
          const x = X0 + (i + 0.5) * CELL;
          if (has(x, z)) continue;
          let inside = true;
          for (let k = 0; k < 4 && inside; k++) {
            const p = round[k];
            const q = round[(k + 1) % 4];
            inside = ((q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x)) * turn >= -long[k];
          }
          if (inside) return false;
        }
      }
      return true;
    },

    /** Is everything within about `r` meters of this point covered as well? */
    inside(x, z, r) {
      if (!has(x, z)) return false;
      const d = r * 0.71;
      return has(x + r, z) && has(x - r, z) && has(x, z + r) && has(x, z - r)
        && has(x + d, z + d) && has(x - d, z - d) && has(x + d, z - d) && has(x - d, z + d);
    },
  };
}
