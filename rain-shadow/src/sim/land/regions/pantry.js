// The Pantry: the open face above Salt Lick Park, from the crest down to Button Shack, and the trees around it. Nobody
// grooms here. What there is was made by the wind, by a fallen tree or by three friends with two shovels, and every
// landing looks at the next thing. Three ways down, and all of them end at the top of a line in the park.
//
//   north    Crust, Icing, Meringue, Gravy Boat     -> Button Shack, The Spill, the long table, or the small line
//   middle   Long Spoon, Three Eggs, Breadcrumbs    -> the long table, then any line in the south
//   south    Cold Cuts, Rolling Pin                 -> Last Call with all your speed, or Flambé with less
//   and far north, in the forest, Kindling          -> Pinch
//
// People come down here at 30 and at 110 km/h. So the lips of the open face are long and low: they throw you up by how
// fast you are, never off your line, and the snow behind them falls away far enough for both. Only Long Spoon is a real
// steep kicker, and there the ground takes your speed first.

import { head, lip, mix, poles, smooth, walk, wall } from './bits.js';

export const name = 'park';

const WEST = 270;

// ---------------------------------------------------------------------------------------- the middle line

/** A scoop under the ridge with a level floor, a run-in, a bench somebody has dug, the kicker, and a long steep landing. */
const SPOON = { x: 2822, z: 3300, faces: WEST, from: 146 };
const EGGS = { x: 2635, z: 3307, faces: 274, from: 57 };
const CRUMBS = [[2520, 3324], [2470, 3336], [2420, 3358], [2370, 3380], [2320, 3402], [2272, 3434], [2236, 3474], [2206, 3510], [2176, 3530]];

// ----------------------------------------------------------------------------------------- the north line

const ICING = { x: 2792, z: 3092, faces: 272 };
/** Before its last bend a second mouth opens to the right, straight into the two lines north of the lift. */
const MOUTH = [[2240, 3141], [2204, 3155], [2164, 3167], [2124, 3177]];
const BOAT = [[2452, 3096], [2412, 3088], [2370, 3104], [2330, 3134], [2290, 3146], [2250, 3140], [2218, 3158], [2196, 3190], [2184, 3226], [2168, 3262], [2150, 3296]];

// ----------------------------------------------------------------------------------------- the south line

/** Left of the rib a second lane leads to the top of the one gap that can't be too fast for you. */
const LATE = [[2545, 3628], [2500, 3652], [2456, 3680], [2412, 3708], [2366, 3732], [2330, 3740]];
const PIN = [[2590, 3596], [2545, 3606], [2500, 3622], [2455, 3634], [2410, 3646]];

// ------------------------------------------------------------------------------------------ the far north

const KINDLING = [[2130, 2812], [2075, 2826], [2020, 2846], [1965, 2872], [1910, 2902], [1860, 2938], [1815, 2976], [1790, 3008]];

export function shape(k) {
  k.line({
    name: 'under Long Spoon', ...k.from(SPOON.x, SPOON.z, WEST, -SPOON.from), faces: WEST, half: 13, blend: 30, groomed: false,
    draw: (p) => p.line(4, -18).arc(-37, 26).line(22).arc(-3, 30).line(34).arc(-22, 30).line(34).arc(-4, 26).line(18).arc(-20, 14).line(3).arc(-37, 30).line(96).arc(-22, 80).line(34),
  });
  k.line({
    name: 'under Three Eggs', ...k.from(EGGS.x, EGGS.z, EGGS.faces, -EGGS.from), faces: EGGS.faces, half: 20, blend: 30, groomed: false,
    draw: (p) => p.line(14, -23).arc(-17, 60).line(40).arc(-34, 26).line(84).arc(-18, 90).line(30),
  });
  // Into the road along the park there is a cutting, or the last lip would end in a fall onto it.
  k.run({ name: 'the last crumbs', path: CRUMBS.slice(4), half: 13, blend: 22, calm: 40, even: 0.6, groomed: false });
  k.dig({ name: 'Gravy Boat', path: BOAT, half: 12, deep: (s, long) => 4.4 * smooth(s / 60) * smooth((long - s) / 130), up: 0.9, flat: 0.16, fade: 26 });
  k.run({ name: 'the other mouth of Gravy Boat', path: MOUTH, half: 10, blend: 16, calm: 50, even: 1, groomed: false });
}

