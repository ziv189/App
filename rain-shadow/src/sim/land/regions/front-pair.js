// Matching Pair: two lanes that are exactly the same, side by side, with a low wall of snow between them. For racing.

import { on } from './front-tools.js';

const LANE = 7.6; // from the wall to the middle of a lane
const FIRST = 74;
const APART = 27; // from gate to gate
const GATES = 9;
export const FINISH = FIRST + GATES * APART;

/** One roller between every two gates, for `drawn`. A meter high: you can soak it up, and at 90 km/h it lets you fly. */
export function pairRolls(s) {
  const u = (s - FIRST) / APART;
  if (u < 0 || u > GATES) return 0;
  return 0.5 * (1 - Math.cos(u * Math.PI * 2));
}

export function buildPair(k, run) {
  const wall = [];
  for (let s = FIRST - 14; s <= FINISH; s += 20) wall.push(on(run, s));
  k.sweep({ name: 'the wall', path: wall.map((p) => [p.x, p.z]), step: 2, from: -2.1, fade: 6, section: (p) => p.arc(42, 1.2).lineToHeight(0.95).arc(-42, 0.5).lineToHeight(0.3).arc(0, 1.2) });
  // Gates are only flags. You may go through them, but everybody saw it.
  for (let i = 0; i < GATES; i++) {
    for (const lane of [-LANE, LANE]) {
      const p = on(run, FIRST + i * APART, lane + (i % 2 ? 2.4 : -2.4));
      k.box({ x: p.x, z: p.z, faces: p.faces, long: 0.06, wide: 0.06, high: 1.7, tone: 'steel' });
      k.box({ x: p.x, z: p.z, faces: p.faces, long: 0.05, wide: 0.6, high: 0.45, on: 1.15, tone: i % 2 ? 'dark' : 'roof' });
    }
  }
  // The finish hangs on one mast at the end of the wall, so nothing stands where the runs come together.
  const mast = on(run, FINISH - 1);
  k.post({ name: 'finish', x: mast.x, z: mast.z, high: 5.2, trunk: 0.1 });
  k.box({ x: mast.x, z: mast.z, faces: mast.faces, long: 0.08, wide: 20, high: 0.7, on: 4.4, tone: 'roof' });
  for (const s of [FIRST - 24, FINISH + 6]) {
    const [a, b] = [on(run, s, -14), on(run, s, 14)];
    k.dye({ points: [[a.x, a.z], [b.x, b.z]], wide: 0.3 });
  }
  const LINES = [
    'Take the left lane and stay close to the flags.',
    'Take the right lane. It is the same, so there are no excuses.',
    'Soak up the rollers, or jump two at a time.',
    'Change lanes over the wall in the middle, if you dare.',
  ];
  k.extra({ key: 'pair', name: 'Matching Pair', ...at(run, 190), text: 'Two lanes with the same nine gates and the same nine rollers. One of you is faster.', lines: LINES });
  const sign = on(run, FIRST - 28, 18);
  k.sign({ x: sign.x, z: sign.z, faces: 90, text: 'Matching Pair' });
  const p = on(run, FIRST - 28, LANE);
  k.start('pair', { x: p.x, z: p.z, faces: p.faces, speed: 6, end: FINISH - FIRST + 40, lines: LINES });
}

const at = (run, s) => {
  const p = on(run, s);
  return { x: p.x, z: p.z };
};
