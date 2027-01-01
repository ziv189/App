// The edge of the lake, where the mountain runs out onto the salt: 58. Skim (p.43, p.63), Pay Grades, The Boiler, and the
// lanes that bring you down here from the Sock Drawer.

import { drawProfile } from '../../profile.js';
import { heap, humps, lay, narrows, road, slab, smooth, table } from './dry-ground.js';

const o = { y: 0, slope: 0 };
const steps = (list) => (s) => {
  let i = 0;
  while (i < list.length - 2 && s > list[i + 1][0]) i++;
  const [[a, u], [b, v]] = [list[i], list[i + 1]];
  return u + (v - u) * Math.min(1, Math.max(0, (s - a) / (b - a)));
};

// ------------------------------------------------------------------------------------------------- Skim

/** 28 m from the last step of Overtime to the dam, 90 m from end to end. Half sizes. */
export const POND = { x: 4500, z: 2345, half: 14, long: 45, up: 2084.6 };
/** The last step of Overtime, from where you come straight down onto the water. */
export const STEP = { x: 4410, z: 2351, faces: 96 };
// Another way in: down the side of Overtime, round the corner, and along the water.
export const RUNIN = [[4352, 2211], [4376, 2213], [4400, 2216], [4432, 2222], [4462, 2236], [4483, 2256], [4494, 2280], [4500, 2302]];
/** Over the dam, as wide as the pond, and then the road down to the station. */
export const AFTER = [[4509, 2352], [4538, 2359], [4568, 2370], [4610, 2394], [4680, 2442], [4770, 2512], [4850, 2592], [4915, 2668], [4965, 2735], [5030, 2762]];
/** The old siding: level over the dam, and then down its far side with the ground. */
export const SIDING = [[4515.5, 2342, 0.12], [4519, 2342.2, 0.3], [4530, 2343, 0.35], [4542, 2345, 0.35], [4554, 2349, 0.35], [4564, 2354, 0.35], [4569, 2357, 0.3]];

function skim(k) {
  const away = (s, t) => Math.hypot(s / POND.long, t / POND.half);
  k.field({
    name: 'Skim', x: POND.x, z: POND.z, faces: 0, long: 164, wide: 56,
    // The water lies a hand deeper than its shore.
    raise: (s, t, y) => y + 0.14 * smooth((away(s, t) - 1) / 0.34) * smooth((1.9 - away(s, t)) / 0.5),
    made: (s, t) => (away(s, t) < 1 ? 'brine' : away(s, t) < 1.7 ? 'salt' : null),
  });
  road({ name: 'the sand run-in', path: RUNIN, half: 6 });
  // The far bank is a dam. The dock is a way up onto it, and the old siding goes over its edge.
  slab(k, { name: 'the salt dock', x: 4516.5, z: 2373, faces: 92, half: 3.5, wall: 0.1, made: 'wood', draw: (pen) => pen.arc(7, 20).line(3.5).arc(0, 20).mark('dock').line(5) });
  k.rail({ name: 'the siding', kind: 'flat', soft: true, points: SIDING });
  k.wire({ points: SIDING.map(([x, z, h]) => [x - 0.2, z + 1.44, h]), thick: 0.05 });
  for (const z of [2396, 2410]) k.block({ name: 'a wagon on the siding', x: 4527, z, faces: 0, long: 11, wide: 3, high: 3.2, made: 'tin' });
  // The dam is made of what they took out of the pond, so you keep what you have when you come off the water.
  road({ name: 'from the pond to the station', path: AFTER, half: narrows(27, 7, 62, 150), rolls: humps([[142, 0.7, 20], [162, 0.7, 20], [362, 0.5], [376, 0.5], [390, 0.5], [532, 0.5]]) });
  road({ name: 'round the end of the dam', path: [[4504, 2398], [4512, 2424], [4540, 2440], [4590, 2434], [4650, 2432], [4690, 2450]], half: 7 });
  table(k, { x: 4752, z: 2497, faces: 127, half: 3.5, lip: 14 });
  table(k, { x: 4886, z: 2633, faces: 139, half: 3, lip: 14 });
}

// ------------------------------------------------------------------------------------------- Pay Grades

/** Twelve steps of pans. The side rows are shifted, so that the three of them never step down together. */
export const PANS = { x: 4352, z: 3010, count: 12, long: 13, down: 2.1, top: 2103.2, half: 22, row: 7.5, shift: 4.4 };
const FLOW = [[0, 2104.3], [14, 2102.2], [166, 2077], [178, 2076.4], [184, 2075.6], [212, 2069.6], [226, 2068], [262, 2065.4], [300, 2062]];

// One pan from the side: it leans a little, ends in a low rim, and falls to the next one.
const pan = drawProfile(0, 0, -4.5).line(9.6).arc(2, 5).line(0.25).arc(-31, 0.9).lineToHeight(-1.737).arc(-4.5, 2.6).done();

function row(s, shift) {
  const at = s - shift;
  const i = Math.floor(at / PANS.long);
  if (i < 0) return 0;
  if (i >= PANS.count) return -PANS.down * PANS.count;
  pan.at(((at - i * PANS.long) / PANS.long) * pan.endS, o);
  return -PANS.down * i + o.y;
}

