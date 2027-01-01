// The runs of The Front: Pressed Shirt with The Fold in it, the run past Delicates, the one down from Clothesline, and the
// tracks between them.

import { wave } from './front-tools.js';

/** Everything here runs before anybody builds. Small tracks come first, so the big runs cut cleanly through them. */
export function shapeRuns(k) {
  const runs = {};

  // From the chair down to the foot of Starch, off the side of Pressed Shirt.
  k.run({ name: 'the way to Starch', path: [[2250, 2014], [2170, 2050], [2105, 2110], [2045, 2172]], half: 7, blend: 12 });
  // From Steam over to the finish of Matching Pair.
  k.run({ name: 'the way on from Steam', path: [[1912, 2335], [1852, 2320], [1792, 2290], [1742, 2262], [1704, 2243]], half: 9, blend: 12, rolls: (s) => wave(s, 30, 190, 0.8, 40) });
  runs.after = k.run({ name: 'the way out of Tumble Dry', path: [[1888, 2474], [1868, 2442], [1835, 2408], [1777, 2347], [1722, 2291], [1668, 2240], [1618, 2198]], half: 8, blend: 14, calm: 30, rolls: (s) => wave(s, 70, 250, 1, 45) });
  // From The Lint Trap down to the forest road of the Linen Closet.
  k.run({ name: 'the way to the forest road', path: [[1420, 1580], [1365, 1572], [1290, 1566], [1215, 1552], [1146, 1526]], half: 5, blend: 9, rolls: (s) => wave(s, 60, 240, 0.7, 30) });
  // Off the run from Clothesline, back to its foot.
  k.run({ name: 'the way to Clothesline', path: [[2200, 2548], [2110, 2568], [2010, 2574], [1962, 2570]], half: 6, blend: 10 });
  // From the fire escape of Lost Property to both ends of town.
  runs.out = k.run({ name: 'the way out of Lost Property', path: [[1345, 2528], [1288, 2508], [1232, 2448], [1185, 2340], [1120, 2200], [1060, 2090], [1000, 2046]], half: 6, blend: 10, rolls: (s) => wave(s, 60, 420, 0.8, 30) });
  k.run({ name: 'the way to the park road', path: [[1300, 2528], [1180, 2560], [1040, 2580], [890, 2590]], half: 5, blend: 9, rolls: (s) => wave(s, 60, 360, 0.7, 30) });

  runs.past = k.run({
    name: 'the run past Delicates', half: 13, blend: 16, calm: 30, bank: 0.4,
    path: [[2322, 1992], [2240, 1860], [2144, 1757], [1931, 1744], [1816, 1752], [1642, 1835], [1449, 1910], [1330, 1928], [1217, 1935], [1100, 1932], [1010, 1932]],
    rolls: (s) => wave(s, 30, 230, 1, 50) + wave(s, 600, 850, 1.6, 62) + wave(s, 1130, 1400, 1, 45),
  });
  // Three pitches and two places to float: nowhere flat, nowhere dull.
  runs.shirt = k.run({
    name: 'Pressed Shirt', half: 16, blend: 20, calm: 34, bank: 0.5,
    path: [[3012, 2178], [2859, 2156], [2627, 2112], [2472, 2057], [2318, 2018], [2125, 2018], [1931, 2067], [1738, 2115], [1545, 2144], [1333, 2105], [1120, 2057], [946, 2038]],
    rolls: (s) => wave(s, 60, 500, 2.4, 110) + wave(s, 1900, 2080, 0.8, 36),
  });
  runs.iron = k.run({
    name: 'the run from Clothesline', half: 14, blend: 18, calm: 34, bank: 0.4,
    path: [[3034, 2826], [2801, 2735], [2588, 2632], [2434, 2556], [2330, 2532], [2262, 2540], [2205, 2546], [2150, 2538]],
    rolls: (s) => wave(s, 260, 500, 1.8, 80) + wave(s, 560, 760, 1, 50),
  });
  return runs;
}

/** The Fold: a steep pitch, a gentle one, and then the run drops away to 28 degrees. */
export function shapeFold(k) {
  return k.line({
    name: 'The Fold', x: 2165, z: 2015, faces: 256.5, half: 20, blend: 30,
    draw: (p) => p.line(8, -21).arc(-26, 120).line(66).arc(-11, 70).line(46).mark('knuckle').arc(-28, 26).mark('pitch').line(118).arc(-19, 120).line(60),
  });
}
