// Soap Street: the tow garden, the washing lines, the dentist and the post office, one after the other.

import { block, kicker, lamp, rail, sign, solid, start, steps } from './hollis-kit.js';
import { GARDEN, SOAP } from './hollis-streets.js';

export function build(k) {
  spool(k);
  clotheslines(k);
  dentist(k);
  sender(k);
}

/** 5. Spool: eight things to slide on in three lanes, easy ones first. The tow runs along the right side of it. */
function spool(k) {
  const a = GARDEN;
  const on = (name, kind, points, o) => rail(k, a, `Spool ${name}`, kind, points, o);
  // The first row: nothing higher than your shins.
  on('1', 'box', [[18, -8, 0.06], [19.5, -8, 0.3], [25, -8, 0.3]], { wide: 0.6 });
  kicker(k, a, 17.3, 0);
  on('2', 'box', [[18, 0, 0.42], [24, 0, 0.42]], { wide: 0.6 });
  kicker(k, a, 17.3, 8);
  on('3', 'flat', [[18, 8, 0.45], [24, 8, 0.45]]);
  // The second row goes up, over and down.
  kicker(k, a, 45.3, -8);
  on('4', 'box', [[46, -8, 0.4], [48, -8, 0.85], [50, -8, 1], [52, -8, 0.85], [54, -8, 0.4]], { soft: true });
  kicker(k, a, 45.3, 0, { up: 0.42, steep: 17 });
  on('5', 'flat', [[46, 0, 0.55], [50, 0, 0.9], [55, 0, 0.35]]);
  kicker(k, a, 45.3, 8);
  on('6', 'log', [[46, 8, 0.45], [54, 8, 0.45]]);
  // The third: the long one, and the bend. A bend turns you by itself, which is half a 270 for free.
  kicker(k, a, 75.3, -5, { up: 0.5, steep: 17 });
  on('7', 'round', [[76, -5, 0.6], [87, -5, 0.6]]);
  kicker(k, a, 75.3, 5, { up: 0.42, steep: 17 });
  on('8', 'box', [[76, 5, 0.5], [79, 5, 0.5], [82, 5.8, 0.5], [84.5, 7.6, 0.5]], { soft: true });
  for (const s of [8, 36, 66, 96]) lamp(k, a, s, -16.5);
  sign(k, a, 4, -12, 'Spool', 5);
  start(k, 'spool', a, 1, 0, {
    speed: 4, end: 100,
    lines: [
      'Left side: a box you ride straight onto, then the rainbow, then the long tube.',
      'Middle: flat box, the one that goes up and down, and out between the last two.',
      'Right side: flat rail, log, and the box with a bend that starts your 270 for you.',
      'The tow beside it takes thirty seconds. Nobody counts laps.',
    ],
  });
}

