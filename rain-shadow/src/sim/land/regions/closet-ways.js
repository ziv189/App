// How one place in the forest leads to the next, and the forest road out of it. So many people have come this way that
// every lane has become a shallow rut: it steers you round its bends, and you can look at the next thing instead.

import { curve } from '../frames.js';
import { mapX, mapZ } from '../map.js';
import { bareSea, lane, pillow, strip } from './closet-tools.js';
import { packed } from './packed.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** path, how deep the rut is, how far the trees keep off, and what lies on it: [what, meters along it, how far to the right]. */
const WAYS = [
  // Fitted Sheet to The Duvet.
  { path: [[2000, 778], [1968, 770], [1920, 766], [1866, 766]], bits: [['roll', 60, 0], ['log', 88, 4]] },
  // Fitted Sheet to Pillow Fight.
  { path: [[2030, 790], [1995, 800], [1966, 822], [1944, 839]], bits: [['roll', 24, 0], ['roll', 46, 0], ['roll', 70, 0]] },
  // From the hem to Curtain Rod.
  { path: [[2104, 803], [2060, 812], [2024, 823], [1998, 837]], rut: 0.6, half: 9, bits: [['roll', 50, 0]] },
  // The Mattress to The Duvet, for everybody who does not want the bunks.
  { path: [[2012, 630], [1976, 652], [1946, 690], [1916, 732], [1866, 762]], bits: [['roll', 56, 0], ['stump', 92, 0], ['log', 112, 4], ['roll', 150, 0]], rut: 1.1 },
  // Bunk Beds to Long Sleeve.
  { path: [[1838, 615], [1782, 630], [1720, 641], [1660, 652], [1598, 663]], half: 7, bits: [['stump', 52, 0], ['roll', 86, 0], ['stump', 122, 0], ['log', 150, 4], ['stump', 176, 0]] },
  // The Duvet to Hospital Corners, and straight on to Long Sleeve.
  { path: [[1726, 765], [1696, 776], [1674, 798], [1660, 830], [1646, 856]], rut: 1.2, half: 11 },
  { path: [[1722, 760], [1690, 745], [1660, 719], [1630, 688], [1600, 669], [1572, 663]], bits: [['roll', 56, 0], ['roll', 92, 0]], half: 9, rut: 1 },
  // Pillow Fight to Hospital Corners.
  { path: [[1812, 861], [1760, 852], [1712, 847], [1672, 852], [1644, 862]], bits: [['stump', 62, 0], ['roll', 98, 0]] },
  // Hospital Corners to the creek, and the other way to the top of the forest road.
  { path: [[1594, 885], [1566, 901], [1543, 926], [1526, 956]], rut: 1.3, half: 11 },
  { path: [[1590, 882], [1552, 880], [1500, 898], [1450, 918], [1416, 944]], bits: [['stump', 58, 0], ['log', 92, 4], ['stump', 130, 0], ['roll', 168, 0]] },
  // Off the fallen spruce, straight down to the forest road.
  { path: [[1476, 1030], [1440, 1046], [1400, 1060], [1349, 1076]], bits: [['stump', 52, 0], ['roll', 92, 0]], half: 9 },
  // Curtain Rod to Thread Count.
  { path: [[1892, 912], [1864, 938], [1840, 982], [1822, 1036], [1796, 1070]], bits: [['roll', 50, 0], ['roll', 62, 0]], rut: 1.4 },
  // The long way round the south, from the hut and from Cold Storage, to Thread Count.
  {
    path: [[2240, 742], [2222, 800], [2184, 862], [2120, 918], [2040, 974], [1950, 1028], [1870, 1054], [1796, 1070]], half: 8,
    bits: [['roll', 60, 0], ['stump', 130, 0], ['log', 168, 4], ['stump', 214, 0], ['roll', 262, 0], ['roll', 276, 0], ['stump', 330, 0], ['stump', 372, 2], ['log', 410, -4], ['roll', 462, 0]],
  },
  { path: [[2400, 788], [2330, 822], [2230, 874], [2130, 924], [2070, 954]], half: 9, bits: [['roll', 60, 0], ['stump', 118, 0], ['roll', 190, 0], ['stump', 240, 0]] },
  // Out of Thread Count and out of the creek, onto the road.
  { path: [[1428, 1159], [1388, 1173], [1340, 1184], [1274, 1212]], bits: [['stump', 62, 0], ['roll', 110, 0]] },
];

