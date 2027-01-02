// Is there always something to do? Rides every main way of the snow side and counts what lies within the next four seconds.
//
//   node tools/between.mjs [part of a name]
//
// For every way: how long it takes, how many things stand beside it, for how much of the time at least two of them can be
// reached within four seconds, how far away the next one is, and the longest time with less than two and with none at all.
// A thing is whatever you can jump off, slide, ride up or press over: lips, side hits, rails, walls, natural kickers from
// 80 cm on. A pipe and a gully count as two, because they have two walls.

import * as W from '../src/sim/world.js';
import { curve, nearest } from '../src/sim/land/frames.js';
import { hitAt, raise } from '../src/sim/land/hits.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import { made } from '../src/sim/land/regions/park-ways.js';
import { ride } from './try.mjs';

const SECONDS = 4;
const points = (v) => v.trim().split(/\s+/).map((p) => p.split(',').map(Number));
const NO = /^(under|step$|the airbag|hut|house|Wen|the judges|the salt$)/;

/** Every thing as a few points in the game's own coordinates: { name, x, z, of }, `of` being the same for all of one thing. */
export function findThings() {
  const list = [];
  const put = (name, x, z, of) => list.push({ name, x, z, of });
  for (const p of W.pieces) {
    const { kind } = p.of || p;
    const name = p.name || '';
    if (p.x0 > gx(3100) || NO.test(name)) continue;
    if (p.lip) put(name, p.lip.x, p.lip.z, p);
    else if (kind === 'lip') put(name, p.frame.x, p.frame.z, p);
    else if (kind === 'lump') {
      if (W.height(p.frame.x, p.frame.z) - W.ground(p.frame.x, p.frame.z) > 0.5) put(name, p.frame.x, p.frame.z, p);
    } else if (['sweep', 'pipe', 'ridge', 'cliff'].includes(kind)) {
      const c = p.curve;
      for (let i = 0; i < c.count; i += Math.max(1, Math.round(6 / c.step))) put(name, c.x[i], c.z[i], p);
    } else if (kind === 'field' && p.net) put(name, p.frame.x, p.frame.z, p);
    else if (kind === 'ramp') put(name, p.frame.px(p.long * 0.7, 0), p.frame.pz(p.long * 0.7, 0), p);
  }
  for (const r of W.rails) if (r.x[0] < gx(3100)) put(r.name, r.x[0], r.z[0], r);
  for (const [X, Z] of points('2452,3096 2412,3088 2370,3104 2330,3134 2290,3146 2250,3140 2218,3158 2196,3190 2184,3226')) put('Gravy Boat', gx(X), gz(Z), made);
  // The waves that two of the runs were given.
  for (const [run, waves] of [['small', [105.5, 120.5, 135.5, 150.5]], ['door', [98, 114, 130, 408, 424, 440]]]) {
    for (const s of waves) {
      const p = made[run].point(s);
      put('a wave', p.x, p.z, p);
    }
  }
  for (let X = 1000; X < 3050; X += 30) {
    for (let Z = 2400; Z < 4000; Z += 30) {
      const k = hitAt(gx(X + 15), gz(Z + 15));
      if (k < 0) continue;
      const best = { high: 0, x: 0, z: 0 };
      for (let a = 0; a < 30; a += 1.5) for (let b = 0; b < 30; b += 1.5) {
        const high = raise(k, gx(X + a), gz(Z + b));
        if (high > best.high) Object.assign(best, { high, x: gx(X + a), z: gz(Z + b) });
      }
      if (best.high >= 0.8) put('a natural kicker', best.x, best.z, best);
    }
  }
  return list;
}

const SHACK = [2137, 3256, 180, 4];
const LIFT = [2134, 3222, 0, 4];
const HOME = ' 1214,3577 1190,3566 1154,3536 1128,3470 1116,3390 1110,3310 1108,3262';
const PIPE = ' 1558,3288 1322,3288 1152,3288 1126,3274 1106,3258 1092,3246';
const SMALL = '2133,3202 2122,3184 2094,3164 2055,3138 2020,3108 1990,3084 1962,3080 1940,3096 1914,3104 1892,3086 1876,3056 1858,3023 1838,2999 1813,2998 1794,3018 1776,3022 1758,3020 1606,3020 1586,3036 1572,3066 1558,3092 1538,3102 1521,3088 1514,3058 1508,3018 1499,2984 1482,2962 1462,2960 1446,2976 1426,3070 1405,3160 1400,3178 1386,3184 1362,3182 1322,3160 1284,3138 1262,3132 1206,3130 1176,3146 1148,3184 1124,3226 1100,3238';
const MEDIUM = '2133,3202 2122,3184 2094,3164 2062,3156 2030,3138 2000,3130 1972,3140 1948,3162 1916,3172 1884,3160 1862,3132 1840,3122 1818,3130 1804,3150 1786,3160 1652,3160 1628,3176 1611,3208 1598,3240 1582,3268';
const STAIRS = '2138,3292 2133,3332 2118,3370 2096,3402 2086,3440 2066,3486 2036,3532 1998,3570 1952,3546 1900,3540';

