// Station Street: the great staircase below the square, the boarding house, and the laundry by the river.

import { block, heap, kicker, lamp, rail, sign, solid, start, steps } from './hollis-kit.js';
import { LAUNDRY, ROOFS, STATION } from './hollis-streets.js';

export function build(k) {
  banister(k);
  roofs(k);
  chute(k);
}

const SQUARE = 1931.85; // the top step
const FLIGHT = 18; // steps of 15 cm, 40 cm deep: a staircase people were meant to come down slowly
const DOWN = FLIGHT * 0.15;
const LONG = FLIGHT * 0.4;

/** The salt company's present to the town: three flights from the station to the main road, and one handrail for all of it. */
function banister(k) {
  const a = STATION;
  const s0 = 248;
  // Snow lies on the landings the way a sweeper leaves it: steep at first, then level. That is what you come down on.
  solid(k, a, s0 - 7, 0, SQUARE + 0.2, {
    name: 'The Banister', half: 6.2, wall: 0.3, made: 'slab', calm: 0.05,
    draw(p) {
      p.line(7, -1.6);
      for (let i = 0; i < 2; i++) steps(p, FLIGHT, 0.15, 0.4).line(0.5, -6).line(5, -14).lineTo(8.5 + (i + 1) * (LONG + 10), -1);
      return steps(p, FLIGHT, 0.15, 0.4).line(0.8, -6).line(7, -12);
    },
  });
  const land = 1.35; // how far a landing falls
  const foot = (i) => s0 + i * (LONG + 10); // the top of flight i
  const high = (i) => SQUARE - i * (DOWN + land);
  const line = (up) => {
    const points = [[s0 - 2.6, high(0) + up]];
    for (let i = 0; i < 3; i++) points.push([foot(i), high(i) + up], [foot(i) + LONG, high(i) - DOWN + up]);
    points.push([s0 + 54.5, high(2) - DOWN - 1.5 + up * 0.6]);
    return points;
  };
  kicker(k, a, s0 - 3.5, 0, { up: 0.56, steep: 15, half: 1, made: 'hardpack' });
  rail(k, a, 'The Banister', 'round', line(0.68).map(([s, y]) => [s, 0, y]), { sea: true });
  // To the right of it somebody has put a shovel of snow on the top step of every flight, and that is enough to clear it.
  for (let i = 0; i < 3; i++) kicker(k, a, foot(i) - 0.1, 2.9, { up: 0.34, steep: 13, half: 1.3, made: 'hardpack', name: 'a shovel of snow' });
  // Stone ledges on both sides. They bend where the stairs do.
  for (const t of [-5.6, 5.6]) {
    for (let i = 0; i < 3; i++) {
      block(k, a, foot(i) + LONG / 2, t, { name: 'ledge', long: LONG, wide: 0.9, top: high(i) - DOWN / 2 + 0.5, tilt: 20.56, made: 'concrete' });
      if (i < 2) block(k, a, foot(i) + LONG + 5, t, { name: 'ledge', long: 10, wide: 0.9, top: high(i) - DOWN - land / 2 + 0.5, tilt: 7.69, made: 'concrete' });
    }
    kicker(k, a, s0 + 0.05, t, { up: 0.74, steep: 15, half: 0.7, name: 'the way onto the ledge' });
    const x = t - Math.sign(t) * 0.4;
    rail(k, a, 'the long ledge', 'edge', line(0.52).slice(1, -1).map(([s, y]) => [s, x, y]), { sea: true });
  }
  for (const s of [s0 - 4, foot(1) - 4, foot(2) - 4, s0 + 52]) for (const t of [-12.5, 12.5]) lamp(k, a, s, t);
  const p = a.at(s0 + 20, 0);
  k.extra({ key: 'banister', name: 'The Banister', x: p.x, z: p.z, text: 'Three flights, one handrail, 60 m. Please hold on to it.' });
  sign(k, a, s0 - 50, -8, 'The Banister');
  start(k, 'banister', a, s0 - 56, 0, { speed: 11, end: 115, lines: [
    'The whole handrail. Six bends and 11 m of drop, and nobody has done it twice in a row.',
    'On the right, jump one flight at a time. The snow on the landings slopes for a reason.',
    'The stone ledges outside go all the way down, and you can step off any time.',
    'Beside the stairs the hill makes three good rollers.',
  ] });
}

