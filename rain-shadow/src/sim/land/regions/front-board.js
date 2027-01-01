// The Ironing Board, almost flat, and Steam, the jump that goes over it.

import { pairRolls } from './front-pair.js';
import { berm, drawn, on } from './front-tools.js';

const OVER = { x: 2031, z: 2335 }; // where Steam crosses the Board
const WEST = 270;

export function shapeBoard(k, made) {
  // It follows one contour line across the hill, from the run that comes down from Clothesline to the foot of Starch.
  made.board = drawn(k, {
    name: 'The Ironing Board', half: 9, blend: 15, fit: false,
    path: [[2196, 2546], [2160, 2538], [2132, 2515], [2112, 2478], [2092, 2440], [2068, 2400], [2045, 2362], [2031, 2335], [2020, 2305], [2013, 2275], [2006, 2250]],
    draw: (p) => p.line(4, -15).arc(-13, 90).line(64).arc(-2.5, 70).mark('flat').line(290),
  });
  // What is left of the speed is enough for the way down to Pressed Shirt.
  made.pair = drawn(k, {
    name: 'Matching Pair', half: 15, blend: 18, rolls: pairRolls,
    path: [[2012, 2262], [1985, 2247], [1940, 2245], [1850, 2245], [1760, 2242], [1690, 2232], [1620, 2195], [1560, 2150]],
  });
  // Steam: in from the run above, over the Board and down a landing that is steeper than the hill.
  k.run({ name: 'the way to Steam', path: [[2372, 2538], [2310, 2486], [2250, 2400], [2205, 2350], [2160, 2335], [2120, 2335]], half: 7, blend: 14, calm: 20 });
  made.steamIn = k.line({ name: 'in to Steam', x: 2160, z: OVER.z, faces: WEST, half: 6, blend: 10, fit: false, draw: (p) => p.line(8, -18).arc(-19, 60).line(100) });
  made.steamOut = k.line({ name: 'out of Steam', x: OVER.x - 4, z: OVER.z, faces: WEST, half: 11, blend: 18, draw: (p) => p.line(1, -4).arc(-30, 9).mark('landing').line(46).arc(-17, 70).line(25).arc(-23, 60).line(36) });
}

export function buildBoard(k, made) {
  buildSteam(k, made);
  softSpot(k);
  furnish(k, made.board);
}

/** A flat wave with a round edge: the tips go over it first. */
function crease(k, board, s, t) {
  const p = on(board, s, t);
  k.ramp({ name: 'crease', x: p.x, z: p.z, faces: p.faces, half: 3.4, wall: 1.2, draw: (pen, a) => pen.arc(a + 9, 12).line(1.5).arc(a, 9).line(3).arc(a - 10, 7).line(1.2).arc(a, 12) });
}

/** Where people come up short of the landing of Steam, the snow stays soft. */
function softSpot(k) {
  k.field({ name: 'soft snow', x: OVER.x + 3, z: OVER.z, faces: WEST, long: 19, wide: 17, made: 'powder', raise: (s, t, y) => y + 0.03 });
}

/** What the locals got bored with. Always on one half only, so the other one stays flat and fast. */
function furnish(k, board) {
  for (const [s, t] of [[112, -4.6], [168, 4.6], [196, -4.6], [318, 4.4]]) crease(k, board, s, t);
  for (const [s, t, long] of [[138, 4.8, 6], [222, -4.8, 10]]) {
    const a = on(board, s, t);
    const b = on(board, s + long, t);
    k.rail({ name: 'sleeve', kind: 'box', points: [[a.x, a.z, 0.14], [b.x, b.z, 0.32]] });
  }
  // Under its left edge there is a way through the trees, for whoever drops off.
  k.clear({ path: [[2078, 2424], [2030, 2412], [1950, 2408], [1862, 2424], [1815, 2444], [1770, 2472]], half: 13 });
  // The bend before it is banked. You need all the speed you have.
  const bend = [116, 106, 96, 86, 76, 66, 56, 46, 36].map((s) => on(board, s)).map((p) => [p.x, p.z]);
  berm(k, { path: bend, from: 4.5, high: 3.2, fade: 14 });
  const sign = on(board, 76, 11);
  k.sign({ x: sign.x, z: sign.z, faces: 180, number: 11, text: 'The Ironing Board' });
  const p = on(board, 40, 1);
  k.start('ironing', {
    x: p.x, z: p.z, faces: p.faces, speed: 12, end: 300,
    lines: [
      'Arrive at 50 km/h, crouch, and reach the far end without a push.',
      'Butter over all four creases.',
      'Slide both sleeves, the short one and the long one.',
      'Bored? Drop off the left edge after the long sleeve. There is a way through the trees below.',
      'Look up now and then. Somebody may be coming over.',
    ],
  });
}

/** A flat lip, because the hill does the rest: 26 m across and 6 m down, and the Board is in between. */
function buildSteam(k, made) {
  const x = OVER.x + 41;
  made.steam = k.ramp({ name: 'Steam', x, z: OVER.z, faces: WEST, half: (s) => 5 - s * 0.05, wall: 0.5, made: 'salted', draw: (p, a) => p.arc(a + 1, 60).arc(5, 62).mark('lip') });
  const lip = x - made.steam.long + 0.2;
  k.dye({ points: [[lip, OVER.z - 3.6], [lip, OVER.z + 3.6]] });
  k.dye({ points: [[OVER.x - 13, OVER.z - 9], [OVER.x - 13, OVER.z + 9]] });
  const LINES = [
    'Two pushes, then let it run: 75 km/h at the lip, two seconds in the air.',
    'Slower lands on the Board itself. It is flat, so bend your knees.',
    'Faster is fine. The landing is 50 meters long.',
    'Grab something while they look up.',
  ];
  k.extra({ key: 'steam', name: 'Steam', x: 2050, z: OVER.z, text: 'A jump right over The Ironing Board. The people poling along below look up.', lines: LINES });
  k.sign({ x: 2166, z: OVER.z - 9, faces: 90, text: 'Steam' });
  k.start('steam', { x: 2150, z: OVER.z, faces: WEST, speed: 10, end: 110, lines: LINES });
}
