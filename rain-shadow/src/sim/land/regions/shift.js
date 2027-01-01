// 8. The Shift (p.41): a dune field. You go up with the wind.

import { crests, dunes } from './shift-dunes.js';
import { graveyard, payday, quitting } from './shift-faces.js';
import { clockIn, doubleShift, foreman, halfShift, swingShift } from './shift-foreman.js';
import { lunch } from './shift-lunch.js';
import { picket } from './shift-picket.js';
import { zebra } from './shift-zebra.js';

export const name = 'shift';

export function build(k) {
  dunes(k);
  crests(k);
  lunch(k);
  picket(k);
  foreman(k);
  halfShift(k);
  clockIn(k);
  swingShift(k);
  doubleShift(k);
  payday(k);
  quitting(k);
  graveyard(k);
  zebra(k);
}
