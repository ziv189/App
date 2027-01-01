// The south end of town: the wall under the station, a household on the street, a hedge, and the plow.

import { block, kicker, lamp, rail, sign, solid, start } from './hollis-kit.js';
import { HEDGE, LANE, PLOW, SALE } from './hollis-streets.js';

export function build(k) {
  stationWall(k);
  yardSale(k);
  hedge(k);
  plowGap(k);
}

/** 4. Station Wall: 5 m of concrete in a long bend to the left. The bend holds you on it. The clock is four minutes slow. */
function stationWall(k) {
  const a = LANE;
  const R = 50;
  const turn = 62;
  const foot = a.at(78, 3.5);
  // Around a point 50 m to the left of where it starts.
  const mid = a.at(78, 3.5 - R);
  const bend = (deg, off = 0) => {
    const w = ((a.faces - deg + 90) * Math.PI) / 180; // from the middle to the wall
    return [mid.x + Math.sin(w) * (R + off), mid.z - Math.cos(w) * (R + off)];
  };
  const before = a.at(66, 3.5);
  const path = [[before.x, before.z], [foot.x, foot.z]];
  for (let d = 8; d <= turn; d += 9) path.push(bend(d));
  k.sweep({
    name: 'Station Wall', path, step: 1.5, from: 0,
    // Behind it lies what the shovels threw over from the platform. That is where you land if you overdo it.
    made: (s, t) => (t > 8.4 ? 'powder' : 'concrete'),
    // It rises out of the snow at both ends, so you are never in front of its cut side.
    scale: (s, long) => Math.min(1, Math.max(0, s / 15), Math.max(0, (long - s) / 9)),
    section: (p) => p.arc(75, 5.2).lineToHeight(5).line(2.6, 0).lineToHeight(0, -32),
  });
  const c = bend(30, 6.2);
  k.box({ x: c[0], z: c[1], faces: a.faces - 30 + 90, long: 0.5, wide: 1.9, high: 1.9, on: 0.9, tone: 'snow' });
  k.box({ x: c[0], z: c[1], faces: a.faces - 30 + 90, long: 0.4, wide: 0.4, high: 0.95, on: 0, tone: 'dark' });
  // The old mouth of the tunnel, bricked up since the new one opened. Only to look at.
  const m = bend(52, 5.1);
  k.box({ x: m[0], z: m[1], faces: a.faces - 52 + 90, long: 0.4, wide: 7, high: 1.1, on: 0, tone: 'dark' });
  for (const s of [30, 62]) lamp(k, a, s, -12.5);
  sign(k, a, 28, 9, 'Station Wall', 4);
  start(k, 'stationwall', a, 22, -4, { speed: 10, end: 110, lines: [
    'Lean right and ride up it. The bend to the left keeps you there as long as you are quick.',
    'Tap the clock at the top. It is four minutes slow and everybody has given up on it.',
    'All the way over the lip and back in, like a pipe with only one side.',
    'Or stay at the foot and use it as the fastest corner in town.',
  ] });
}

