// The Ridge, the summit: the place where everybody stops once, and the cornice that runs north from it.

import { mapZ } from '../map.js';
import { dyeAlong, lee, onPath, waves } from './ridge-help.js';

/** The bell hangs here, in map meters and meters over the sea, for whoever gives it its sound. */
export const BELL = { x: 0, z: 0, up: 0, reach: 1.6 };

// North from the summit into the pass. It keeps a little east, so the way into Freezer Door stays as it is.
const NORTH = [[3186, 1868], [3206, 1838], [3224, 1802], [3236, 1764], [3251, 1722], [3259, 1680], [3264, 1640], [3266, 1600], [3262, 1560], [3254, 1520], [3243, 1480], [3232, 1440], [3224, 1400], [3221, 1360], [3222, 1310], [3222, 1250], [3212, 1190], [3192, 1130], [3180, 1080], [3182, 1040]];
// The edge of the cornice, walked from south to north. [map x, map z, how high it stands there]
const EDGE = [[3235, 1806, 1.6], [3247, 1764, 2.6], [3262, 1722, 3], [3270, 1680, 3.2], [3275, 1640, 3.4], [3277, 1606, 4.2], [3273, 1560, 7], [3265, 1520, 5.8], [3254, 1480, 4.6], [3245, 1440, 5], [3240, 1400, 4.4], [3240, 1360, 3.6], [3245, 1310, 3.4], [3247, 1260, 2.6], [3240, 1204, 2]];
const TOP = { x: 3180, z: 1894 };

export function shape(k) {
  k.top = k.run({ name: 'the crest to the north', path: NORTH, half: 6, blend: 14, calm: 34, groomed: false });
}

export function build(k) {
  hem(k);
  bell(k);
}

// ------------------------------------------------------------------------------------------ 40. The Hem

function hem(k) {
  const path = EDGE.map(([x, z]) => [x, z]);
  const at = [0];
  for (let i = 1; i < EDGE.length; i++) at.push(at[i - 1] + Math.hypot(EDGE[i][0] - EDGE[i - 1][0], EDGE[i][1] - EDGE[i - 1][1]));
  const most = 7;
  const size = (s) => {
    let i = 0;
    while (i < at.length - 2 && s > at[i + 1]) i++;
    const u = Math.min(1, Math.max(0, (s - at[i]) / (at[i + 1] - at[i])));
    return (EDGE[i][2] + (EDGE[i + 1][2] - EDGE[i][2]) * u * u * (3 - 2 * u)) / most;
  };
  const edge = k.cliff({ name: 'The Hem', path, drop: most, back: 32, fade: 16, scale: size, made: 'slab' });
  dyeAlong(k, edge, -0.4, 1);
  // The wind fills the foot of the high part.
  const sAt = (z) => edge.curve.s[edge.curve.z.findIndex((v) => mapZ(v) <= z)];
  for (const z of [1604, 1545, 1486, 1428, 1375]) {
    const p = onPath(edge, sAt(z));
    lee(k, p.x, p.z, p.faces + 90, 50, 66);
  }
  // Bamboo where it stands highest, so nobody rides over that part by mistake.
  for (const z of [1590, 1526]) k.box({ ...onPath(edge, sAt(z), -2), long: 0.08, wide: 0.08, high: 2.4, tone: 'orange' });
  // For those who stay on top: heads of snow to jump from, all well away from the edge, a good three seconds apart.
  [110, 180, 252, 330, 402, 470, 540, 600, 655].forEach((s, i) => {
    const p = onPath(k.top, s, i % 2 ? -5 : -1);
    k.lump({ name: 'snow head', ...p, wide: 5, long: 13, high: 1.7, made: 'slab' });
  });
  k.sign({ x: 3214, z: 1822, faces: 200, text: 'The Hem', number: 40 });
  k.start('hem', {
    x: 3208, z: 1834, faces: 27, speed: 7, end: 640,
    lines: [
      'The first 50 m are a step of 2 m. Turn right and you are in the chute.',
      'Between the two poles it is 7 m high, straight above Darning Needle. Bring less than 80 km/h.',
      'After the poles it gets lower again, 5 m, then 3, then 2.',
      'Or never drop in: 600 m along the top from one head of snow to the next, down into Loudmouth.',
    ],
  });
}

// ----------------------------------------------------------------------------------------- 38. The Bell

function bell(k) {
  const out = (faces, s, t = 0) => k.from(TOP.x, TOP.z, faces, s, t);
  // East, for Left Sock: a lip with the bell hanging over it. This is where the Bellringer goes (p.56).
  const E = 112;
  k.ramp({ name: 'the lip under the bell', ...out(E, 11), faces: E, half: 2.6, wall: 1.2, made: 'slab', draw: (p) => p.arc(8, 15).line(0.4).mark('lip') });
  const lip = k.from(TOP.x, TOP.z, E, 11 + 7.2);
  lee(k, lip.x, lip.z, E, 44, 18);
  const post = k.from(lip.x, lip.z, E, 1.6, 2.5);
  k.post({ name: 'bell post', ...post, high: 5.6, trunk: 0.14, tone: 'wood' });
  const up = k.sea(post.x, post.z) + 5.4;
  const arm = k.from(lip.x, lip.z, E, 1.6, 1.2);
  const at = k.from(lip.x, lip.z, E, 1.6, 0.4);
  k.box({ ...arm, faces: E, long: 0.16, wide: 2.8, high: 0.16, on: up - 0.2 - k.sea(arm.x, arm.z), tone: 'wood' });
  k.box({ ...at, faces: E, long: 0.6, wide: 0.6, high: 0.7, on: up - 1 - k.sea(at.x, at.z), tone: 'steel' });
  Object.assign(BELL, { x: at.x, z: at.z, up: up - 0.65 });

  // North-west, for Cold Storage, and south-west, for Pressed Shirt.
  const W = 300;
  k.ramp({ name: 'north-west lip', ...out(W, 12), faces: W, half: 2.6, wall: 1.2, made: 'slab', draw: (p) => p.arc(4, 16).line(0.4).mark('lip') });
  lee(k, out(W, 18).x, out(W, 18).z, W, 44, 18);
  const S = 222;
  waves(k, { name: 'rolls to Pressed Shirt', path: [out(S, 62), out(S, 120), out(S, 190, -6), out(S, 262, -14)].map((p) => [p.x, p.z]), bands: [[3, 22, 1.2], [3, 30, 1.9]], half: 7 });

  k.sign({ ...out(190, 7), faces: 0, text: 'The Bell', number: 38 });
  const go = out(E, -6);
  k.start('bell', {
    x: go.x, z: go.z, faces: E, speed: 4, end: 30,
    lines: [
      'East: off the lip, ring the bell as you pass under it, and land above Left Sock.',
      'North-west: a lip on the other side, into Cold Storage.',
      'South-west: six rolls down to the top of Starch and Pressed Shirt.',
      'North along the crest is The Hem. South is Crosstalk and the long way to Peg Hut.',
    ],
  });
}
