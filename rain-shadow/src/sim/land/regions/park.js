// 3. Salt Lick Park (p.36): the jump park. Wen Adler shapes it every night and talks only in degrees.
//
// Three lines run down the bench side by side, all to the west. In the north the small one: Pinch, Crumbs, Cutlery. In
// the middle the medium one: a hip, a rail section, Shake. South of Pour the big one: The Spill, Second Helping, and
// then along the Splashback into the pipe. They all come out at the foot of Button.

import * as arena from './park-arena.js';
import * as around from './park-around.js';
import * as beside from './park-beside.js';
import * as firstbite from './park-firstbite.js';
import * as jumps from './park-jumps.js';
import * as pipe from './park-pipe.js';
import * as potluck from './park-potluck.js';
import * as rails from './park-rails.js';
import * as roast from './park-roast.js';
import * as snow from './park-snow.js';
import * as seven from './park-seven.js';
import * as south from './park-south.js';
import * as stairs from './park-stairs.js';
import * as ways from './park-ways.js';
import * as woodshed from './park-woodshed.js';

export const name = 'park';

export function shape(k) {
  pipe.shape(k);
  ways.shape(k); // the runs between the spots first, so that the spots themselves win where they meet
  jumps.shape(k);
  ways.after(k);
  rails.shape(k);
  snow.shape(k);
  potluck.shape(k);
  south.shape(k);
  seven.shape(k);
  stairs.shape(k);
  roast.shape(k);
  firstbite.shape(k);
  woodshed.shape(k);
  pipe.shape(k, true);
  arena.shape(k);
  ways.home(k);
}

export function build(k) {
  pipe.build(k);
  arena.build(k);
  jumps.build(k);
  rails.build(k);
  snow.build(k);
  south.build(k);
  seven.build(k);
  stairs.build(k);
  potluck.build(k);
  roast.build(k);
  firstbite.build(k);
  woodshed.build(k);
  ways.build(k);
  beside.build(k);
  around.build(k);
}