/** name: from [x, z, way, m/s], the way, the fastest they let it run in m/s, do they pop, and how far aside they would go for something. */
export const WAYS = {
  'small line: Pinch, Cutlery, The Cellar': [LIFT, SMALL, 11],
  'medium line: Shake, Deep Sink': [LIFT, MEDIUM + PIPE, 13],
  'Pour, Deep Sink': [[2139, 3240, 270, 4], '1632,3240 1610,3243 1590,3255 1574,3274' + PIPE, 15],
  'The Spill, the corner, Deep Sink': [SHACK, '2138,3292 2133,3332 2120,3368 2096,3388 2060,3390 1764,3390 1712,3389 1660,3377 1616,3345 1584,3309' + PIPE, 30, true],
  'past Second Helping, The Bag, The Grinder': [[1908, 3396, 250, 9], '1880,3410 1862,3440 1846,3472 1820,3486 1794,3476 1776,3456 1758,3446 1734,3452 1596,3452 1560,3448 1524,3432 1492,3414 1434,3414 1386,3408 1262,3408 1222,3401 1184,3393 1150,3381 1122,3358 1110,3310 1108,3262', 11],
  'the long table, Flambé': [SHACK, '2143,3370 2150,3440 2155,3510 2166,3570 2182,3625 2192,3655 2160,3664 1560,3664 1490,3668 1430,3676 1360,3678 1296,3662 1244,3632' + HOME, 30, true, 19],
  'the dumbwaiter, Main Course': [SHACK, STAIRS + ' 1866,3566 1832,3590 1794,3600 1400,3600 1290,3596' + HOME, 13],
  'the dumbwaiter, Starters': [SHACK, STAIRS + ' 1870,3556 1820,3540 1760,3532 1690,3534 1620,3544 1560,3554 1506,3556 1290,3556' + HOME, 12],
  'Last Call, Potluck': [[2333, 3740, 270, 6], '1700,3740 1578,3728 1548,3730 1526,3744 1514,3770 1507,3802 1494,3828 1474,3841 1440,3821 1405,3800 1370,3780 1335,3760 1299,3740 1264,3719 1240,3706 1204,3676 1172,3628 1148,3566 1132,3500 1122,3440 1116,3390 1110,3310 1108,3262', Infinity, true, 23],
  'Potluck alone': [[1572, 3728, 270, 7], '1548,3730 1526,3744 1514,3770 1507,3802 1494,3828 1474,3841 1440,3821 1405,3800 1370,3780 1335,3760 1299,3740 1264,3719 1240,3706 1204,3676 1172,3628 1148,3566 1132,3500 1122,3440 1116,3390 1110,3310 1108,3262', 9],
  'the Woodshed': [[1864, 2830, 190, 6], '1848,2850 1840,2870 1834,2891 1820,2908 1801,2919 1780,2923 1758,2919 1739,2909 1725,2892 1717,2871 1716,2850 1712,2828 1701,2809 1684,2795 1663,2788 1641,2788 1621,2796 1604,2810 1594,2829 1590,2851 1588,2873 1581,2893 1566,2909 1547,2920 1525,2923 1504,2919 1485,2907 1472,2890 1465,2869 1464,2847 1459,2826 1447,2807 1430,2794 1409,2788 1387,2789 1367,2797 1351,2812 1341,2831 1338,2853 1336,2875 1327,2895 1312,2911 1293,2921 1271,2923 1249,2924 1210,2933 1174,2952 1144,2984 1124,3024 1113,3068 1109,3112', 13],
  'First Bite': [[1612, 3545, 285, 6], '1572,3534 1534,3519 1498,3512 1196,3512 1166,3506 1140,3490 1126,3452 1116,3390 1110,3310 1108,3262', 12],
  'the aperitif, Seven Courses': [[2402, 3640, 190, 6], '2392,3696 2378,3744 2358,3794 2334,3830 2302,3850 1545,3850 1508,3849 1474,3841 1440,3821 1405,3800', Infinity, true, 18],
  'from Cutlery down the stairs to the yard': [[1451, 2966, 200, 5], '1446,2979 1431,2986 1414,2984 1394,2974 1374,2970 1356,2974 1340,2984 1147,3086 1126,3097 1110,3118 1100,3150 1097,3190 1092,3232', Infinity, false, 18],
  'the road to Hollis': [[1100, 3240, 270, 5], '1085,3240 1062,3236 1040,3185 1004,3090 927,2897 879,2704 840,2472', 14],
  'the back door, from The Front': [[1934, 2476, 190, 6], '1912,2600 1880,2710 1872,2800 1856,2890 1832,2962 1808,3000 1790,3018 1758,3020', 12],
  'from the ridge, north: Crust to Gravy Boat': [[2986, 3106, 272, 4], '2900,3100 2792,3086 2740,3088 2655,3088 2504,3096 2452,3096 2412,3088 2370,3104 2330,3134 2290,3146 2250,3140 2218,3158 2196,3190 2184,3226 2168,3262 2150,3296 2143,3370 2150,3440 2155,3510 2166,3570', 30, false, 26],
  'from the ridge, middle: Long Spoon to Breadcrumbs': [[2960, 3300, 270, 4], '2822,3300 2660,3305 2592,3312 2520,3324 2470,3336 2420,3358 2370,3380 2320,3402 2272,3434 2236,3474 2206,3510 2170,3534 2146,3546 2106,3566', 30, false, 26],
  'from the ridge, south: Cold Cuts to Flambé': [[2940, 3540, 268, 4], '2800,3540 2704,3540 2600,3570 2560,3602 2500,3616 2410,3646 2290,3672 2215,3668', 30, false, 26],
  'Kindling to Pinch': [[2126, 2813, 262, 8], '2075,2826 2020,2846 1965,2872 1910,2902 1860,2938 1815,2976 1790,3008 1766,3020', 30],
};