export function build(k) {
  crust(k);
  icing(k);
  meringue(k);
  boat(k);
  spoon(k);
  eggs(k);
  crumbs(k);
  cuts(k);
  pin(k);
  kindling(k);
}

/** A lip on the open face. */
const edge = (k, name, x, z, faces, high, up, half = 2.8) => lip(k, { name, x, z, faces, high, up, half, soft: 3.2, out: 2.4, size: 0.8 });

function crust(k) {
  k.cliff({ name: 'Crust', path: [[2976, 3050], [2968, 3080], [2966, 3110], [2970, 3140], [2976, 3170]], drop: 3, back: 15, fade: 18 });
  // Between the edge and Icing the wind has dropped a handful of everything.
  for (const [x, z, high, long] of [[2944, 3094, 0.9, 6], [2941, 3118, 0.9, 6], [2924, 3084, 1.1, 7], [2916, 3122, 1.3, 8], [2872, 3070, 1.2, 8], [2862, 3122, 1.4, 8], [2834, 3080, 1, 8], [2828, 3112, 1, 8]]) head(k, { name: 'Sprinkles', x, z, faces: 272, high, long, wide: 9 });
  edge(k, 'Sprinkles', 2893, 3098, 272, 1.1, 8, 3.2);
  k.extra({ key: 'crust', name: 'Crust', x: 2972, z: 3160, text: 'The wind has baked an edge on the top of the face. Three meters, and then everything below you is open.' });
  k.start('crust', { x: 2986, z: 3106, faces: 272, speed: 4, end: 40, lines: [
    'Just drop in, and keep the speed for Icing.',
    'Along the edge to either side. It gets lower until it is gone.',
    'A 180 off the edge, and ski the whole face backward.',
    'Over the sprinkles below it: soft heads, and one good lip in the middle.',
  ] });
  k.sign({ ...k.from(2986, 3106, 272, 4, 9), faces: 92, text: 'Crust', number: 0 });
}

function icing(k) {
  const half = 30;
  const how = (t) => smooth((t + half) / (2 * half)); // 0 on the left, 1 on the right
  lip(k, { name: 'Icing', ...ICING, half, soft: 7, up: (t) => mix(11, 6, how(t)), high: (t) => mix(3, 0.8, how(t)), out: 3.4, ragged: 0.03, size: 0.9 });
  k.extra({ key: 'icing', name: 'Icing', x: ICING.x, z: ICING.z, text: 'A wind lip 60 meters wide. On the right it is a step, on the left it throws you over two seconds into the sky. You choose where.' });
  k.start('icing', { x: 2880, z: 3100, faces: 272, speed: 10, end: 110, lines: [
    'Far right, just to feel it.',
    'The middle, a long lazy 360.',
    'Far left, all the way: two back flips with a long body.',
    'Across the top of it, and off the end.',
  ] });
  k.sign({ ...k.from(2880, 3100, 272, 5, 12), faces: 92, text: 'Icing', number: 0 });
}

const ROLLS = [[2655, 3088, 1.5, 9], [2608, 3090, 1.8, 9.5], [2558, 3092, 2.1, 10], [2504, 3096, 2.4, 11]];
/** Lips beside the heads, for whoever wants an edge and not a hill: x, z, how high, how far up. */
const PEAKS = [[2728, 3112, 1, 8.5], [2716, 3068, 1, 8.5], [2684, 3110, 1, 8], [2630, 3067, 1, 8], [2580, 3114, 1.1, 8.5], [2530, 3070, 1.1, 8.5], [2478, 3118, 1, 8]];
function meringue(k) {
  for (const [x, z, high, long] of ROLLS) k.lump({ name: 'Meringue', x, z, faces: 272, long, wide: 13, high, kind: 'hill', drawn: false });
  for (const [x, z, high, up] of PEAKS) edge(k, 'a stiff peak', x, z, 270, high, up);
  k.extra({ key: 'meringue', name: 'Meringue', x: 2580, z: 3091, text: 'Four soft heads in a row, each a bit taller, and a sharp little peak beside each of them.' });
  k.start('meringue', { x: 2716, z: 3086, faces: 270, speed: 10, end: 250, lines: [
    'Knees like springs: stay on the snow over all four.',
    'Pop on every one: 180, 180, 360, and whatever is left.',
    'Off the second, over the third.',
    'Zigzag over the stiff peaks, left, right, left, right.',
  ] });
  k.sign({ ...k.from(2716, 3086, 270, 5, 13), faces: 90, text: 'Meringue', number: 0 });
}

