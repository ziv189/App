// What lies on the way from one place to the next, and a few things that make it look like a resort.

import { hit, on } from './front-tools.js';
import { packed } from './packed.js';

/** Side hits on the two runs that have no name: meters along, side, degrees over the slope, how round. */
const PAST = [[560, 1, 10, 46], [640, -1, 11, 46], [980, 1, 10, 46], [1060, -1, 12, 50]];
const IRON = [[300, -1, 9, 48], [390, 1, 10, 48], [620, -1, 10, 46]];

/** A trunk that somebody dragged to the edge of a run, with its thin end in the snow so you can ride up onto it. */
function log(k, run, s, t, long) {
  const [a, b] = [on(run, s, t), on(run, s + long, t)];
  packed(k, k.rail({ name: 'log', kind: 'log', points: [[a.x, a.z, 0.12], [b.x, b.z, 0.55]] }));
}

export function buildBetween(k, { runs, tumble }) {
  for (const [s, side, up, r] of PAST) hit(k, runs.past, s, side * 10, { up, r });
  for (const [s, side, up, r] of IRON) hit(k, runs.iron, s, side * 11, { up, r });
  log(k, runs.past, 1160, 9.5, 9);
  log(k, runs.past, 800, -9.5, 7);
  log(k, runs.iron, 520, 10.5, 8);
  log(k, runs.shirt, 1950, -12, 9);

  // Lamps where it is dark first: along Tumble Dry and at the bottom of everything.
  for (const [s, t] of [[120, -11], [355, 14], [520, -11]]) lamp(k, on(tumble, s, t));
  for (const [s, t] of [[1900, 22], [2000, -22], [2070, 22]]) lamp(k, on(runs.shirt, s, t));

  // Ski school, in numbered bibs, waiting for number seven.
  for (let i = 0; i < 6; i++) {
    const p = on(runs.shirt, 1968 + i * 1.3, 21 + (i % 2) * 0.3);
    k.box({ x: p.x, z: p.z, faces: p.faces, long: 0.25, wide: 0.36, high: 1.05 + (i % 3) * 0.07, tone: i % 2 ? 'roof' : 'wood' });
  }
  const end = on(runs.shirt, 2030, -20);
  k.sign({ x: end.x, z: end.z, faces: 90, text: 'Slow. This is somebody’s street.' });
}

function lamp(k, { x, z, faces }) {
  k.post({ name: 'lamp', x, z, high: 9, trunk: 0.12 });
  k.box({ x, z, faces, long: 0.3, wide: 1.2, high: 0.5, on: 8.8, tone: 'dark' });
}
