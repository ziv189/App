// 55. Picket Line (p.42): 300 m of half-buried fence posts from the 1962 strike. Sand alone would stop you here, so the
// old salt road they stood beside comes along: it falls just enough to keep 45 km/h through the whole line.

import { way } from '../frames.js';
import { ROAD } from './shift-dunes.js';
import { slab, trail } from './shift-sand.js';

const HALF = 8;
const EVERY = 13; // meters from post to post: a turn a second

export function picket(k) {
  const road = trail({ name: 'the salt road', path: ROAD, half: HALF, made: 'salt', dish: 0.9 });
  const c = road.curve;
  // The wind blows the salt off it to the east, all the way down the gentle side. Leave the road there and you still get
  // somewhere: out onto the Flat.
  trail({ name: 'blown salt', path: [[5592, 1470], [5596, 1600], [5602, 1740], [5626, 1870]], half: 52, made: (s, t) => (Math.abs(t) > 44 + 5 * Math.sin(s / 9) || Math.sin(s / 7 + t / 11) > 0.93 ? null : 'salt') });
  /** The map point `s` meters down the road and `t` to the right of its middle, and the way it runs there. */
  const at = (s, t) => {
    const i = Math.min(c.count - 2, Math.floor(s / c.step));
    const u = s / c.step - i;
    const x = c.x[i] + (c.x[i + 1] - c.x[i]) * u - c.fz[i] * t;
    const z = c.z[i] + (c.z[i + 1] - c.z[i]) * u + c.fx[i] * t;
    return { x: x + 2140, z: z + 3240, faces: way(0, 0, c.fx[i], c.fz[i]) };
  };
  const top = (p, h) => [p.x, p.z, h];

  // The ones to slalom: 24 in a row down the middle, a few worn down to stubs.
  for (let n = 0; n < 24; n++) k.post({ name: 'a picket', ...at(52 + n * EVERY, 0), high: n % 5 === 3 ? 0.6 : 1.3, trunk: 0.09, tone: 'wood' });

  // West side: three stretches where the top rail is still up, with a little salt ramp to get onto each.
  for (const [s, long] of [[90, 18], [170, 26], [262, 34]]) {
    const on = at(s - 5.4, 4.6);
    slab(k, { name: 'a salt ramp', x: on.x, z: on.z, faces: on.faces, half: 0.9, made: 'salt', draw: (p) => p.line(1, -5).arc(7, 20).mark('lip') });
    const points = [];
    for (let d = 0; d <= long; d += long / 4) points.push(top(at(s + d, 4.6), d === 0 ? 0.55 : d === long ? 0.5 : 0.8));
    k.rail({ name: 'top rail', kind: 'log', wide: 0.14, points, tone: 'wood' });
    for (let d = 0; d <= long; d += long / 4) k.box({ ...at(s + d, 4.95), long: 0.16, wide: 0.16, high: 0.9, tone: 'wood' });
  }

  // East side: the ones that lean. A kicker, a fence lying across behind it, and a soft bank to land on.
  for (const s of [112, 205, 300]) {
    const from = at(s, -4.8);
    slab(k, { name: 'a leaner', x: from.x, z: from.z, faces: from.faces, half: 1.5, made: 'salt', draw: (p) => p.line(0.5, -5).arc(17, 9).mark('lip') });
    for (const d of [4.6, 5.8]) k.box({ ...at(s + d, -4.8 + (d - 5) * 0.8), faces: from.faces + 180, long: 0.16, wide: 0.16, high: 1.5, lean: 52, tone: 'wood' });
  }
  const sign = at(20, 9);
  k.sign({ ...sign, text: 'Picket Line', number: 55 });
  const go = at(14, 0);
  k.start('picket', {
    x: go.x, z: go.z, faces: go.faces, speed: 9, end: 380,
    lines: [
      'Slalom the 24 posts. One turn a second, all the way down.',
      'The west side: three top rails, 18, 26 and 34 m long.',
      'The east side: hop the three fences that lie across.',
      'Or leave it all and drop off the steep side whenever you like.',
    ],
  });
}
