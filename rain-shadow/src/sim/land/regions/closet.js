// 4. The Linen Closet (p.36): old spruce forest growing on boulders.

import * as low from './closet-low.js';
import * as mid from './closet-mid.js';
import * as top from './closet-top.js';
import * as ways from './closet-ways.js';

export const name = 'closet';

const parts = [top, mid, low, ways];

export function shape(k) {
  for (const p of parts) p.shape(k);
}

export function build(k) {
  for (const p of parts) p.build(k);
}