function boat(k) {
  k.clear({ path: [[2500, 3096], ...BOAT], half: 27 });
  k.clear({ path: MOUTH, half: 24 });
  // It pours you out past the back of the shack, onto the long table, where your speed is worth the most.
  k.clear({ path: [[2200, 3160], [2172, 3190], [2160, 3250], [2156, 3320]], half: 34 });
  // In its last bend, behind the shack, the wind has built its side up into a wall. Lean on it, or you meet the shack.
  wall(k, 'the side of the boat', [[2202, 3171], [2190, 3188], [2179, 3214], [2170, 3240], [2158, 3264]], { r: 6, steep: 58, top: 0.8, fade: 12, step: 2.5, made: 'slab' });
  // Who doesn't get around that bend comes down outside of it, straight at the back of the shack. A drift turns them to its front.
  wall(k, 'the drift behind the shack', [[2141, 3230], [2149, 3229], [2156, 3225], [2162, 3218], [2167, 3208]], { r: 5, steep: 50, top: 0.6, fade: 7, made: 'slab' });
  // Where it bends the outside is higher, and somebody has always gone over it.
  lip(k, { name: 'the spout', x: 2352, z: 3106, faces: 258, up: 8, high: 1.1, half: 3, soft: 2.6 });
  lip(k, { name: 'the handle', x: 2268, z: 3148, faces: 276, up: 8, high: 1, half: 3, soft: 2.6 });
  k.extra({ key: 'boat', name: 'Gravy Boat', x: 2310, z: 3140, text: 'A gully 400 meters long that pours you out behind Button Shack. Both sides are yours.' });
  k.start('boat', { x: 2470, z: 3097, faces: 268, speed: 9, end: 330, lines: [
    'Up one side and up the other, never touching the floor for long.',
    'Out over the rim where it bends, and back in further down.',
    'Before its last bend keep right, and the other mouth spits you out at the top of the small line.',
    'Straight down the middle: you leave it at 70, and that carries you along the whole long table.',
  ] });
  k.sign({ ...k.from(2470, 3097, 268, 5, 13), faces: 88, text: 'Gravy Boat', number: 0 });
}

function spoon(k) {
  lip(k, { name: 'Long Spoon', ...SPOON, half: 3.6, soft: 1.8, up: 6.4, high: 2, out: 1.1, ragged: 0.05, size: 0.5 });
  // Who doesn't want that much takes a tea spoon: two low lips at the sides of the same bench, over the same landing.
  for (const side of [-1, 1]) lip(k, { name: 'a tea spoon', ...k.from(SPOON.x, SPOON.z, WEST, 1, side * 11.5), faces: WEST, half: 2.4, soft: 1.8, up: 7, high: 0.7, out: 1.4, ragged: 0.05, size: 0.7 });
  // Soft heads on the floor of the scoop and beside the run-in.
  for (const [x, z, high, long] of [[2932, 3287, 0.9, 6], [2926, 3312, 0.9, 6], [2906, 3290, 1, 6.5], [2898, 3311, 1, 6.5], [2868, 3288, 0.9, 6.5], [2862, 3312, 0.9, 6.5]]) head(k, { name: 'a sugar lump', x, z, faces: WEST, high, long, wide: 5 });
  poles(k, SPOON, 5.8);
  k.box({ ...k.from(SPOON.x, SPOON.z, WEST, -3, 7), faces: 250, long: 0.1, wide: 0.05, high: 1.1, tone: 'wood' });
  k.clear({ path: [[2960, 3300], [2640, 3300]], half: 30 });
  k.extra({ key: 'spoon', name: 'Long Spoon', x: SPOON.x, z: SPOON.z, text: 'Three friends, two shovels, one afternoon. A small steep kicker over the steepest snow on the face: three seconds, straight down.' });
  k.start('spoon', { x: 2890, z: 3300, faces: WEST, speed: 3, end: 90, lines: [
    'Straight, arms out, and do nothing for three seconds. It is harder than it sounds.',
    'One slow back flip with a long body.',
    'As many as fit.',
    'A tea spoon first: the two low lips left and right of it.',
    'Climb a little, and come down through the scoop above it: up one side, down the other, then over.',
  ] });
  k.sign({ ...k.from(2890, 3300, WEST, 4, 10), faces: 90, text: 'Long Spoon', number: 0 });
}