// An old track that falls so little that only a groomer can keep it running: from Long Sleeve down to the road.
const TRACK = [[1478, 663], [1446, 666], [1421, 684], [1409, 718], [1402, 780], [1384, 870], [1358, 970], [1331, 1086]];
const TRACK_BITS = [['roll', 110, 0], ['log', 130, 4], ['roll', 184, 0], ['roll', 196, 0], ['log', 250, -4], ['stump', 310, 0], ['roll', 370, 0], ['roll', 382, 0]];
const ROAD = [[1420, 937], [1333, 1081], [1236, 1313], [1139, 1526], [1053, 1738], [985, 1931]];
// Where the road climbs away from the hill, how high it gets, and over how many meters.
const HUMPS = [[128, 3.2, 46], [452, 3.2, 46], [704, 1.9, 74]];
const ROLLERS = [[40, 4], [612, 5], [884, 4]]; // where a row of them begins, and how many
const APART = 18;
let road = null;
let track = null;

/** Where the road lies higher than the hill would have it: it climbs away slowly and then falls off. Every one is a landing. */
function rolls(s) {
  let y = 0;
  for (const [h, high, far] of HUMPS) y += high * smooth((s - h) / far) * (1 - smooth((s - h - far) / (8 + high * 6)));
  for (const [from, count] of ROLLERS) {
    const u = s - from;
    if (u > 0 && u < count * APART) y += 0.38 * (1 - Math.cos((u / APART) * Math.PI * 2));
  }
  return y;
}

export function shape(k) {
  WAYS.forEach((w, i) => k.dig({ name: `way ${i}`, path: w.path, half: 7, deep: w.rut || 0.7, flat: 0.1, up: 0.1, fade: 18 }));
  track = k.run({ name: 'the old track', path: TRACK, half: 8, blend: 10, bank: 0.9, calm: 34 });
  road = k.run({ name: 'The forest road', path: ROAD, half: 11, blend: 14, bank: 0.9, calm: 34, rolls });
}

function bit(k, on, [what, s, t]) {
  // A stump needs a hill that falls away under it. Where the lane goes across the slope there is a roller instead.
  const [a, b] = [on.point(s - 6, t), on.point(s + 1, t)];
  if (what === 'stump' && bareSea(a[0], a[1]) - bareSea(b[0], b[1]) < 1.6) what = 'roll';
  if (what === 'roll') k.lump({ name: 'a roller', ...strip(on, s, t), long: 5, wide: 4, high: 0.6, kind: 'hill', drawn: false });
  if (what === 'stump') pillow({ name: 'a stump', ...strip(on, s, t), front: 1.6, wide: 3, tilt: 8, most: 12 });
  if (what === 'log') {
    const p = (a, h) => [...on.point(a, t).slice(0, 2), h];
    packed(k, k.rail({ name: 'a log', kind: 'log', points: [p(s, 0.15), p(s + 2.5, 0.5), p(s + 9, 0.5)] }));
  }
}

// Banked bends: a lane that turns left after something fast has a wall of snow on its right. [path, from, to, how high]
const BENDS = [
  [[[1726, 765], [1696, 776], [1674, 798], [1660, 830], [1646, 856]], 14, 88, 4.4],
  [[[1594, 885], [1566, 901], [1543, 926], [1526, 956], [1508, 990]], 46, 108, 3],
  [TRACK, 12, 96, 3.8],
  [[[2060, 812], [2024, 823], [1998, 837]], 6, 56, 2],
];

function bends(k) {
  for (const [path, from, to, high] of BENDS) {
    const c = curve(path, 2);
    const points = [];
    for (let s = from; s <= to; s += 8) {
      const i = Math.min(c.count - 1, Math.round(s / c.step));
      points.push([mapX(c.x[i]), mapZ(c.z[i])]);
    }
    k.sweep({
      name: 'a banked bend', path: points, step: 2, from: 4.5, fade: 16, made: 'powder',
      section: (pen) => pen.arc(50, 6.5).lineToHeight(high).line(1.5, 0).lineToHeight(0, -36),
    });
  }
}

