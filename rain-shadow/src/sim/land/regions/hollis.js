// 1. Hollis (p.34): a steep salt-company town of stairs, loading docks and tin roofs. Street skiing lives here.

import { build as houses } from './hollis-houses.js';
import { build as middle } from './hollis-middle.js';
import { build as north } from './hollis-north.js';
import { build as small } from './hollis-small.js';
import { build as south } from './hollis-south.js';
import { shape as streets } from './hollis-streets.js';

export const name = 'hollis';

export function shape(k) {
  streets(k);
}

export function build(k) {
  north(k);
  middle(k);
  south(k);
  small(k);
  houses(k);
}