function eggs(k) {
  for (const [x, z] of [[2700, 3318], [2690, 3288]]) edge(k, 'a stiff peak', x, z, 272, 0.9, 9);
  // Three of them side by side, small, large and middle, and a landing for all.
  const f = EGGS;
  for (const [t, high, up, half] of [[-13, 0.8, 9, 3], [0, 1.6, 11, 3.6], [13, 1.2, 10, 3]]) lip(k, { name: 'Three Eggs', ...k.from(f.x, f.z, f.faces, t ? 2 : 0, t), faces: f.faces, half, soft: 2.4, up, high, out: 1.8, ragged: 0.05, size: 0.6 });
  poles(k, f, 6);
  k.clear({ path: [[2720, 3300], [f.x, f.z], [2520, 3322]], half: 27 });
  for (const [s, t, tall] of [[-2, 30, 15], [6, 32, 13], [-10, 33, 14], [14, 30, 11], [0, -30, 14], [-9, -32, 12], [9, -31, 15]]) k.tree({ ...k.from(f.x, f.z, f.faces, s, t), tall });
  k.extra({ key: 'eggs', name: 'Three Eggs', x: f.x, z: f.z, text: 'Three kickers side by side between the firs, and a landing that falls away under you. Made for going over backward, more than once.' });
  k.start('eggs', { ...k.from(f.x, f.z, f.faces, -74), faces: 273, speed: 14, end: 90, lines: [
    'One over, easy.',
    'Two, sunny side up.',
    'Three. Open up, arms high, and wait for the snow.',
    'Left is small, right is a bit bigger, and the middle is the one you came for.',
  ] });
  k.sign({ ...k.from(f.x, f.z, f.faces, -70, 13), faces: 93, text: 'Three Eggs', number: 0 });
}

/** Lips between the trees, one on your way and one beside it: meters along, to the right, how high, how far up. */
const NINE = [[36, 0, 1, 9], [58, 9, 0.9, 8], [92, 1, 1.1, 9.5], [112, -9, 0.9, 8], [148, -1, 1, 9], [168, 9, 1, 8.5], [206, 0, 1.2, 10], [232, -8, 0.9, 8], [262, 1, 1, 8.5]];
function crumbs(k) {
  k.clear({ path: CRUMBS, half: 19 });
  k.clear({ path: [[2172, 3500], [2170, 3560], [2176, 3640]], half: 30 }); // where it meets the road, nobody knows yet which way to turn
  const way = walk(CRUMBS);
  NINE.forEach(([s, t, high, up]) => lip(k, { name: 'Breadcrumbs', ...way(s, t), half: 2.6, soft: 3.6, up, high, out: 2.4, size: 0.8 }));
  k.extra({ key: 'crumbs', name: 'Breadcrumbs', x: 2395, z: 3368, text: 'Nine little lips through the trees, one after the other. Follow them and you find the park.' });
  k.start('crumbs', { ...way(4, 0), speed: 8, end: 340, lines: [
    'The five in the middle, without a turn in between.',
    'Shifty left, shifty right, shifty left.',
    'From one side of the lane to the other, and take all nine.',
    'Then along the road: Flambé is straight ahead, the back stairs go right.',
  ] });
  k.sign({ ...way(9, 12), faces: 90, text: 'Breadcrumbs', number: 0 });
}

function cuts(k) {
  for (const [x, z, high, long] of [[2892, 3522, 1.1, 7], [2886, 3558, 1.3, 8], [2836, 3530, 1.2, 7.5], [2770, 3520, 1, 7], [2764, 3562, 1.2, 7.5]]) head(k, { name: 'Peppercorns', x, z, faces: 268, high, long, wide: 8 });
  edge(k, 'Peppercorns', 2840, 3562, 268, 1, 8);
  // Low on the right, high on the left: 2.5 m to 8.
  k.cliff({ name: 'Cold Cuts', path: [[2712, 3480], [2706, 3512], [2702, 3544], [2704, 3576], [2712, 3608]], drop: 8, back: 34, fade: 12, scale: (s, long) => mix(0.3, 1, smooth((s / long - 0.1) / 0.75)) });
  k.clear({ path: [[2700, 3540], [2640, 3560], [2600, 3590]], half: 34 });
  for (const [x, z, high, up] of [[2640, 3536, 1, 8], [2634, 3580, 1.1, 8.5]]) edge(k, 'a slice', x, z, 262, high, up);
  k.extra({ key: 'cuts', name: 'Cold Cuts', x: 2704, z: 3548, text: 'A rock band under the snow, 130 meters wide: as high as your hip on one side, as a house on the other. The snow below is deep.' });
  k.start('cuts', { x: 2800, z: 3540, faces: 268, speed: 6, end: 110, lines: [
    'Right side, two and a half meters, just step off.',
    'The middle, five, and sit into it.',
    'The left end, eight. Bend your knees when you touch.',
    'Not too fast: what you bring, you carry down with you.',
  ] });
  k.sign({ ...k.from(2800, 3540, 268, 5, 12), faces: 88, text: 'Cold Cuts', number: 0 });
}

