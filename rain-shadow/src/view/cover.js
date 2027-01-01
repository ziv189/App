// Where built things cover the ground, seen from straight above, in squares of half a meter. The rings (rings.js) ask
// this, because the ground under a deck or a landing has to stay out of sight.

const CELL = 0.5; // meters
const TILE = 64; // cells along a tile, one bit each
const SIZE = CELL * TILE;
const X0 = -2640;
const Z0 = -3760;
const COLS = 224;
const ROWS = 160;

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

    /** Everything whose middle lies in this triangle. */
    mark(ax, az, bx, bz, cx, cz) {
      const i0 = Math.ceil((Math.min(ax, bx, cx) - X0) / CELL - 0.5);
      const i1 = Math.floor((Math.max(ax, bx, cx) - X0) / CELL - 0.5);
      const j0 = Math.ceil((Math.min(az, bz, cz) - Z0) / CELL - 0.5);
      const j1 = Math.floor((Math.max(az, bz, cz) - Z0) / CELL - 0.5);
      if (i1 < i0 || j1 < j0) return;
      const turn = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) < 0 ? -1 : 1;
      const edge = (px, pz, qx, qz, x, z) => ((qx - px) * (z - pz) - (qz - pz) * (x - px)) * turn;
      for (let j = j0; j <= j1; j++) {
        const z = Z0 + (j + 0.5) * CELL;
        for (let i = i0; i <= i1; i++) {
          const x = X0 + (i + 0.5) * CELL;
          if (edge(ax, az, bx, bz, x, z) >= 0 && edge(bx, bz, cx, cz, x, z) >= 0 && edge(cx, cz, ax, az, x, z) >= 0) set(i, j);
        }
      }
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