function forestRoad(k) {
  const at = (s, t = 0) => {
    const p = road.point(s, t);
    return { x: mapX(p.x), z: mapZ(p.z), faces: ((Math.atan2(p.fx, -p.fz) * 180) / Math.PI + 360) % 360 };
  };
  // Over every hump there is a kicker on the right half. The left half only rolls over.
  for (const [h, , far] of HUMPS) k.ramp({ name: 'the drawstring', ...at(h + far - 8, 4.5), half: 2.4, made: 'groomed', draw: (pen) => pen.arc(8, 22).mark('lip') });
  const p = (s, t, h) => { const a = at(s, t); return [a.x, a.z, h]; };
  // Rails on the side of the road: a log, a long box that goes down, flat and down again, and two logs to change between.
  k.rail({ name: 'a log', kind: 'log', points: [p(232, 5.5, 0.15), p(235, 5.5, 0.5), p(247, 5.5, 0.6)] });
  k.rail({ name: 'the zipper', kind: 'box', points: [p(552, 5, 0.15), p(555, 5, 0.6), p(562, 5, 0.55), p(569, 5, 1.05), p(577, 5, 0.5)] });
  k.rail({ name: 'a pair of laces', kind: 'log', points: [p(842, 4, 0.15), p(845, 4, 0.5), p(858, 4, 0.5)] });
  k.rail({ name: 'a pair of laces', kind: 'log', points: [p(846, 7, 0.15), p(849, 7, 0.5), p(862, 7, 0.5)] });
  // Two walls on the uphill side, high enough to ride up and turn back down.
  for (const [a, b] of [[356, 424], [972, 1036]]) {
    const path = [];
    for (let s = b; s >= a; s -= 8) path.push([at(s, -7).x, at(s, -7).z]);
    k.sweep({ name: 'the wall', path, step: 2, from: 0, fade: 14, section: (pen) => pen.arc(58, 5).lineToHeight(3.2).line(2, 0).lineToHeight(0, -42) });
  }
  // Lamps where the road bends or something stands on it.
  for (const s of [20, 226, 300, 548, 760, 1060]) k.post({ name: 'lamp', ...at(s, 12.5), high: 6, tone: 'wood' });
  k.extra({
    key: 'drawstring', name: 'The Drawstring', x: 1236, z: 1313,
    text: 'The forest road home, with thirteen rollers, three kickers and two walls, and nobody has ever had to push.',
  });
  k.start('drawstring', {
    ...at(4), speed: 6, end: 900,
    lines: ['Pump the rollers and never push once.', 'The kickers on the right, three of them, each with its own landing.', 'Up the wall on the left and back down, twice.', 'The zipper: a box that goes down, flat, and down again.'],
  });
  k.sign({ ...at(14, 13), text: 'Hollis 2 km' });
  k.sign({ ...at(1040, 13), text: 'Hollis' });
}

export function build(k) {
  for (const w of WAYS) {
    const on = lane(k, w.path, w.half || 6.5);
    for (const b of w.bits || []) bit(k, on, b);
  }
  const on = { point: (s, t = 0) => { const p = track.point(s, t); return [mapX(p.x), mapZ(p.z), (Math.atan2(p.fx, -p.fz) * 180) / Math.PI]; } };
  for (const b of TRACK_BITS) bit(k, on, b);
  // Glades where lanes part or turn: room to change your mind.
  for (const [x, z, r] of [[1572, 896, 24], [1540, 912, 20], [1574, 918, 18], [1434, 670, 22], [1678, 764, 20], [1986, 782, 20], [1818, 617, 22], [1998, 824, 15], [2024, 664, 12], [2080, 950, 16], [1792, 1073, 13], [1926, 1032, 15]]) k.clear({ x, z, r });
  bends(k);
  forestRoad(k);
}

export const parts = { WAYS, TRACK, ROAD, get road() { return road; } };