/** Somebody has put a whole household out on the street. Everything is still for sale. */
function yardSale(k) {
  const a = SALE;
  const slide = (name, kind, points, o) => rail(k, a, name, kind, points, o);
  const look = (s, t, o) => { const p = a.at(s, t); k.box({ x: p.x, z: p.z, faces: a.faces, tone: 'wood', ...o }); };

  // The sofa: seat for three, arm rests gone.
  kicker(k, a, 17.2, -4, { up: 0.36, half: 0.8, name: 'rug over a heap of snow' });
  slide('the sofa', 'box', [[18, -4, 0.45], [21.4, -4, 0.45]], { wide: 1.1, made: 'wood' });
  look(19.7, -4.75, { long: 3.4, wide: 0.35, high: 1, tone: 'orange' });
  // Dinner for twenty-two.
  kicker(k, a, 29, 3.2, { up: 0.62, steep: 18, name: 'the good carpet' });
  slide('the long dinner table', 'box', [[30, 3.2, 0.75], [43, 3.2, 0.75]], { wide: 1, made: 'wood' });
  for (let s = 32; s < 43; s += 3) { look(s, 4.3, { long: 0.45, wide: 0.45, high: 0.9 }); look(s + 1.4, 2.1, { long: 0.45, wide: 0.45, high: 0.9 }); }
  // The bathtub lies upside down, which is the right way up for this.
  const tub = a.at(39, -4);
  k.lump({ name: 'the bathtub', x: tub.x, z: tub.z, faces: a.faces, long: 2.6, wide: 1.5, high: 0.95, kind: 'dome', made: 'steel' });
  // The lid of the piano is a takeoff, and the bed is 7 m further on for a reason.
  kicker(k, a, 58, 0, { up: 1.05, steep: 21, half: 1.1, name: 'the lid of the piano', made: 'wood' });
  for (const t of [-1.75, 1.75]) block(k, a, 57, t, { name: 'the piano', long: 1.7, wide: 0.6, high: 1.25, made: 'wood' });
  const bed = a.at(67, 0);
  k.lump({ name: 'the bed', x: bed.x, z: bed.z, faces: a.faces, long: 4, wide: 2.6, high: 0.9, kind: 'hill', made: 'powder' });
  // White goods.
  kicker(k, a, 78.2, 3.8, { up: 0.5, half: 0.8 });
  slide('the fridge', 'box', [[79, 3.8, 0.65], [81.2, 3.8, 0.65]], { wide: 0.8, made: 'steel' });
  slide('the other fridge', 'box', [[82.6, 3.8, 0.65], [84.8, 3.8, 0.65]], { wide: 0.8, made: 'steel' });
  kicker(k, a, 79.2, -3.6, { up: 0.34, half: 0.8 });
  slide('a rolled-up carpet', 'log', [[80, -3.6, 0.42], [87, -3.6, 0.42]]);
  // A wardrobe on its back, leaning on a smaller one.
  kicker(k, a, 99.2, -0.5, { up: 0.75, steep: 20 });
  slide('the wardrobe', 'box', [[100, -0.5, 0.9], [103, -0.5, 1.05], [108, -0.5, 0.3]], { wide: 1, made: 'wood' });
  for (const [s, t] of [[50, 6.4], [53, 7], [92, -6.8], [95, 6.6], [110, 6.8]]) look(s, t, { long: 0.9, wide: 0.7, high: 0.6 });
  // Mattresses at the end. Free to whoever can carry them.
  for (const [s, t] of [[119, 3], [121, -3]]) { const p = a.at(s, t); k.lump({ name: 'mattresses', x: p.x, z: p.z, faces: a.faces, long: 3.6, wide: 2.4, high: 1, kind: 'dome', made: 'powder' }); }
  for (const s of [12, 48, 90, 126]) lamp(k, a, s, 11);
  const p = a.at(58, 0);
  k.extra({ key: 'yardsale', name: 'Yard Sale', x: p.x, z: p.z, text: 'A sofa, a bathtub, a piano, a bed, two fridges. Everything must go.' });
  sign(k, a, 4, -7, 'Yard Sale');
  start(k, 'yardsale', a, 1, 0, { speed: 7, end: 140, lines: [
    'Left: sofa, bathtub, carpet.',
    'Right: dinner table, both fridges without touching the floor between them.',
    'Middle: off the lid of the piano, into the bed.',
    'The wardrobe is for everybody, and after it there are mattresses.',
  ] });
}

/** 6. Mrs. Vance's Hedge: 3 m of quarter pipe, 41 years of hedge, and she is at home. */
function hedge(k) {
  const a = HEDGE;
  const s0 = 116;
  const floor = 1906.6;
  solid(k, a, s0, 0, floor, { name: 'Mrs. Vance’s Hedge', half: 9, wall: 3.4, draw: (p) => p.line(1, -2).arc(76, 3.95).mark('lip').line(1.8, 0) });
  block(k, a, s0 + 7.6, 0, { name: 'the hedge', long: 1.3, wide: 22, top: floor + 3 + 1.5, made: 'wood' });
  block(k, a, s0 + 19, -1, { name: 'Mrs. Vance’s house', long: 11, wide: 15, top: 1914.5, gable: 28 });
  // Two low banks lead in from the sides, for whoever would rather carve along it than go straight at it.
  const l = a.at(s0 - 13, -7.5);
  k.lump({ name: 'bank', x: l.x, z: l.z, faces: a.faces + 20, long: 7, wide: 3.4, high: 1.1, kind: 'hill', made: 'groomed' });
  // Her garden fence is exactly as high as she could get permission for.
  kicker(k, a, 59, 5.5, { up: 0.5 });
  rail(k, a, 'the garden fence', 'flat', [[59.8, 5.5, 0.62], [68, 5.5, 0.62], [74, 5.5, 0.4]]);
  const r = a.at(40, -3);
  k.lump({ name: 'a buried wheelbarrow', x: r.x, z: r.z, faces: a.faces, long: 4.2, wide: 3, high: 0.9, kind: 'hill', made: 'hardpack' });
  lamp(k, a, 52, -12.5);
  lamp(k, a, s0 - 4, -12);
  sign(k, a, 78, 8.5, 'Mrs. Vance’s Hedge', 6);
  start(k, 'hedge', a, 72, 0, { speed: 9.5, end: 52, lines: [
    'Straight up, turn around above it, straight down. Never touch it.',
    'Come in from the left bank, slash along the top and leave to the right.',
    'Hand on the lip, skis over the hedge. She has a word for that.',
    'The way out is to the right, down River Street to the laundry.',
  ] });
}

