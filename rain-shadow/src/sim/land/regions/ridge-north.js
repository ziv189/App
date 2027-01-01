// The Ridge, north half: from Static Hut down the crest into the pass. Everything here is about radio.

import { drift, dyeAlong, eave, lee, onPath, waves } from './ridge-help.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const DEG = Math.PI / 180;

// The crest from behind the station to the pass. It bends one way, then the other around The Scoop (cold-north.js), and
// falls 130 m.
const CREST = [[3062, 484], [3038, 520], [3010, 560], [2987, 600], [2971, 640], [2963, 680], [2962, 720], [2969, 760], [2981, 800], [3000, 832], [3036, 853], [3076, 864], [3104, 886], [3118, 914], [3130, 942]];

export function shape(k) {
  // An even slope past the hut, so the speed for the roof is always the same.
  k.line({ name: 'past Static Hut', x: 3096, z: 356, faces: ST.faces, half: 8, blend: 13, groomed: false, draw: (p) => p.line(92, -5).arc(-11, 60).line(50) });
  // The wind has polished the crest: level from side to side and calm along its way.
  k.crest = k.run({ name: 'the crest to Loudmouth', path: CREST, half: 8, blend: 16, calm: 34, groomed: false });
  // It blows through the gap all year, so the gap has no bumps left and falls evenly to the east.
  k.run({ name: 'the floor of the pass', path: [[3118, 936], [3150, 958], [3200, 976], [3260, 966], [3320, 952]], half: 26, blend: 30, calm: 45, groomed: false, rolls: (s) => -4.2 * smooth((s + 10) / 110) * smooth((212 - s) / 60) });
}

export function build(k) {
  station(k);
  longWave(k);
  mast(k);
  pass(k);
}

// ------------------------------------------------------------------------------------------- 42. Static

const LEAN = Math.tan(7 * DEG); // the roofs fall a little less than the snow
const ST = { x: 3070, z: 448, faces: 196 }; // the middle of the upper edge of the main roof, and the way everything falls

function station(k) {
  const at = (s, t = 0) => k.from(ST.x, ST.z, ST.faces, s, t);
  const ground = k.sea(ST.x, ST.z);

  // The wind has drifted snow up to the edge of the roof. Ride straight up it.
  drift(k, { ...at(-15), faces: ST.faces, long: 15.1, top: ground + 2.2, half: 4.2, wall: 3 });
  const long = 17;
  const roof = k.block({ name: 'station roof', ...at(long / 2), faces: ST.faces, long, wide: 10, top: ground + 2.2 - LEAN * long / 2, tilt: 7, made: 'ice' });
  const end = roof.y + 2260 - LEAN * long / 2;
  eave(k, { ...at(long), faces: ST.faces, half: 4.95, top: end, tilt: 7 });
  // The shed with the batteries, one story down and 4 m further.
  const shed = at(long + 4 + 5, 1.5);
  k.block({ name: 'battery shed', ...shed, faces: ST.faces, long: 10, wide: 6.5, top: end - 1.7 - LEAN * 5, tilt: 7, made: 'tin' });
  eave(k, { ...at(long + 14, 1.5), faces: ST.faces, half: 3.2, top: end - 1.7 - LEAN * 10, tilt: 7 });
  lee(k, at(long).x, at(long).z, ST.faces, 42, 22);

  // Railings: one around the roof on the crest side, one down the walkway beside it, one for beginners in the snow.
  const sea = (s, t, h) => { const p = at(s, t); return [p.x, p.z, k.sea(p.x, p.z) + h]; };
  k.rail({ name: 'roof railing', points: [sea(2, -4.6, 0.25), sea(5, -4.6, 0.6), sea(15.5, -4.6, 0.6)], sea: true });
  const walk = at(-5, -8.5);
  k.ramp({ name: 'step to the walkway', x: walk.x, z: walk.z, faces: ST.faces, half: 1.5, made: 'slab', draw: (p) => p.arc(6, 14).line(0.6).drop(0.1) });
  k.rail({ name: 'walkway railing', points: [[...Object.values(at(1, -8.5)), 0.5], [...Object.values(at(8, -8.5)), 0.95], [...Object.values(at(13, -8.5)), 0.95], [...Object.values(at(20, -8.5)), 0.55]] });
  k.rail({ name: 'low railing', kind: 'flat', points: [[...Object.values(at(4, 9)), 0.15], [...Object.values(at(7, 9)), 0.4], [...Object.values(at(16, 9)), 0.4]] });

  // The dish has come down off its tower and lies on edge. Its wall takes you round to the west; go straight and you are over it.
  const d = at(-4, 24);
  const around = (a, r) => { const p = k.from(d.x, d.z, a, r); return [p.x, p.z]; };
  k.sweep({
    name: 'the dish', path: [110, 135, 160, 185, 210, 235].map((a) => around(a, 9)).reverse(), step: 0.8, from: -3.4, made: 'ice', fade: 3,
    section: (p) => p.lineToHeight(1.6, 60).lineToHeight(2.2, 48).line(0.3, 0).lineToHeight(0, -62),
  });

  const [dx, dz] = around(215, 8);
  lee(k, dx, dz, 225, 22, 24);

  k.post({ name: 'radio mast', ...at(6, -18), high: 15, trunk: 0.2 });
  const top = at(6, -18);
  for (const a of [20, 140, 260]) {
    const foot = k.from(top.x, top.z, a, 7);
    k.wire({ points: [[top.x, top.z, 13], [foot.x, foot.z, 0.1]], thick: 0.03 });
  }
  k.box({ ...at(7, 2.6), faces: ST.faces, long: 1.4, wide: 1.4, high: 0.9, tone: 'steel' });
  k.sign({ ...at(-62, -4), faces: 15, text: 'Static', number: 42 });
  const go = at(-96);
  k.start('static', {
    x: go.x, z: go.z, faces: ST.faces, speed: 9, end: 150,
    lines: [
      'Up the drift and down the iced roof, then drop off its end.',
      'Off the roof, over the gap and onto the battery shed.',
      'Left of it, the walkway railing: up, level, down.',
      'Right of it, the fallen dish. Ride its wall round to the west.',
    ],
  });
}