/** Steel wires from roof to roof, high over two back lanes. North side of Soap Street. */
function clotheslines(k) {
  const a = SOAP;
  const t = 25;
  const made = 'tin';
  // A bank of plowed snow leads up to the first roof.
  solid(k, a, 21, t, 1939.35, { name: 'the way up', half: 4, sunk: 0.25, wall: 3, draw: (p) => p.line(2, -3).arc(15, 12).lineToHeight(3.1).arc(-4, 9).lineTo(22.4) });
  const roofs = [[48, 1942.1, 13], [76, 1940.3, 13], [105, 1938.1, 13]];
  for (const [s, top, long] of roofs) block(k, a, s, t, { name: 'flat roof', long, wide: 9, top, tilt: 4, made });
  const wire = (name, x, points, kind = 'wire', o = {}) => rail(k, a, name, kind, points.map(([s, y]) => [s, t + x, y]), { sea: true, ...o });
  for (const x of [-2.6, 0]) {
    wire('Clothesline', x, [[53, 1941.9], [55.5, 1941.95], [69, 1940.9], [71.5, 1940.72]]);
    wire('Clothesline', x, [[81, 1940.1], [83.5, 1940.15], [98, 1938.75], [100.5, 1938.55]]);
  }
  wire('the plank', 2.8, [[53, 1941.85], [71, 1940.75]], 'box', { wide: 0.7, made: 'wood' });
  wire('the plank', 2.8, [[81, 1940.05], [100, 1938.6]], 'box', { wide: 0.7, made: 'wood' });
  // Whoever falls off the line falls into the snow that came off the roofs.
  for (const s of [62.4, 90.7]) {
    for (const x of [-6, 0, 6]) { const p = a.at(s, t + x); k.lump({ name: 'snow from the roof', x: p.x, z: p.z, faces: a.faces, long: 5.6, wide: 5, high: 1.7, kind: 'dome', made: 'powder', drawn: true }); }
  }
  // What the wind left against the next house. It slows you down before the wall does.
  for (const [s, top] of [[63.5, 1935.1], [92, 1932.9]]) solid(k, a, s, t, top, { name: 'drift', half: 5.5, wall: 2.5, made: 'powder', draw: (p) => p.line(0.2, 4).arc(42, 5).lineToHeight(5.2) });
  // Off the last roof into a bank, and back onto the street.
  solid(k, a, 113.5, t, 1935.9, { name: 'the last bank', half: 5, wall: 3, made: 'powder', draw: (p) => p.line(2, -6).arc(-24, 9).line(13) });
  k.extra({ key: 'clotheslines', name: 'Clotheslines', x: a.at(76, t).x, z: a.at(76, t).z, text: 'Steel wires from roof to roof. The washing was taken in, mostly.' });
  sign(k, a, 14, t + 7, 'Clotheslines');
  start(k, 'clotheslines', a, 2, t, { speed: 11, end: 120, lines: [
    'Up the bank, across both alleys on the wire, off the last roof.',
    'The plank on the right is for people who still have washing to do.',
    'Or change lines over the second alley, wire to wire.',
    'Miss, and you land in what slid off the roof last night. Some people only come for that.',
  ] });
}

const TEETH = 1932.15;

/** 1. The Dentist (snow lies on the steps, packed by the wind: it takes a landing better than stone): seven stairs, a landing, seven stairs. 11 m of handrail with two kinks. */
function dentist(k) {
  const a = SOAP;
  const s0 = 165;
  solid(k, a, s0 - 9, 0, TEETH + 0.28, {
    name: 'The Dentist', half: 5.2, wall: 0.3, made: 'slab', calm: 0.05,
    draw(p) {
      p.line(9, -1.8).mark('top');
      steps(p, 7).line(4.1, -1).mark('landing');
      return steps(p, 7).line(1, -6).arc(-15, 9).line(11);
    },
  });
  // The rail stands left of the middle, so that there is room beside it to jump the whole thing.
  kicker(k, a, s0 - 1.9, -1.2, { up: 0.72, steep: 14, half: 0.8, made: 'hardpack' });
  const y = TEETH;
  rail(k, a, 'The Dentist', 'round', [[s0 - 1.1, -1.2, y + 0.86], [s0 + 0.1, -1.2, y + 0.82], [s0 + 2.2, -1.2, y - 0.37], [s0 + 6.2, -1.2, y - 0.44], [s0 + 8.9, -1.2, y - 1.85]], { sea: true });
  // A wide lip for the gap, a shovel high.
  kicker(k, a, s0 - 0.3, 1.7, { up: 0.32, steep: 12, half: 1.1, name: 'the lip for the gap', made: 'hardpack' });
  // A low concrete ledge on the right, with the same two bends.
  for (const [s, top, long, tilt] of [[s0 + 0.4, y - 0.05, 3.4, 20], [s0 + 4.2, y - 0.72, 4.2, 1], [s0 + 8, y - 1.6, 3.4, 22]]) block(k, a, s, 4.2, { name: 'ledge', long, wide: 0.8, top, tilt, made: 'concrete' });
  kicker(k, a, s0 - 1.25, 4.2, { up: 0.68, steep: 15, half: 0.6, name: 'the way onto the ledge' });
  rail(k, a, 'the dentist’s ledge', 'edge', [[s0 - 1.3, 3.85, y + 0.6], [s0 + 2.1, 3.85, y - 0.66], [s0 + 6.3, 3.85, y - 0.74], [s0 + 9.7, 3.85, y - 2.25]], { sea: true });
  // The office, its porch light, and somewhere for the crowd to stand.
  block(k, a, s0 - 2, 17, { name: 'the dental office', long: 16, wide: 12, top: 1940.5, gable: 24 });
  const p = a.at(s0 - 3, 10.7);
  k.box({ x: p.x, z: p.z, faces: a.faces, long: 2.4, wide: 0.6, high: 0.3, on: 3, tone: 'orange' });
  lamp(k, a, s0 - 4, -11.5);
  lamp(k, a, s0 + 14, -11.5);
  sign(k, a, s0 - 42, -7.5, 'The Dentist', 1);
  start(k, 'dentist', a, s0 - 46, 0, { speed: 8.5, end: 75, lines: [
    'The handrail. Down, flat, down. Two kinks, and he has seen both of them go wrong.',
    'The low ledge on the right has the same bends and less to lose.',
    'Jump all fourteen stairs. You want to be fast, and you want the slope behind them.',
    'Go round on the left and wave.',
  ] });
}

