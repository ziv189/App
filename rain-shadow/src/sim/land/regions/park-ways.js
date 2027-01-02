// How you get around in Salt Lick Park: the groomed runs between the spots, the road to Hollis, lamps, fences and signs.

import { RAD } from '../../numbers.js';
import { mapX, mapZ } from '../map.js';
import { raked } from './raked.js';

/**
 * Small line: around the top of the lift, and then in long bends. The bends are there to keep you slow: straight down
 * this hill you would come to Pinch at 80 km/h, and Pinch wants 35.
 */
const SMALL = [[2134, 3222], [2133, 3202], [2122, 3184], [2094, 3164], [2055, 3138], [2020, 3108], [1990, 3084], [1962, 3080], [1940, 3096], [1914, 3104], [1892, 3086], [1876, 3056], [1858, 3023], [1838, 2999], [1813, 2998], [1794, 3018], [1776, 3022], [1758, 3020]];
/** Medium line: straight down beside the lift. */
const MEDIUM = [[2094, 3164], [2062, 3156], [2030, 3138], [2000, 3130], [1972, 3140], [1948, 3162], [1916, 3172], [1884, 3160], [1862, 3132], [1840, 3122], [1818, 3130], [1804, 3150], [1786, 3160]];
/** Three banked turns from Pinch to the first rail of Cutlery. */
export const NOODLE = [[1606, 3020], [1586, 3036], [1572, 3066], [1558, 3092], [1538, 3102], [1521, 3088], [1514, 3058], [1508, 3018], [1499, 2984], [1482, 2962], [1462, 2960], [1450, 2976]];
/** From the run-out of Second Helping around the corner into the pipe. */
export const CORNER = [[1764, 3390], [1712, 3389], [1660, 3377], [1616, 3345], [1584, 3309], [1558, 3290]];

/** The runs as they came out, for everything that stands beside them or on them. */
export const made = {};