// ------------------------------------------------------------------------------- Long Wave, one of our own

// Radio waves in snow: short ones, medium ones, long ones. [how many, how long each, how high]
const BANDS = [[5, 10, 0.55], [4, 19, 1.35], [3, 34, 2.7]];

function longWave(k) {
  const w = waves(k, { name: 'Long Wave', path: CREST.slice(2, 10), bands: BANDS, half: 9 });
  w.bands.forEach((b, i) => {
    const p = onPath(w, b.from - 2, 11.5);
    k.sign({ ...p, faces: p.faces + 180, text: ['Short', 'Medium', 'Long'][i] });
  });
  for (const [from, t] of [[92, 4], [138, -4]]) {
    const p = onPath(k.crest, k.crest.curve.length - from, t);
    k.lump({ name: 'snow head', ...p, wide: 4.5, long: 9, high: 1.4, made: 'slab' });
  }
  const go = onPath(k.crest, 42);
  k.extra({ key: 'longwave', name: 'Long Wave', x: 2964, z: 690, text: 'Twelve waves down the crest: five short ones, four medium, three long.' });
  k.start('longwave', {
    x: go.x, z: go.z, faces: go.faces, speed: 12, end: 290,
    lines: [
      'Keep your knees soft and ride all twelve.',
      'Pop off a short one and come down behind the next, or the one after.',
      'Each wave falls off to both sides. Use it as a side hit, and choose snow or sand.',
      'Nobody makes you: along the edge it is flat.',
    ],
  });
}

// ------------------------------------------------------------------------------- Dead Air, one of our own

// The old radio mast lies where the storm put it: 45 m of lattice along the crest of the pass.
const MAST = { x: 3125, z: 933, faces: 151 };

