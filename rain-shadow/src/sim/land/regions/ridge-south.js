// The Ridge, south half: from the summit past the top of Starch and Peg Hut to the last rocks. Snow on your right, sand
// far down on your left.

import { mapX, mapZ } from '../map.js';
import { drift, lee, onPath, waves } from './ridge-help.js';

const SOUTH = [
  [3174, 1912], [3158, 1947], [3135, 1985], [3119, 2025], [3117, 2070], [3124, 2120], [3140, 2170], [3152, 2215], [3152, 2255], [3132, 2300], [3106, 2345], [3078, 2390],
  [3056, 2435], [3045, 2480], [3041, 2520], [3039, 2560], [3042, 2600], [3047, 2640], [3053, 2680], [3060, 2720], [3064, 2760], [3067, 2800], [3071, 2850], [3073, 2890],
  [3068, 2930], [3060, 2970], [3054, 3010], [3046, 3050], [3031, 3090], [3013, 3130], [2998, 3170], [2988, 3210], [2985, 3250], [2985, 3290], [2989, 3330], [2996, 3380], [2998, 3430],
];
let crest = null;

export function shape(k) {
  crest = k.run({ name: 'the crest to the south', path: SOUTH, half: 7, blend: 15, calm: 36, groomed: false });
  // Wider where two rows of pegs stand side by side.
  k.run({ name: 'the floor under the pegs', path: [[2992, 3195], [2982, 3230], [2980, 3265], [2980, 3300], [2984, 3340], [2990, 3380]], half: 14, blend: 16, calm: 40, groomed: false });
}

/** The map point `s` meters down the crest and `t` to the right of it. */
function on(s, t = 0) {
  const p = crest.point(s, t);
  return { x: mapX(p.x), z: mapZ(p.z), faces: (Math.atan2(p.fx, -p.fz) * 180 / Math.PI + 360) % 360 };
}

/** How far down the crest this map z is. */
function sAt(z) {
  const c = crest.curve;
  let i = 0;
  while (i < c.count - 1 && mapZ(c.z[i]) < z) i++;
  return c.s[i];
}

export function build(k) {
  crosstalk(k);
  tightrope(k);
  toThePegs(k);
  pegs(k);
}

// -------------------------------------------------------------------------------- Crosstalk, one of our own

/** A spine of snow that wanders from side to side. Go straight and you cross it four times, from snow to sand and back. */
function crosstalk(k) {
  const from = sAt(2012);
  const long = 200;
  const path = [];
  for (let s = 0; s <= long; s += 5) {
    const p = on(from + s, 7 * Math.sin((s / 80) * 2 * Math.PI));
    path.push([p.x, p.z]);
  }
  k.sweep({
    name: 'Crosstalk', path, step: 1, fade: 14, made: 'slab', from: -6.5,
    section: (p) => p.arc(32, 6).lineToHeight(2.1).arc(-32, 1.6).lineToHeight(6 * (1 - Math.cos(32 * Math.PI / 180))).arc(0, 6),
  });
  // The last two crossings are the fast ones, so it is soft where they land you.
  for (const [s, t] of [[132, -5], [172, 3]]) {
    const p = on(from + s, t);
    lee(k, p.x, p.z, p.faces, 20, 14);
  }
  k.extra({ key: 'crosstalk', name: 'Crosstalk', x: 3120, z: 2090, text: 'A wandering spine where both radio stations come in. Go straight and you change sides four times.' });
  k.sign({ ...on(from - 14, -9), faces: 20, text: 'Crosstalk' });
  const go = on(from - 62);
  k.start('crosstalk', {
    x: go.x, z: go.z, faces: go.faces, speed: 8, end: 260,
    lines: [
      'Go straight. The spine comes to you, four times.',
      'Pop at the crest and carry it over to the other side.',
      'Follow it instead: a bank to the left, a bank to the right.',
      'Or stay on top of it all the way, if you can.',
    ],
  });
}

// ------------------------------------------------------------------------------------ 39. Hung Out to Dry

// [from map z, to map z, how round the top is]: 3 m wide at first, 1 m at the end. They meet in two notches.
const ROPE = [[2266, 2442, 2.5], [2443, 2642, 1.7], [2643, 2846, 1]];
const HIGH = 3.4;

/** How high it stands `s` meters along a part of `long` meters: a way up at the start, a notch at each end, bumps between. */
function rope(s, long, first, last) {
  const end = Math.min(first ? 99 : s, last ? 99 : long - s);
  const notch = end < 7 ? 0.55 * (1 + Math.cos((end / 7) * Math.PI)) : 0;
  const up = first ? Math.min(1, 0.15 + s / 34) : 1;
  const bump = s > 50 && s < long - 30 ? 0.35 * Math.max(0, 1 - Math.cos(((s - 50) / 20) * 2 * Math.PI)) * (Math.floor((s - 50) / 20) % 2) : 0;
  return HIGH * up - notch + bump;
}