const POST = 1924.2;

/** 3. Return to Sender: the steps of the post office with a down rail on either side, 3 m apart. */
function sender(k) {
  const a = SOAP;
  const s0 = 283;
  const count = 17;
  const long = count * 0.43;
  const fall = count * 0.17;
  solid(k, a, s0 - 8, 0, POST + 0.15, {
    name: 'the post office steps', half: 4.7, wall: 0.3, made: 'slab', calm: 0.05,
    draw: (p) => steps(p.line(8, -1), count, 0.17, 0.43).line(0.8, -8).arc(-15, 9).line(9),
  });
  for (const t of [-1.5, 1.5]) {
    kicker(k, a, s0 - 1.9, t, { up: 0.58, steep: 12, half: 0.7, made: 'hardpack' });
    rail(k, a, t < 0 ? 'Return' : 'Sender', 'round', [[s0 - 1.1, t, POST + 0.72], [s0 + 0.1, t, POST + 0.68], [s0 + long - 0.3, t, POST + 0.56 - fall]], { sea: true });
  }
  kicker(k, a, s0 - 0.3, 0, { up: 0.28, steep: 12, half: 0.5, name: 'the lip between them', made: 'hardpack' });
  // Two stone blocks outside the rails, for people with more time.
  for (const t of [-3.6, 3.6]) {
    block(k, a, s0 + long / 2, t, { name: 'stone', long: long + 1, wide: 0.7, top: POST - fall / 2 + 0.5, tilt: 21.5, made: 'concrete' });
    kicker(k, a, s0 - 0.45, t, { up: 0.42, steep: 13, half: 0.6, name: 'the way onto the stone' });
    rail(k, a, 'stone', 'edge', [[s0 - 0.5, t - Math.sign(t) * 0.3, POST + 0.75], [s0 + long + 0.5, t - Math.sign(t) * 0.3, POST - fall + 0.3]], { sea: true });
  }
  block(k, a, s0 + 1, 17.5, { name: 'the post office', long: 18, wide: 13, top: 1932.5, gable: 22 });
  const p = a.at(s0 + 1, 10.7);
  k.box({ x: p.x, z: p.z, faces: a.faces, long: 7, wide: 0.3, high: 0.9, on: 5, tone: 'dark' });
  // A letter box: taller than it was in the forties, and it has been jumped since.
  block(k, a, s0 + 13.5, 9.5, { name: 'letter box', long: 1, wide: 1, high: 1.1, made: 'steel' });
  lamp(k, a, s0 - 5, -11.5);
  lamp(k, a, s0 + 20, -11.5);
  sign(k, a, s0 - 34, -8, 'Return to Sender', 3);
  start(k, 'sender', a, s0 - 38, 0, { speed: 8, end: 62, lines: [
    'Slide the left rail, hop 3 m across, finish on the right one.',
    'Then climb back up and send it back.',
    'Straight down the middle and over all the steps, if you brought the speed.',
    'The stone blocks outside are wide, low and patient.',
  ] });
}
