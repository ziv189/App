// Tumble Dry: six high round berms with rollers between them, back and forth across the hill, so it never gets fast and
// never stops.

import { berm, drawn, on, wave } from './front-tools.js';

const R = 15.5; // how tight the turns are
const LEG = 17; // half the way across between two of them
const X = 2078;
const Z = 2494;
const TURNS = 6;

/** Points round one turn. `far` is how far off the middle of the track, outward. */
function round(i, far = 0, more = 0) {
  const side = i % 2 === 0 ? -1 : 1; // the first one is at the north end
  const x = X - R - i * 2 * R;
  const z = Z + side * LEG;
  const out = [];
  for (let a = -more; a <= 180 + more; a += 22.5) {
    const k = (a * Math.PI) / 180;
    out.push([x + Math.cos(k) * (R + far), z + side * Math.sin(k) * (R + far)]);
  }
  return out;
}

export function shapeTumble(k, made) {
  const path = [[2172, 2544], [2140, 2553], [2105, 2549], [2084, 2532]];
  for (let i = 0; i < TURNS; i++) path.push(...round(i));
  path.push([1886, 2466], [1868, 2442], [1835, 2408]);
  const start = 95;
  const turn = Math.PI * R + 2 * LEG;
  made.tumble = drawn(k, {
    name: 'Tumble Dry', path, half: 7, blend: 9,
    // Even all the way through the turns.
    draw: (p, long) => p.line(6, -12).arc(-19, 80).line(70).arc(-7.6, 80).line(TURNS * turn - 6).mark('out').arc(-9, 60).line(long),
    rolls(s) {
      let y = 0;
      for (let i = 1; i < TURNS; i++) y += wave(s, start + i * turn - 3, start + i * turn + 2 * LEG - 3, 0.45, 2 * LEG);
      return y;
    },
  });
}

export function buildTumble(k, made) {
  for (let i = 0; i < TURNS; i++) {
    const path = round(i, 0, 22.5);
    if (i % 2) path.reverse(); // a berm is always on the right of its path
    berm(k, { path });
  }
  // One more at the way in, for whoever looks at the map while it turns.
  const into = [124, 116, 108, 100, 92, 84, 76, 68].map((s) => on(made.tumble, s)).map((p) => [p.x, p.z]);
  berm(k, { path: into, from: 3, high: 3.2, fade: 12 });
  const LINES = [
    'Six turns without one push. The walls do the work.',
    'Go higher on every wall, until you are looking down at the track.',
    'Pump the rollers in between, or jump from one to the next.',
    'Come in too fast and the first wall gets very tall.',
  ];
  k.extra({ key: 'tumble', name: 'Tumble Dry', x: 1985, z: 2490, text: 'Six high round walls with rollers in between. You never need to push.', lines: LINES });
  const sign = on(made.tumble, 62, 12);
  k.sign({ x: sign.x, z: sign.z, faces: 90, text: 'Tumble Dry' });
  const p = on(made.tumble, 66);
  k.start('tumble', { x: p.x, z: p.z, faces: p.faces, speed: 7, end: 260, lines: LINES });
}