/** A place on one of them: `s` meters along, `t` to the right, and the way the run goes there. */
export function on(run, s, t = 0) {
  const p = made[run].point(s, t);
  return { x: mapX(p.x), z: mapZ(p.z), faces: (Math.atan2(p.fx, -p.fz) / RAD + 360) % 360 };
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** A row of soft waves between two places along a run. */
const waves = (from, to, long, high) => (s) => (s < from || s > to ? 0 : high * Math.sin(((s - from) / long) * Math.PI) ** 2);

const crumbs = waves(98, 158, 15, 1.3);
const doorstep = (s) => waves(90, 138, 16, 1.5)(s) + waves(400, 448, 16, 1.5)(s);
/** The first bend goes through a knoll, so that nobody has to walk up it with their skis on. */
const cutting = (s) => 4.6 * smooth(s / 34) * smooth((96 - s) / 46);

export function shape(k) {
  made.small = k.run({ name: 'the small line', path: SMALL, half: 12, blend: 18, calm: 20, rolls: (s) => crumbs(s) - cutting(s) });
  made.medium = k.run({ name: 'the medium line', path: MEDIUM, half: 13, blend: 14, calm: 20 });
  made.tospill = k.run({ name: 'to The Spill', path: [[2137, 3258], [2138, 3292], [2133, 3332], [2120, 3368], [2096, 3388]], half: 11, blend: 14, calm: 24, even: 1 });
  // In from The Front: from the foot of Clothesline through the forest to the top of Pinch.
  made.door = k.run({ name: 'the back door', path: [[1934, 2476], [1912, 2600], [1880, 2710], [1872, 2800], [1856, 2890], [1832, 2962], [1808, 3000]], half: 9, blend: 16, calm: 50, rolls: doorstep });
  made.noodle = k.run({ name: 'Spaghetti', path: NOODLE, half: 9, blend: 20, calm: 26 });
  made.corner = k.run({ name: 'the corner into the pipe', path: CORNER, half: 15, blend: 12, calm: 20 });
  made.fromshake = k.run({ name: 'from Shake to the pipe', path: [[1652, 3160], [1628, 3176], [1611, 3208], [1598, 3240], [1582, 3268], [1558, 3287]], half: 11, blend: 16, calm: 30, even: 0.7 });
  made.frompour = k.run({ name: 'from Pour to the pipe', path: [[1632, 3240], [1610, 3243], [1590, 3255], [1574, 3274], [1556, 3287]], half: 12, blend: 16, calm: 30, even: 1 });
  // Everything ends at the foot of Button.
  made.outsteel = k.run({ name: 'out of Cutlery', path: [[1402, 3175], [1388, 3184], [1362, 3182], [1322, 3160], [1284, 3138], [1262, 3130]], half: 9, blend: 14, calm: 24 });
  made.outcellar = k.run({ name: 'out of The Cellar', path: [[1206, 3130], [1176, 3146], [1148, 3184], [1124, 3226]], half: 9, blend: 14, calm: 20 });
  made.tosteps = k.run({ name: 'from The Bag to the steps', path: [[1596, 3452], [1560, 3448], [1524, 3432], [1492, 3414]], half: 12, blend: 18, calm: 20 });
  made.outgrind = k.run({ name: 'out of The Grinder', path: [[1262, 3408], [1222, 3401], [1184, 3393], [1150, 3381], [1122, 3358]], half: 10, blend: 16, calm: 24 });
  // The road the salt comes up on. Downhill it goes to Hollis.
  made.road = k.run({ name: 'the park road', path: [[1062, 3240], [1040, 3180], [1004, 3090], [927, 2897], [879, 2704], [840, 2472], [801, 2260]], half: 13, blend: 16, calm: 120, bank: 1 });
  yard(k);
}

/** All of them run into the yard, and it has to stay as level as it was. */
const yard = (k) => k.level({ name: 'Button’s yard again', x: 1085, z: 3240, faces: 270, long: 80, wide: 44, blend: 24, groomed: true });

/** This one has to wait for the stadium. Who wants out of the finish turns right into the yard. */
export function home(k) {
  made.outpipe = k.run({ name: 'out of the Bake-Off', path: [[1146, 3282], [1126, 3274], [1106, 3258], [1090, 3244]], half: 13, blend: 16, calm: 30 });
  yard(k);
}

/** These have to wait until the big jump they start from is there. */
export function after(k) {
  made.past = k.run({ name: 'past Second Helping', path: [[1908, 3396], [1880, 3410], [1862, 3440], [1846, 3472], [1820, 3486], [1794, 3476], [1776, 3456], [1758, 3446], [1734, 3452]], half: 9, blend: 16, calm: 30 });
  made.topour = k.run({ name: 'from The Spill to Pour', path: [[1926, 3389], [1902, 3383], [1883, 3362], [1868, 3326], [1858, 3290], [1854, 3268]], half: 12, blend: 14, calm: 120 });
}

/** A soft bump at the edge of a run, to pop off without thinking about it, long enough for 80 km/h. `side` is -1 left, 1 right. */
function sideHit(k, run, s, side, high = 1.2) {
  const at = on(run, s, side * (made[run].half - 1.5));
  k.lump({ name: 'side hit', ...at, long: 7 * high, wide: 3.6, high, kind: 'hill', made: 'groomed', drawn: false });
}

/**
 * Where a way bends down into the next thing the snow is raked. At 85 km/h its edge threw everybody who only steered so far
 * that no legs could take it: below Shake, before the pipe, out of The Bag toward the steps and The Grinder, behind
 * The Grinder, and where its way out drops into the one to Button. And above Pour: from the lift you came to it at 80 km/h,
 * twice as fast as it is made for, and landed 20 m behind the soft part.
 */
function slow(k) {
  raked(k, [[1662, 3160], [1651, 3161], [1640, 3168]], 24);
  raked(k, [[1636, 3361], [1616, 3345], [1588, 3314]], 26);
  raked(k, [[1590, 3452], [1560, 3448], [1524, 3432], [1496, 3416]], 22);
  raked(k, [[1470, 3413], [1414, 3409], [1336, 3408]], 24);
  raked(k, [[2000, 3240], [1880, 3240]], 50);
  raked(k, [[1184, 3393], [1150, 3381], [1126, 3361]], 18);
}

export function build(k) {
  slow(k);
  k.clear({ path: [[1560, 3440], [1480, 3424], [1380, 3408], [1240, 3405]], half: 38 });
  for (const [s, side] of [[250, 1], [290, -1], [330, 1]]) sideHit(k, 'small', s, side);
  for (const [s, side] of [[185, 1], [250, -1]]) sideHit(k, 'medium', s, side);
  for (const [s, side] of [[60, -1], [180, 1], [275, -1], [325, 1], [372, -1], [480, 1]]) sideHit(k, 'door', s, side);
  for (const [s, side] of [[60, -1], [100, 1]]) sideHit(k, 'outsteel', s, side);
  for (const [s, side] of [[50, 1], [100, -1]]) sideHit(k, 'tosteps', s, side);
  for (const [s, side] of [[60, -1], [110, 1]]) sideHit(k, 'outgrind', s, side);
  road(k);
}

/** A kilometer down to Hollis, and something to do every ten seconds of it. */
function road(k) {
  for (const [s, side] of [[90, 1], [150, -1], [215, 1], [430, -1], [520, 1], [700, -1], [780, 1], [880, -1]]) sideHit(k, 'road', s, side, 1.3);
  const along = (a, b, t, high) => {
    const points = [];
    for (let s = a; s <= b; s += 8) { const p = on('road', s, t); points.push([p.x, p.z, s === a ? 0.15 : high]); }
    return points;
  };
  k.rail({ name: 'the crash barrier', kind: 'flat', wide: 0.14, soft: true, points: along(286, 334, -7.5, 0.7) });
  k.rail({ name: 'a log by the road', kind: 'log', points: along(600, 616, 6, 0.45) });
  k.rail({ name: 'the other crash barrier', kind: 'flat', wide: 0.14, soft: true, points: along(812, 844, 7.5, 0.7) });
  // What the plow left: a bank right across the road with a soft way up and a short way down.
  const p = on('road', 388);
  k.ramp({ name: 'the plow pile', ...p, half: 5, wall: 1.5, draw: (pen) => pen.arc(9, 16).line(3).arc(-20, 9).line(9) });
  for (let s = 40; s < 1000; s += 120) for (const t of [-14.5, 14.5]) { const q = on('road', s, t); k.post({ name: 'snow pole', x: q.x, z: q.z, high: 2.6, trunk: 0.05, tone: 'wood' }); }
}