function tightrope(k) {
  ROPE.forEach(([a, b, round], i) => {
    const from = sAt(a);
    const long = sAt(b) - from;
    const n = Math.round(long / 3);
    const path = [];
    for (let j = 0; j <= n; j++) {
      const s = (long * j) / n;
      const p = on(from + s, 1.6 * Math.sin((from + s) / 31));
      path.push([p.x, p.z, rope(s, long, i === 0, i === ROPE.length - 1)]);
    }
    k.ridge({ name: 'Hung Out to Dry', path, left: 40, right: 40, round, toe: 1.5, step: 2, made: (s, t) => (Math.abs(t) < 2 ? 'slab' : 'powder') });
  });

  // The line itself: a steel wire on four posts, beside the crest on the snow side, and what is left of the washing.
  const s0 = sAt(2478);
  const points = [];
  for (let i = 0; i <= 6; i++) {
    const p = on(s0 + i * 8, 12);
    points.push([p.x, p.z, i % 2 ? 0.7 : 1]);
    if (i % 2) continue;
    const q = on(s0 + i * 8, 13.2);
    k.post({ name: 'washing post', x: q.x, z: q.z, high: 2, trunk: 0.06, tone: 'wood' });
  }
  k.rail({ name: 'washing line', kind: 'wire', points, soft: true });
  k.wire({ points: [0, 16, 32, 48].map((s) => { const p = on(s0 + s, 13.2); return [p.x, p.z, 1.95]; }) });
  for (const s of [5, 9, 21, 27, 38, 43]) {
    const p = on(s0 + s, 13.2);
    k.box({ x: p.x, z: p.z, faces: p.faces, long: 1.3, wide: 0.05, high: 1, on: 0.9, tone: 'snow' });
  }
  const kick = on(s0 - 7, 12);
  k.ramp({ name: 'step to the line', x: kick.x, z: kick.z, faces: kick.faces, half: 1.5, wall: 1, made: 'slab', draw: (p) => p.arc(6, 14).line(0.5) });

  k.sign({ ...on(sAt(2250), -7), faces: 10, text: 'Hung Out to Dry', number: 39 });
  const go = on(sAt(2232));
  k.start('hungout', {
    x: go.x, z: go.z, faces: go.faces, speed: 7, end: 620,
    lines: [
      'Stay on it. 3 m wide at first, 2 after the first notch, 1 after the second.',
      'Fall right for snow, left for the socks. Both are on purpose.',
      'Halfway down on the right hangs the washing line: 48 m of wire.',
      'Cross from one side to the other at the notches.',
    ],
  });
}

// ------------------------------------------------------------------------------------- past Peg Hut

function toThePegs(k) {
  const path = [];
  for (let s = sAt(2975); s < sAt(3120); s += 12) path.push([on(s).x, on(s).z]);
  waves(k, { name: 'rolls below Peg Hut', path, bands: [[5, 24, 1.4]], half: 7 });
  const log = (s, t, h) => { const p = on(s, t); return [p.x, p.z, h]; };
  const s1 = sAt(3140);
  k.rail({ name: 'driftwood', kind: 'log', points: [log(s1, 4, 0.15), log(s1 + 3, 4, 0.5), log(s1 + 13, 5, 0.55)] });
  const hit = on(sAt(3182), -6);
  k.ramp({ name: 'side hit', x: hit.x, z: hit.z, faces: hit.faces, half: 2.5, wall: 2, made: 'slab', draw: (p) => p.arc(6, 14).line(0.3) });
}

// ------------------------------------------------------------------------------------------- 43. The Pegs

const GAPS = [2, 2.5, 3, 2.5, 3, 3.5, 3, 4];
const LEAN = 5; // degrees the snow on them falls, so you lose no speed up there

function pegs(k) {
  const first = on(sAt(3262));
  const last = on(sAt(3312));
  const faces = (Math.atan2(last.x - first.x, -(last.z - first.z)) * 180 / Math.PI + 360) % 360;
  const at = (s, t = 0) => k.from(first.x, first.z, faces, s, t);
  let top = k.sea(first.x, first.z) + 2.3;
  drift(k, { name: 'snow up to the first peg', ...at(-14), faces, long: 14.1, top, end: -4, half: 1.8, wall: 2.5 });
  const fall = Math.tan(LEAN * Math.PI / 180);
  let s = 0;
  const peg = (p, high, long, wide, lean = LEAN) => {
    // Rock to look at, and the snow on it to land on.
    k.box({ ...p, faces, long: long + 0.3, wide: wide + 0.3, high: high - 0.3 - k.sea(p.x, p.z), tone: 'rock' });
    k.block({ name: 'peg', ...p, faces, long, wide, top: high, tilt: lean, made: 'slab' });
  };
  for (let i = 0; i < 9; i++) {
    peg(at(s + 1.5), top - 1.5 * fall, 3, 3.2);
    if (i === 8) break;
    // As deep as you drop over the gap and a meter more at 32 km/h.
    const t = (GAPS[i] + 1) / 9.5;
    top -= 4.9 * t * t + 3 * fall;
    s += 3 + GAPS[i];
  }
  const end = at(s + 3);
  lee(k, end.x, end.z, faces, 30, 16);
  // Three low ones with wide tops for the first time, on the snow side.
  for (const [q, long] of [[2, 6], [10.5, 6], [19, 6]]) {
    const p = at(q, 9);
    peg(p, k.sea(p.x, p.z) + 1, long, 5);
  }
  const low = at(-9, 9);
  drift(k, { name: 'snow up to the low pegs', ...low, faces, long: 8.1, top: k.sea(at(2, 9).x, at(2, 9).z), end: 0, half: 2.4, r: 12 });
  k.sign({ ...at(-20, -6), faces: faces - 180, text: 'The Pegs', number: 43 });
  const go = on(sAt(3205));
  k.start('pegs', {
    x: go.x, z: go.z, faces: go.faces, speed: 9, end: 125,
    lines: [
      'All nine, without touching the snow. Anything from 25 to 45 km/h does it: brake before the drift, not on it.',
      'Three low, wide ones on the right to learn it on.',
      'Between the two rows it is a slalom.',
      'Afterwards turn right. Button Shack is 800 m down the hill.',
    ],
  });
}