function pin(k) {
  const points = PIN.map(([x, z], i) => [x, z, [0, 3, 3.4, 3.4, 0.4][i]]);
  k.ridge({ name: 'Rolling Pin', path: points, left: 27, right: 27, round: 2.4, toe: 3, made: 'slab' });
  k.clear({ path: [[2690, 3560], [2640, 3590], ...PIN, [2360, 3660], [2290, 3672], [2210, 3668]], half: 25 });
  // Beside the rib and behind it, so that there is always a reason to cross over.
  const way = walk([...PIN, [2360, 3656], [2290, 3668], [2210, 3664]]);
  for (const [s, t, high, up] of [[58, 15, 0.9, 8], [84, -15, 1, 8], [120, 15, 1, 8], [150, -14, 1.1, 8.5], [214, 7, 1.1, 9], [236, -8, 1, 8.5], [284, 0, 1.2, 9.5], [312, 11, 1, 8], [336, -9, 1, 8]]) lip(k, { name: 'a crumb of dough', ...way(s, t), half: 2.6, soft: 3.4, up, high, out: 2.4, size: 0.8 });
  k.clear({ path: LATE, half: 20 });
  const late = walk(LATE);
  for (const [s, t, high, up] of [[40, -6, 1, 8.5], [66, 7, 1.1, 9], [96, -4, 1.1, 9], [128, 6, 1, 8.5], [160, -5, 1, 9]]) lip(k, { name: 'a late crumb', ...late(s, t), half: 2.6, soft: 3.4, up, high, out: 2.4, size: 0.8 });
  k.sign({ ...late(118, 13), faces: 50, text: 'Last Call', number: 0 });
  k.sign({ x: 2300, z: 3684, faces: 85, text: 'Flambé, slowly', number: 0 });
  k.extra({ key: 'pin', name: 'Rolling Pin', x: 2500, z: 3622, text: 'A rib of blown snow right down the middle of a glade. Left of it you come to Last Call, right of it to Flambé.' });
  k.start('pin', { x: 2650, z: 3586, faces: 262, speed: 9, end: 330, lines: [
    'Cross it, and cross it again. Four times is good, six is silly.',
    'Turn a 180 over the top and take the next one backward.',
    'Straight along the crest, and off its end.',
    'Left of it with everything you have: that lane ends at the top of Last Call, where nobody can be too fast.',
    'Right of it, and brake before Flambé. From up here you are twice as fast as it wants.',
  ] });
  k.sign({ ...k.from(2650, 3586, 262, 5, 12), faces: 82, text: 'Rolling Pin', number: 0 });
}

const STICKS = [[40, 0, 1, 7], [64, 7, 0.9, 7], [92, 1, 1.1, 7.5], [116, -7, 0.9, 7], [146, -1, 1.1, 7.5], [172, 7, 0.9, 7], [204, 1, 1.1, 7.5], [230, -7, 0.9, 7], [262, 0, 1, 7], [292, 6, 0.9, 7]];
function kindling(k) {
  k.clear({ path: KINDLING, half: 16 });
  const way = walk(KINDLING);
  STICKS.forEach(([s, t, high, up]) => lip(k, { name: 'Kindling', ...way(s, t), half: 2.4, soft: 3.6, up, high, out: 2.2, size: 0.8 }));
  k.extra({ key: 'kindling', name: 'Kindling', x: 2075, z: 2826, text: 'Fallen trees under the snow, all the way through the quiet forest north of the park. It comes out at Pinch.' });
  k.start('kindling', { ...way(4, 0), speed: 8, end: 400, lines: [
    'The five in the middle, no poling.',
    'A grab on every second one.',
    'Leave the lane wherever it looks good. The forest is open enough.',
    'Straight on into Pinch without stopping.',
  ] });
  k.sign({ ...way(9, 11), faces: 75, text: 'Kindling', number: 0 });
}
