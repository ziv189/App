// 5. Cold Storage (p.37): a north-facing bowl with cliffs, spines and one gap that should not exist.
//
// Three ways down. The Cold Wash (p.9) runs down the south side: Freezer Door, Three Shelves, Popsicle, The Crisper,
// Brain Freeze. The quiet one comes from the pass: The Scoop, Leftovers, Ice Tray. Freezer Burn lies south of both.

import * as burn from './cold-burn.js';
import * as ground from './cold-ground.js';
import * as links from './cold-links.js';
import * as low from './cold-low.js';
import * as north from './cold-north.js';
import * as up from './cold-up.js';

export const name = 'cold';

export const shape = (k) => ground.shape(k);

export function build(k) {
  up.build(k);
  north.build(k);
  low.build(k);
  burn.build(k);
  links.build(k);
}