/** 7. Plow Gap: bank to bank over the main road, 12 m, and the plow comes by underneath. */
function plowGap(k) {
  const a = PLOW;
  solid(k, a, 281, 0, 1915.3, { name: 'Plow Gap', half: (s) => 3.2 + Math.max(0, 1 - s / 16) * 1.5, wall: 0.5, draw: (p) => p.line(12, -1).arc(24, 16).mark('lip') });
  const lip = 281 + 12 + 16 * (Math.sin((24 * Math.PI) / 180) + Math.sin(Math.PI / 180));
  // The bank on the other side: steep toward the road, a round top, and down.
  solid(k, a, lip + 8.2, 0, 1913, { name: 'the far bank', half: 5.6, wall: 2.5, draw: (p) => p.line(0.3, 30).arc(44, 2).lineToHeight(1.95).arc(-3, 2.2).line(0.8).mark('knuckle').arc(-26, 7).line(9) });
  // A smaller one to the left of it: 8 m, and nothing parked under it.
  solid(k, a, 289, -16, 1914.55, { name: 'the small gap', half: 1.9, wall: 0.5, draw: (p) => p.line(6, -3).arc(19, 12) });
  solid(k, a, 306, -16, 1913, { name: 'the small bank', half: 3, wall: 1, draw: (p) => p.line(0.2, 20).arc(36, 2).lineToHeight(0.9).arc(-3, 2.5).line(1).arc(-22, 10).line(9) });
  // The town's water main crosses the road on the right. They wrapped it against the frost, but not on top.
  solid(k, a, 286, 6.4, 1914.9, { name: 'the way onto the pipe', half: 1.3, wall: 0.4, draw: (p) => p.line(8, -2).arc(15, 12).line(0.6) });
  rail(k, a, 'the water main', 'round', [[299.3, 6.4, 1915.35], [301, 6.4, 1915.7], [314, 6.4, 1915.5], [317, 6.4, 1914.6]], { sea: true, wide: 0.3 });
  // The plow does its rounds on the main road and is under the gap twice in two minutes.
  k.mover({
    name: 'the plow', look: 'plow', path: [[628, 2145], [640, 2217], [662, 2300], [676, 2372], [668, 2450], [655, 2530]],
    long: 6.4, wide: 2.5, high: 2.3, takes: 50, wait: 5, back: 'turn', start: 0.14, made: 'steel',
  });
  for (const [s, t] of [[262, 19], [296, -21], [334, 19]]) lamp(k, a, s, t);
  const line = (s, half, mid = 0) => [a.at(s, mid - half), a.at(s, mid + half)].map((p) => [p.x, p.z]);
  k.dye({ points: line(lip - 0.35, 3) });
  k.dye({ points: line(lip + 12, 5.5) });
  sign(k, a, 236, 15, 'Plow Gap', 7);
  // The run-in comes down out of the forest. Two rollers and a log keep you awake.
  for (const s of [60, 74]) k.ramp({ name: 'roller', x: a.at(s).x, z: a.at(s).z, faces: a.faces, half: 6, wall: 3, draw: (p, lean) => p.arc(lean + 9, 14).arc(lean - 11, 14).arc(lean, 14) });
  kicker(k, a, 111, 6, { up: 0.36 });
  rail(k, a, 'a log nobody wanted', 'log', [[111.8, 6, 0.45], [121, 6, 0.45]]);
  start(k, 'plowgap', a, 196, 0, { speed: 13.5, end: lip - 196 + 42, gate: [1062, 2365], lines: [
    'Bank to bank, 12 m. Wait for the plow and clear it while it is underneath you.',
    'The small gap on the left is 8 m and has nothing under it but road.',
    'The water main on the right goes across as well, if you can stay on it.',
    'Or stop on the road and let the plow come. It has right of way.',
  ] });
}
