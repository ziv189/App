// Where you arrive at each place of the Sock Drawer, what there is to do, and the few things that stand around.

import { curve } from '../frames.js';
import * as Overtime from './sock-overtime.js';
import { way } from './sock-apron.js';
import { spot } from './sock-ground.js';
import { lace } from './sock-lace.js';
import { LEFT, RIGHT } from './sock-pair.js';
import { thread } from './sock-thread.js';

export function build(k) {
  const left = curve(LEFT, 5);
  const right = curve(RIGHT, 5);
  const last = Overtime.shape.crests[4][0];

  k.extra({ key: 'shoelace', name: 'Shoelace', x: 3190, z: 3020, text: 'A ledge that crosses two chutes, turns round and comes back. Four pieces of it are missing.' });
  k.extra({ key: 'loosethread', name: 'The Loose Thread', x: 3898, z: 1880, text: '800 m of old snow lying in the sand. It starts at the needle, and nobody cut it off.' });
  k.extra({ key: 'patch', name: 'The Patch', x: 3800, z: 1650, text: 'Sand sewn onto snow: a gold wall, and a white lip with a gold landing.' });

  k.start('leftsock', {
    ...spot(left, 8), speed: 5, end: 430,
    lines: [
      'Check your speed for two thirds, then point it. The mouth opens onto the sand.',
      'Point it from the top. That is 170 km/h, and nobody has to know.',
      'Halfway down the rib is open: keep right, take the lip, and finish in Right Sock.',
      'Do not stop. Sand, five steps, the pond: that is the Handshake.',
    ],
  });
  k.start('rightsock', {
    ...spot(right, 10), speed: 5, end: 420,
    lines: [
      'Six meters wide where it counts, then it lets go of you.',
      'Ride up the left wall and the right wall in turn.',
      'Below the walls, go left across the open snow and join the Long Apron.',
      'Stay right and let the slope take you to the low end of Overtime.',
    ],
  });
  k.start('lostsock', {
    x: 3173, z: 2585, faces: 111, speed: 4, end: 370,
    lines: [
      'It looks like a wall of rock. It is two walls, with a way in between them.',
      'Three big folds in deep snow, left, right, left.',
      'The cuff on the left side throws you 60 m.',
      'Straight on, the other thread takes you to the tunnel.',
    ],
  });
  k.start('needle', {
    x: 3423, z: 1541, faces: 90, speed: 5, end: 190,
    lines: [
      'Straight in, straight out. The eye is 2.2 m wide.',
      'Ride up onto the left wall and drop off its end.',
      'Out of the eye, a little to the right: the thimble, and a long way down.',
      'Or go round it. Nobody will say anything.',
    ],
  });
  k.start('costume', {
    ...spot(way, 30), speed: 12, end: 130,
    lines: [
      'Straight down the middle, weight back before the first gold stripe.',
      'Over the rolls on either side: white, gold, white, gold.',
      'The lip on the right leaves from snow and lands on sand.',
    ],
  });
  k.start('apron', {
    ...spot(way, 136), speed: 20, end: 300,
    lines: [
      'Stand still and let it run. 400 m, 30 degrees, 100 km/h.',
      'The pocket on the left: a second and a half over the sand.',
      'Ride the seam along the right edge and drop off its steep side.',
    ],
  });
  k.start('overtime', {
    ...spot(way, 360), speed: 24, end: last + 165,
    lines: [
      'Down the middle: five crests, five times two seconds.',
      'Pop all five: longer in the air, and harder on the knees.',
      '60 m to either side the same steps are only rolls.',
      'Arrive as fast as you like. Every face is long enough.',
    ],
  });
  k.start('shoelace', {
    ...spot(lace, 5), speed: 7, end: 520,
    lines: [
      'Jump all four eyelets.',
      'Roll through the holes instead. They are soft inside.',
      'High round the bow at the bottom, then back below yourself.',
      'The aglet is the rail after the second hole, on the left.',
    ],
  });
  k.start('loosethread', {
    ...spot(thread, 12), speed: 12, end: 330,
    lines: [
      'Stay on the white and never brake.',
      'Carve up the gold on both sides. It slows you, so choose.',
      'Four humps and one old fence rail on the way to Overtime.',
    ],
  });
  k.start('patch', {
    ...spot(thread, 72), speed: 12, end: 290,
    lines: [
      'Up the gold wall on the left and back down onto white.',
      'The lip on the right: take off white, land gold.',
      'Both, without a turn in between.',
      'Or stay in the white and go past. The thread goes on for 500 m.',
    ],
  });

  const board = (number, text, p, off) => {
    const at = k.from(p.x, p.z, p.faces, 0, off);
    k.sign({ x: at.x, z: at.z, faces: p.faces + 180, text, number });
  };
  board(44, 'Left Sock', spot(left, 26), -17);
  board(45, 'Right Sock', spot(right, 30), 17);
  board(46, 'Lost Sock', { x: 3290, z: 2638, faces: 85 }, 20); // you only read it once you have found it
  board(47, 'Darning Needle', { x: 3432, z: 1541, faces: 90 }, 12);
  board(48, 'Costume Change', spot(way, 62), -24);
  board(49, 'The Long Apron', spot(way, 168), -54);
  board(50, 'Overtime', spot(way, 396), -44);
  board(0, 'Shoelace', spot(lace, 14), -9);
  board(0, 'The Loose Thread', spot(thread, 40), -19);
  board(0, 'The Patch', spot(thread, 98), 18);

  // A washing line between the two chutes with one sock on it. The other one hangs where you would never look.
  line(k, [3226, 2036], [3231, 2054]);
  line(k, [3484, 2598], [3487, 2612]);

  // Overtime is lit from both ends of the first and the last step, for whoever works late.
  for (const s of [-30, last - 30]) {
    for (const t of [-118, 118]) {
      const [x, z] = Overtime.point(s, t);
      k.post({ name: 'lamp', x, z, high: 10, trunk: 0.14 });
      k.box({ x, z, faces: Overtime.AT.faces, long: 0.5, wide: 1.6, high: 0.5, on: 10, tone: 'dark' });
    }
  }
  for (const [s] of Overtime.shape.crests) k.dye({ points: [-20, 0, 20].map((t) => Overtime.point(s - (t * t) / 700 - 0.5, t)), wide: 0.3 });
}

function line(k, a, b) {
  for (const [x, z] of [a, b]) k.post({ name: 'post', x, z, high: 2.6, trunk: 0.06, tone: 'wood' });
  k.wire({ points: [[...a, 2.4], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2.25], [...b, 2.4]] });
  k.box({ x: (a[0] * 2 + b[0]) / 3, z: (a[1] * 2 + b[1]) / 3, faces: 90, long: 0.08, wide: 0.35, high: 0.9, on: 1.4, tone: 'snow' });
}
