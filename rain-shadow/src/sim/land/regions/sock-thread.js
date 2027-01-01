// Two long gullies of old snow through the sand, which the wind never cleared. On bare sand you would stand still halfway
// (p.49), so these are how you get away from the chutes. The long one, the Loose Thread, starts where the Darning Needle
// lets you go and ends at Overtime. In its first bend the wind has piled sand against the snow: that is The Patch.

import { curve } from '../frames.js';
import * as Overtime from './sock-overtime.js';
import { lipOn, smooth, spot, steps, strew } from './sock-ground.js';
import { wall } from './sock-pair.js';

export const THREAD = [[3640, 1542], [3700, 1550], [3768, 1588], [3812, 1655], [3836, 1735], [3880, 1805], [3898, 1880], [3938, 1950], [3950, 2030], [3968, 2100], [3985, 2155], Overtime.point(-52, -58), Overtime.point(-20, -52)];
export const ODD = [[3540, 2652], [3600, 2662], [3690, 2645], [3790, 2668], [3890, 2648], [3990, 2676], [4090, 2658], [4190, 2690], [4280, 2686], [4375, 2712]];

// From the end of Shoelace into the one above.
export const END = [[3505, 3018], [3600, 2962], [3700, 2902], [3790, 2812], [3890, 2738], [3975, 2684], [4040, 2664]];

export const thread = curve(THREAD, 5);
const odd = curve(ODD, 5);

/** Smooth humps right across, where the wind crossed it: [meters along, height]. Each is 30 m long. */
const humps = (list) => (s) => {
  let y = 0;
  for (const [at, high] of list) if (Math.abs(s - at) < 15) y += (high * (1 + Math.cos(((s - at) / 15) * Math.PI))) / 2;
  return y;
};

/** `deep` is how far it lies sunk into the hill where it runs across it. Otherwise its lower side would be a high wall. */
const gully = (k, name, path, rolls, deep = 0) => {
  const hump = humps(rolls);
  k.run({ name, path, half: 15, blend: 15, calm: 55, rolls: (s, long) => hump(s) - deep * smooth((s - 60) / 90) * smooth((long - s) / 150), groomed: false });
};

export function shape(k) {
  gully(k, 'the loose end', END, [[180, 1.4], [330, 1.5], [480, 1.5]]);
  gully(k, 'the Loose Thread', THREAD, [[345, 1.5], [455, 1.7], [660, 1.7], [745, 1.5]], 7);
  gully(k, 'the other thread', ODD, [[170, 1.5], [265, 1.6], [430, 1.5], [640, 1.6], [750, 1.5]]);
}

/** White in the middle, gold on the banks, and past them whatever was there before. */
const snow = (s, t) => (Math.abs(t) < 9 + 1.6 * Math.sin(s / 9) + Math.sin(s / 3.3) ? 'slab' : Math.abs(t) < 15 ? 'loose' : null);

/** The banks begin slowly, so you can come in from any side. The two numbers are how many meters they take to begin and to end. */
const banks = ([begin, end]) => (s, t, long) => 3.2 * smooth((Math.abs(t) - 6) / 9) * smooth((29 - Math.abs(t)) / 13) * smooth((s - 30) / begin) * smooth((long - s) / end);

/** Where the loose end comes in from the right, the other thread has no bank on that side. */
const open = (s, t) => (t > 0 ? 1 - smooth((s - 330) / 40) * smooth((540 - s) / 40) : 1);

export function build(k) {
  // Whoever forgets to turn goes straight on: no bank to throw him there, and deep snow where he comes down.
  strew({ name: 'deep snow behind the wall', path: [[3762, 1548], [3815, 1580], [3870, 1640], [3900, 1700]], half: 30, made: 'powder' });
  const first = banks([70, 60]);
  strew({ name: 'the Loose Thread', path: THREAD, half: 29, made: snow, raise: (s, t, long) => first(s, t, long) * (t < 0 ? smooth((s - 125) / 60) : 1) });
  strew({ name: 'the loose end', path: END, half: 29, made: snow, raise: banks([60, 260]) });
  const both = banks([150, 60]);
  strew({ name: 'the other thread', path: ODD, half: 29, made: snow, raise: (s, t, long) => both(s, t, long) * open(s, t) });

  // The Patch. The outside of the first bend is a quarter pipe with a white foot and a gold wall. Where the thread bends
  // back there is a white lip on the right, and past it the gold bank lies just where you come down.
  const at = [];
  for (let s = 128; s <= 266; s += 11.5) at.push(spot(thread, s, -7));
  wall(k, {
    name: 'the gold wall', path: at.map((p) => [p.x, p.z]), high: 3.8, steep: 56, r: 6.5, fade: 0, top: 3,
    scale: steps([[0, 0], [30, 0.3], [66, 1], [104, 1], [134, 0]]),
    made: (s, t) => (t > -2.2 ? 'slab' : 'loose'),
  });
  lipOn(k, 'The Patch', spot(thread, 268, 3.6), { half: 3.2, made: 'slab', to: 5, r: 27, back: -40 });
  strew({ name: 'the gold bank', path: [296, 310, 325, 345].map((s) => { const p = spot(thread, s, 8); return [p.x, p.z]; }), half: 5.5, made: 'loose' });

  // Old fence rails the sand gave back, one in each thread. You can roll onto both.
  fence(k, 'the fence rail', thread, 540, 24, -3);
  fence(k, 'the sleeper', odd, 520, 22, 3);
}

/** A rail along a thread: it begins just over the snow, so you need no jump to get on. */
function fence(k, name, c, from, long, t) {
  k.rail({ name, kind: 'log', points: [0, 0.3, 0.8, 1].map((u, i) => { const p = spot(c, from + long * u, t); return [p.x, p.z, [0.12, 0.45, 0.6, 0.7][i]]; }) });
}