function mast(k) {
  const at = (s, t = 0) => k.from(MAST.x, MAST.z, MAST.faces, s, t);
  const sea = (s, t, h) => { const p = at(s, t); return [p.x, p.z, k.sea(p.x, p.z) + h]; };
  drift(k, { name: 'snow on the foot of the mast', ...at(-7), faces: MAST.faces, long: 7, top: sea(0, 0, 0.75)[2], end: 4, half: 1.8, wall: 1.6, over: 6 });
  // It broke in the middle and hangs out over the dry side at the end.
  const top = [[0.3, 0.75], [17, 1.5], [31, 1.1], [45, 2.1]].map(([s, h]) => sea(s, 0, h));
  const rail = k.rail({ name: 'Dead Air', kind: 'box', wide: 0.6, made: 'steel', tone: 'steel', points: top, sea: true });
  // Its two lower edges, and the lattice between them.
  const low = (side) => top.map((_, i) => sea([0.3, 17, 31, 45][i], side * 0.55, [0.05, 0.75, 0.35, 1.35][i]));
  const wire = (points) => k.wire({ points: points.map(([x, z, y]) => [x, z, y - k.sea(x, z)]), thick: 0.05 });
  wire(low(-1));
  wire(low(1));
  const high = (s) => { let i = 0; const S = [0.3, 17, 31, 45]; while (i < 2 && s > S[i + 1]) i++; return top[i][2] + ((top[i + 1][2] - top[i][2]) * (s - S[i])) / (S[i + 1] - S[i]); };
  const zig = [];
  for (let n = 0, s = 1; s < 45; s += 1.5, n++) {
    const p = at(s, [-0.55, 0, 0.55, 0][n % 4]);
    zig.push([p.x, p.z, high(s) - (n % 2 ? 0.06 : 0.72)]);
  }
  wire(zig);
  // What it stood on.
  k.block({ name: 'footing', ...at(-3, 5), faces: 150, long: 2.4, wide: 2.4, high: 0.8, made: 'concrete' });
  k.extra({
    key: 'deadair', name: 'Dead Air', x: 3136, z: 953, text: 'The radio mast fell over in 1987 and nobody has picked it up: 45 m of steel across the pass.',
  });
  const go = onPath(k.crest, k.crest.curve.length - 66);
  k.sign({ ...onPath(k.crest, k.crest.curve.length - 44, 8), faces: 330, text: 'Dead Air' });
  k.start('deadair', {
    x: go.x, z: go.z, faces: go.faces, speed: 15, end: 125,
    lines: ['Up the drift at its foot and slide all 45 m.', 'Hop on from the side, past the break.', 'Off the end, the wind lips of Loudmouth begin.'],
  });
  return rail;
}

// ---------------------------------------------------------------------------------------- 41. Loudmouth

// Snow the wind has piled up across the pass. [map x, map z of the middle of the edge, faces, height, width]
const LIPS = [[3158, 937, 114, 1, 20], [3165, 991, 118, 2, 22], [3216, 1002, 95, 3, 24], [3228, 960, 92, 4, 26]];

function pass(k) {
  for (const [x, z, faces, high, wide] of LIPS) {
    const long = high * 6.3; // 18 degrees at the edge, which is 10 over the way the pass falls
    const r = long / Math.sin(18 * DEG);
    // Walk along the edge and the drop is on your right. Both horns bend away with the wind.
    const edge = [0.5, 0.25, 0, -0.25, -0.5].map((u) => { const p = k.from(x, z, faces, 9 * u * u, u * wide); return [p.x, p.z]; });
    const lip = k.sweep({
      name: `wind lip, ${high} m`, path: edge, step: 0.75, fade: wide * 0.3, from: -long, made: 'slab',
      section: (p) => p.arc(18, r).mark('lip').drop(r * (1 - Math.cos(18 * DEG))).line(0.05),
    });
    dyeAlong(k, lip, -0.3);
    lee(k, x, z, faces, 46 + high * 4, wide + 8);
  }
  // Somebody tries to measure it. The sock has been flat out since 1951.
  k.post({ name: 'wind sock', x: 3190, z: 1034, high: 6, trunk: 0.08 });
  const sock = k.from(3190, 1034, 90, 1.1);
  k.box({ ...sock, faces: 90, long: 2, wide: 0.5, high: 0.5, on: 5.3, tone: 'snow' });
  k.sign({ x: 3133, z: 905, faces: 310, text: 'Loudmouth', number: 41 });
  k.start('loudmouth', {
    x: 3111, z: 900, faces: 127, speed: 16, end: 160,
    lines: [
      'Left: the 1 m lip, then the 4 m one. It is longer than it looks.',
      'Right: the 2 m lip into the 3 m one, a little slower.',
      'Between them runs a lane without lips, all the way to the sand.',
      'Or turn back west before the first one and take Leftovers home.',
    ],
  });
}