function payGrades(k) {
  const long = PANS.count * PANS.long + 26;
  const { shift } = PANS;
  const mix = (a, b, u) => a + (b - a) * smooth(u);
  const high = (s, t) => {
    const middle = row(s, 0);
    const u = (Math.abs(t) - PANS.row) / 5.5 + 0.5;
    return u <= 0 ? middle : mix(middle, row(s, t < 0 ? shift : 2 * shift), u);
  };
  k.field({
    name: 'Pay Grades', x: PANS.x + long / 2 - 8, z: PANS.z, faces: 90, long, wide: 2 * PANS.half + 8, size: 0.8,
    raise(s, t, y) {
      const on = s + long / 2 - 8;
      const w = smooth((PANS.half + 4 - Math.abs(t)) / 4) * smooth((on + 8) / 7) * smooth((long - 8 - on) / 9);
      return y + Math.max(0, PANS.top - 2260 + high(on, t) - y) * w;
    },
    made: (s, t) => (Math.abs(t) < PANS.half + 2 ? 'salt' : null),
  });
  // Boards between the rows. You can roll onto each of them, and they are low enough to cross.
  for (const [i, side] of [[1, -1], [3, 1], [5, -1], [7, 1], [9, -1]]) {
    const x = PANS.x + i * PANS.long + (side < 0 ? 0 : 1);
    k.rail({ name: 'a rim', kind: 'log', points: [[x + 1.2, 0.12], [x + 3, 0.25], [x + 10, 0.26]].map(([X, h]) => [X, PANS.z + side * (PANS.row - 0.9), h]) });
  }
}

// ------------------------------------------------------------------------------------------- The Boiler

export const BOILER = { from: 4523, to: 4553, z: 3010, r: 4, high: 3.6, floor: 1.6 };

function boiler(k) {
  const { r, high, floor } = BOILER;
  const wall = r * Math.sin((80 * Math.PI) / 180) + (high - r * (1 - Math.cos((80 * Math.PI) / 180))) / Math.tan((80 * Math.PI) / 180);
  const edge = floor / 2 + wall + 0.6;
  k.sweep({
    name: 'The Boiler', path: [[BOILER.from, BOILER.z], [BOILER.to, BOILER.z]], step: 1, from: -(edge + high / Math.tan((34 * Math.PI) / 180)),
    // It lies half buried at its upper end, so nobody runs into it.
    scale: (s) => smooth(s / 10),
    made: (s, t) => (Math.abs(t) < edge ? 'steel' : 'salt'),
    inside: (marks, t) => t > marks.left.s && t < marks.right.s,
    section(pen) {
      pen.lineToHeight(high, 34).line(0.6, 0).mark('left').lineToHeight(r * (1 - Math.cos((80 * Math.PI) / 180)), -80).arc(0, r).line(floor).arc(80, r).lineToHeight(high);
      return pen.mark('right').line(0.6, 0).lineToHeight(0, -34);
    },
  });
}

/** Out of the boiler and into town. */
const ROAD = [[4508, 3010], [4560, 3010], [4640, 3012], [4720, 3008], [4790, 2998], [4850, 2976], [4905, 2950], [4940, 2941]];
/** From the other thread of the Sock Drawer, past the mouth of the tunnel. */
const TUNNEL = [[4375, 2712], [4440, 2752], [4520, 2798], [4610, 2843], [4700, 2893], [4765, 2942], [4835, 2976], [4895, 2955], [4935, 2942]];
/** And along the hillside to the first pan. */
const TRAVERSE = [[4262, 2686], [4296, 2724], [4312, 2790], [4316, 2860], [4314, 2930], [4322, 2982], [4346, 3008], [4362, 3010]];

export function shape(k) {
  lay({ name: 'the dam', path: [[4506, 2296], [4506, 2402]], high: () => POND.up, half: 27, blend: 38 });
  lay({ name: 'the sand run-in', path: RUNIN, high: steps([[0, 2121.5], [62, 2109.5], [122, 2096.5], [184, 2085.3], [192, 2084.6]]), half: 7, blend: 20, ends: 12 });
  lay({ name: 'under Pay Grades', path: [[4340, PANS.z], [4640, PANS.z]], high: steps(FLOW), half: 25, blend: 24, ends: 20 });
  k.run({ name: 'the crust', path: TRAVERSE, half: 7, blend: 14, calm: 35, groomed: false });
  k.run({ name: 'the tunnel lane', path: TUNNEL.slice(0, 5), half: 8, blend: 14, calm: 35, rolls: humps([[95, 1.2, 30], [150, 1.2, 30], [205, 1.1, 30], [300, 0.8, 30]]), groomed: false });
}

export function build(k) {
  skim(k);
  payGrades(k);
  boiler(k);
  road({ name: 'the crust', path: TRAVERSE, half: 7, rolls: humps([[120, 0.6, 16], [136, 0.6, 16], [230, 0.6, 16]]) });
  road({ name: 'the tunnel lane', path: TUNNEL, half: 8 });
  road({ name: 'both sides of the boiler', path: [[4500, 3010], [4592, 3011]], half: 21 });
  road({ name: 'from the boiler into town', path: ROAD, half: 7, rolls: humps([[200, 0.5], [214, 0.5], [320, 0.5], [334, 0.5]]) });
  table(k, { x: 4628, z: 3012, faces: 91, half: 3.5, lip: 15, top: 5 });
  table(k, { x: 4748, z: 2934, faces: 130, half: 3, lip: 14 });
  // The roof of the tunnel: ride out on top of it and jump down onto the track.
  road({ name: 'over the tunnel', path: [[4336, 2757], [4366, 2766], [4391, 2769.4], [4430, 2775], [4484, 2779]], half: 6 });
  heap({ name: 'the roof of the tunnel', path: [[4366, 2766, 42.5], [4378, 2767.6, 41], [4391, 2769.4, 40.2]], half: 3.5, step: 2 });
}
