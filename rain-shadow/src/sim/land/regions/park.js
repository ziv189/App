// 3. Salt Lick Park (p.36): the jump park. Wen Adler shapes it every night and talks only in degrees.
//
// Three lines run down the bench side by side, all to the west. In the north the small one: Pinch, Crumbs, Cutlery. In
// the middle the medium one: a hip, a rail section, Shake. South of Pour the big one: The Spill, Second Helping, and
// then along the Splashback into the pipe. They all come out at the foot of Button.

import * as around from './park-around.js';
import * as beside from './park-beside.js';
import * as jumps from './park-jumps.js';
import * as potluck from './park-potluck.js';
import * as rails from './park-rails.js';
import * as snow from './park-snow.js';
import * as south from './park-south.js';
import * as ways from './park-ways.js';

export const name = 'park';

export function shape(k) {
  ways.shape(k); // the runs between the spots first, so that the spots themselves win where they meet
  jumps.shape(k);
  ways.after(k);
  rails.shape(k);
  snow.shape(k);
  potluck.shape(k);
  south.shape(k);
  // The floor of the pipe has to fall evenly, or nobody gets six hits out of it.
  k.line({ name: 'under Deep Sink', x: 1540, z: 3300, faces: 270, half: 26, blend: 26, draw: (p) => p.line(210, -18) });
}

export function build(k) {
  k.pipe({ name: 'Deep Sink', path: [[1515, 3300], [1335, 3300]], floor: 7.2, r: 6.2, high: 6.7, steep: 80, deck: 4, more: [18, 0] });
  k.start('sink', {
    x: 1531, z: 3300, faces: 270, speed: 7.5, end: 191, // its walls already rise on both sides, so even a stick held from the first moment stays inside
    lines: ['Wall to wall, six hits, and every one a bit higher.', 'Straight down the floor, if you only want to look.', 'Along the left deck and drop in halfway.'],
  });
  jumps.build(k);
  rails.build(k);
  snow.build(k);
  south.build(k);
  potluck.build(k);
  ways.build(k);
  beside.build(k);
  around.build(k);
}