/** Rides one of them and answers the numbers. */
export function look(name, things) {
  const [from, text, speed, pop = false, wide = 16] = WAYS[name];
  const way = points(text);
  const c = curve([[from[0], from[1]], ...way], 4);
  const o = {};
  const near = [];
  for (const t of things) {
    let last = -99;
    for (let i = 0; i < c.count; i++) {
      if (Math.hypot(c.x[i] - t.x, c.z[i] - t.z) > wide + 3) continue;
      nearest(c, t.x, t.z, Math.max(0, i - 3), Math.min(c.count - 1, i + 3), o);
      if (Math.abs(o.t) > wide || o.s < 1 || o.s > c.length - 1 || o.s - last < 30) continue;
      last = o.s;
      near.push({ s: o.s, of: t.of, kind: t.of.kind, name: t.name });
    }
  }
  let at = 0;
  const seen = [];
  const r = ride({
    from, way, speed, pop, seconds: 170,
    hands(pad, s) {
      if (s.tick % 24 !== 0 || s.mode !== 0 || s.speed < 2 || at > c.length - 25) return;
      const i = Math.round(at / c.step);
      nearest(c, s.p.x, s.p.z, Math.max(0, i - 6), Math.min(c.count - 1, i + 30), o);
      at = Math.max(0, Math.min(c.length, o.s));
      const far = Math.max(18, s.speed * SECONDS);
      const found = new Map();
      for (const t of near) {
        if (t.s < at + 2 || t.s > at + far || found.has(t.of)) continue;
        found.set(t.of, (t.s - at) / s.speed);
        if (t.kind === 'pipe' || t.of === made) found.set(t.of.curve ?? 'the other wall', 0);
      }
      seen.push({ count: found.size, next: found.size ? Math.min(...found.values()) : SECONDS + 1, X: mapX(s.p.x), Z: mapZ(s.p.z) });
    },
  });
  const longest = (few) => {
    const best = { seconds: 0, X: 0, Z: 0 };
    let run = 0;
    for (const q of seen) {
      run = q.count < few ? run + 0.1 : 0;
      if (run > best.seconds) Object.assign(best, { seconds: run, X: Math.round(q.X), Z: Math.round(q.Z) });
    }
    return best;
  };
  return {
    name, seconds: r.seconds, meters: c.length, things: new Set(near.map((t) => t.of)).size,
    two: seen.filter((q) => q.count >= 2).length / seen.length, next: seen.reduce((sum, q) => sum + q.next, 0) / seen.length,
    lessThanTwo: longest(2), none: longest(1), falls: r.events.filter((e) => e.what === 'falls'),
  };
}

if (process.argv[1]?.endsWith('between.mjs')) {
  const things = findThings();
  for (const name in WAYS) {
    if (process.argv[2] && !name.includes(process.argv[2])) continue;
    const q = look(name, things);
    const where = (h) => `${h.seconds.toFixed(1)} s${h.seconds > 2 ? ` before ${h.X}, ${h.Z}` : ''}`;
    console.log(`${name.padEnd(50)} ${q.seconds.toFixed(0).padStart(3)} s, ${q.meters.toFixed(0).padStart(4)} m, ${String(q.things).padStart(2)} things. Two within ${SECONDS} s: ${(q.two * 100).toFixed(0).padStart(3)}%. Next one in ${q.next.toFixed(1)} s. Less than two for ${where(q.lessThanTwo)}, none for ${where(q.none)}${q.falls.length ? `   fell at ${q.falls[0].X}, ${q.falls[0].Z}: ${q.falls[0].more}` : ''}`);
  }
}