/** 2. Boarding House Roofs: 2.5 m, 3 m and 4 m, and the last one ends in what the plow left. */
function roofs(k) {
  const a = ROOFS;
  solid(k, a, -7, 0, 1917.05, { name: 'the bank behind the house', half: 5.2, wall: 3.5, calm: 0.3, draw: (p) => p.line(1, 1).arc(14, 10).lineToHeight(1.55).arc(-3, 8).lineTo(12.3) });
  const part = (s0, s1, back, tilt, made) => block(k, a, (s0 + s1) / 2, 0, { name: 'tin roof', long: s1 - s0, wide: 10, top: back - ((s1 - s0) / 2) * Math.tan((tilt * Math.PI) / 180), tilt, made });
  // Last night's snow lies on the lower two and takes the worst out of it. The last 3 m have slid off already.
  const roof = (s0, s1, back, tilt) => {
    // What has slid off it lies along both of its sides, up to the edge: you can step off there, and on again.
    const foot = s0 > 3 ? [] : [[-6, back - 1.7]]; // the first one begins on the street
    heap(k, a, 0, [...foot, [s0, back - 0.03], [s1, back - 0.03 - (s1 - s0) * Math.tan((tilt * Math.PI) / 180)]], { name: 'snow beside the roof', half: 5, round: 1.8, fall: 0.74, high: 5, made: 'hardpack', straight: true });
    part(s0, s1, back, tilt, 'tin');
    if (s0 > 3) part(s0, s1 - 3, back, tilt, 'slab');
  };
  roof(3, 13, 1918.6, 5); // ends at 1917.7
  roof(13, 26, 1915.2, 9.5); // 2.5 m lower, ends at 1913.1
  roof(26, 40, 1910, 10); // 3 m lower, ends at 1907.6
  solid(k, a, 41.5, 0, 1905.9, { name: 'the plowed bank', half: 10, wall: 4, made: 'powder', draw: (p) => p.line(1, -12).arc(-23, 9).lineToHeight(-3.9).arc(-2, 16).line(8) });
  // One gutter runs down the left side of all three, by way of two downpipes that were never meant for this.
  rail(k, a, 'the gutter', 'round', [[11, 1917.96], [13, 1917.83], [17, 1914.66], [26, 1913.14], [30.5, 1909.32], [40, 1907.65]].map(([s, y]) => [s, -4.5, y]), { sea: true });
  // Chimneys, out of the way.
  for (const [s, y] of [[13.9, 1915], [26.9, 1909.8]]) block(k, a, s, 4.3, { name: 'chimney', long: 1, wide: 1, top: y + 1.7, made: 'concrete' });
  const p = a.at(0, 7);
  lamp(k, a, -6, -12);
  lamp(k, a, 44, 17);
  k.sign({ x: p.x, z: p.z, faces: 48, text: 'Boarding House Roofs', number: 2 });
  start(k, 'roofs', a, -17, 0, { speed: 7.5, end: 75, lines: [
    'Off one roof, onto the next. Every landing is also a takeoff.',
    'The gutter on the left goes all the way down, downpipes and all. 32 m, and it holds.',
    'The street on the right is as steep as the roofs and a lot softer. You can still step onto the last one.',
    'Spring is when the snow slides off with you on it.',
  ] });
}

const FLOOR = 1904.5;

