// The houses. First two rows along every street, then the ones from the map (HOLLIS in map.js) wherever they still fit.
// A house is only built where it leaves the streets, the spots, the lifts and the railway alone.

import { frame } from '../frames.js';
import { HOLLIS, gx, gz, mapX, mapZ } from '../map.js';
import { GARDEN, HEDGE, LANE, LAUNDRY, PLOW, ROOFS, SALE, SOAP, STATION } from './hollis-streets.js';

const line = (a, s0, s1, t = 0) => [[a.at(s0, t).x, a.at(s0, t).z], [a.at(s1, t).x, a.at(s1, t).z]];

/** Where nobody may build: lines on the map, and how far to stay away from them. */
const FREE = [
  [line(GARDEN, -30, 112), 19], [[[850, 1905], [945, 1860]], 12], // Spool and its tow
  [line(SOAP, -10, 330), 11.5], [line(SOAP, 0, 140, 25), 11], [line(SOAP, 158, 190, 11), 14], [line(SOAP, 272, 300, 11), 14],
  [line(STATION, -40, 386), 13], [[[731, 2052], [731, 2130]], 38], [[[700, 2100], [1060, 2122]], 14], // the square, the railway
  [[[556, 1961], [524, 1985], [524, 2030], [534, 2056]], 12],
  [line(ROOFS, -20, 72), 15], [line(ROOFS, 72, 170, 4), 18], [line(LAUNDRY, -10, 300), 13],
  [[[985, 2030], [956, 2115], [932, 2154]], 10], [line(LANE, 0, 95), 13], [[[858, 2151], [821, 2159], [794, 2189], [774, 2202]], 16],
  [line(SALE, -10, 170), 11.5], [line(HEDGE, -10, 110), 13], [line(HEDGE, 108, 138), 15],
  [line(PLOW, -110, 560), 17],
  [[[592, 1780], [603, 1870], [612, 1953], [618, 2062], [628, 2145], [640, 2217], [662, 2300], [676, 2372], [668, 2450], [655, 2530]], 9],
  [[[530, 2268], [505, 2248], [482, 2205], [470, 2160], [468, 2120], [452, 2065], [425, 2000], [415, 1940]], 9],
  [[[801, 2260], [820, 2370], [840, 2472]], 18], [[[815, 2268], [770, 2264], [722, 2256], [680, 2240], [642, 2222]], 10], [[[980, 1965], [1100, 1960]], 24], // the park road, the foot of The Wringer
  [[[946, 2038], [1120, 2057]], 20], [[[1004, 1951], [985, 1931]], 24],
];

function far(x, z, [points, away]) {
  let least = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const dx = points[i][0] - ax;
    const dz = points[i][1] - az;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    least = Math.min(least, Math.hypot(x - ax - dx * u, z - az - dz * u));
  }
  return least > away;
}

export function build(k) {
  const standing = [];
  const put = (x, z, faces, long, wide, storeys) => {
    const f = frame(x, z, faces);
    for (const u of [-1, -0.33, 0.33, 1]) for (const v of [-1, 0, 1]) {
      const px = mapX(f.px((u * long) / 2, (v * wide) / 2));
      const pz = mapZ(f.pz((u * long) / 2, (v * wide) / 2));
      if (!FREE.every((way) => far(px, pz, way))) return;
    }
    const size = Math.hypot(long, wide) / 2;
    if (standing.some((h) => Math.hypot(h.x - x, h.z - z) < (h.size + size) * 0.86)) return;
    standing.push({ x, z, size });
    k.house({ name: 'house', x, z, faces, long, wide, high: storeys * 3, gable: 26 });
  };
  const row = (a, t, from, to, apart) => {
    for (let s = from, i = 0; s <= to; s += apart, i++) {
      const p = a.at(s, t);
      put(p.x, p.z, a.faces, 13 + ((i * 7) % 4) * 1.5, 10 + (i % 3), 2 + ((i * 5) % 3));
    }
  };
  row(SOAP, -19, 74, 300, 23);
  row(SOAP, 20, 196, 262, 22);
  row(STATION, -21, 20, 180, 26);
  row(STATION, 20, 20, 90, 24);
  row(STATION, 21, 312, 340, 24);
  row(SALE, -19, 8, 136, 24);
  row(SALE, 19, 24, 136, 24);
  row(HEDGE, -21, 14, 100, 22);
  row(HEDGE, 21, 20, 80, 24);
  row(PLOW, -25, 196, 440, 27);
  row(PLOW, 25, 220, 440, 27);
  row(LAUNDRY, 21, 20, 120, 25);
  row(LAUNDRY, -21, 92, 120, 25);
  HOLLIS.forEach(([x, z, a, b, turned], i) => x > 410 && put(x, z, 270 + (Math.abs(turned) > 45 ? turned + 90 : turned), Math.min(20, Math.max(a, b)), Math.min(13, Math.max(8, Math.min(a, b))), 2 + (i % 3)));
}
