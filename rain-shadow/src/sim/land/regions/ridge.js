// 6. The Ridge (p.38): the spine of the map, white on one side and gold on the other. Both radio stations come in at once
// up here and fight.
//
//   ridge-north.js   Static, Long Wave, Dead Air, Loudmouth: from Static Hut down into the pass
//   ridge-top.js     The Bell and The Hem: the summit, and the cornice from there north into the same pass
//   ridge-south.js   Crosstalk, Hung Out to Dry, The Pegs: from the summit south past Peg Hut

import * as north from './ridge-north.js';
import * as south from './ridge-south.js';
import * as top from './ridge-top.js';

export const name = 'ridge';

export function shape(k) {
  north.shape(k);
  top.shape(k);
  south.shape(k);
}

export function build(k) {
  north.build(k);
  top.build(k);
  south.build(k);
}