/** 8. Laundry Chute: in through the loading door, 40 m through the dark, out onto the dock. */
function chute(k) {
  const a = LAUNDRY;
  solid(k, a, 28.3, 0, 1901.25, { name: 'the loading ramp', half: 3.4, wall: 1.6, made: 'hardpack', draw: (p) => p.arc(15, 14).lineToHeight(FLOOR - 1901.25 - 0.26).arc(0, 10).lineTo(19.5) });
  block(k, a, 53, 0, { name: 'the laundry', long: 13, wide: 13, top: FLOOR, made: 'wood' });
  for (const t of [-5, 5]) block(k, a, 53, t, { name: 'the laundry', long: 13, wide: 3.6, top: 1909.5, made: 'tin' });
  const over = a.at(53, 0);
  k.box({ x: over.x, z: over.z, faces: a.faces, long: 13, wide: 13.6, high: 0.5, on: 4.4, tone: 'roof' });
  const slope = -4.3;
  const bed = (s) => FLOOR - 0.02 + Math.tan((slope * Math.PI) / 180) * (s - 59);
  // Inside, both walls lean in like a funnel, so that everybody finds the hole in the dark.
  const c = a.at(53.05, 0);
  k.field({
    name: 'the funnel', x: c.x, z: c.z, faces: a.faces, long: 12.7, wide: 6.3, size: 0.45, made: (s, t) => (Math.abs(t) > 0.75 ? 'wood' : null),
    raise(s, t, y) {
      const foot = 3.15 - 2.4 * Math.min(1, (s + 6.35) / 12.7); // where the wall begins, to either side
      const d = Math.abs(t) - foot;
      const wall = d <= 0 ? 0 : d < 1.06 ? 1.1 - Math.sqrt(1.21 - d * d) : Math.min(1.2, 0.81 + (d - 1.06) * 3.7);
      return Math.max(y, wall > 0 ? FLOOR - 2260 + Math.min(0, 5.95 - s) * 0.075 + wall : y);
    },
  });
  // Wash that fell off the ramp, in case you do too.
  for (const t of [-3.9, 3.9]) for (const s of [62.5, 68]) { const p = a.at(s, t); k.lump({ name: 'a heap of washing', x: p.x, z: p.z, faces: a.faces, long: 4, wide: 3.4, high: 2.1, kind: 'dome', made: 'powder' }); }
  solid(k, a, 59, 0, FLOOR - 0.02, { name: 'Laundry Chute', half: 2.25, wall: 0.1, made: 'ice', draw: (p) => p.line(40, slope) });
  const from = a.at(59.4, 0);
  const to = a.at(98.6, 0);
  k.sweep({
    name: 'the sides of the chute', path: [[from.x, from.z], [to.x, to.z]], step: 2, from: -2.16, made: 'ice',
    section: (p) => p.drop(-1.2).line(0.25, 0).lineToHeight(0.815, -75).arc(0, 1.1).line(1.5).arc(75, 1.1).lineToHeight(1.2).line(0.25, 0),
  });
  // The roof over it, board by board. You only see it. It is dark in there.
  for (let s = 61.5; s < 97; s += 5) {
    const p = a.at(s, 0);
    k.box({ x: p.x, z: p.z, faces: a.faces, long: 4.9, wide: 5, high: 0.15, on: 3.1, lean: 0, tone: 'wood' });
    for (const t of [-2.4, 2.4]) { const q = a.at(s, t); k.box({ x: q.x, z: q.z, faces: a.faces, long: 4.9, wide: 0.12, high: bed(s) + 3.1 - k.sea(q.x, q.z), tone: 'wood' }); }
  }
  // The dock, and the last rail.
  block(k, a, 114, 0, { name: 'the dock', long: 30, wide: 13, top: 1901, made: 'wood' });
  rail(k, a, 'the last rail', 'round', [[97.6, 0.45, bed(97.6) + 0.1], [99, 0.45, bed(99) + 0.25], [107, 0.45, 1901.95], [111, 0.45, 1901.25]], { sea: true });
  for (const t of [-6, 6]) for (const s of [102, 124]) lamp(k, a, s, t);
  // Bales of sheets that never got on the boat. Something to jump on the way to the river.
  for (const [s, t] of [[121, -3.2], [142, 2], [164, -3]]) {
    solid(k, a, s - 3.4, t, k.sea(a.at(s - 3.4, t).x, a.at(s - 3.4, t).z), { name: 'bale', half: 1.5, draw: (p) => p.arc(17, 11.5) });
    block(k, a, s + 0.9, t, { name: 'bale', long: 1.8, wide: 3, high: 0.5, on: 0, made: 'hardpack' });
  }
  // The jetty, and a bank of snow in front of the water, because the sheets were not the only thing that went in.
  block(k, a, 262, 0, { name: 'the jetty', long: 16, wide: 7, high: 0.5, made: 'wood' });
  solid(k, a, 251.5, 0, k.sea(a.at(255, 0).x, a.at(255, 0).z) + 0.02, { name: 'the way onto the jetty', half: 3.2, draw: (p) => p.line(3, 1) });
  kicker(k, a, 255, 2, { up: 0.3, half: 0.7 });
  rail(k, a, 'the mooring rail', 'round', [[255.8, 2, 0.42], [268, 2, 0.42]]);
  const edge = a.at(276, 0);
  k.lump({ name: 'the bank before the river', x: edge.x, z: edge.z, faces: a.faces, long: 5, wide: 11, high: 1.9, kind: 'hill', made: 'powder' });
  sign(k, a, 24, -5, 'Laundry Chute', 8);
  start(k, 'chute', a, 4, 0, { speed: 11, end: 125, lines: [
    'Up the ramp, through the laundry, down the chute in the dark. Left side for the dock.',
    'Right side for the last rail. You will not see it coming.',
    'Or carve up the walls all the way down, and keep your head low.',
    'Then over the bales. The river is at the end and it is not frozen.',
  ] });
}
