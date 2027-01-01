// 9. Dry Hollis and the Saltworks (p.42): belts, hoppers, a rail yard and a dead cinema.

import * as Cinema from './dry-cinema.js';
import * as Hopper from './dry-hopper.js';
import * as Pile from './dry-pile.js';
import * as Town from './dry-town.js';
import * as West from './dry-west.js';
import * as Yard from './dry-yard.js';

export const name = 'dry';

export function shape(k) {
  West.shape(k);
}

export function build(k) {
  Pile.build(k);
  Yard.build(k);
  Hopper.build(k);
  West.build(k);
  Cinema.build(k);
  Town.build(k);
}
