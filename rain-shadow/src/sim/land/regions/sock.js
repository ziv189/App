// 7. The Sock Drawer (p.41): steep chutes that come in pairs and pour out onto sand.

import * as Apron from './sock-apron.js';
import * as Hidden from './sock-hidden.js';
import * as Lace from './sock-lace.js';
import * as Overtime from './sock-overtime.js';
import * as Pair from './sock-pair.js';
import * as Places from './sock-places.js';
import * as Thread from './sock-thread.js';

export const name = 'sock';

export function shape(k) {
  Pair.shape(k);
  Apron.shape(k);
  Hidden.shape(k);
  Lace.shape();
  Thread.shape(k);
}

export function build(k) {
  Pair.build(k);
  Apron.build(k);
  Hidden.build(k);
  Lace.build(k);
  Thread.build(k);
  Places.build(k);
  Overtime.build(k);
}
