// Snow that is raked by hand and never rolled (`sugar` in numbers.js). The faster you are, the more it holds you back, so
// behind a jump it brings everybody down to nearly the same speed.

import { RAD } from '../../numbers.js';

/** A strip along map points. It is no higher than the snow around it, so it has to be there before anything is built on it. */
export function raked(k, path, wide) {
  for (let i = 1; i < path.length; i++) {
    const [[ax, az], [bx, bz]] = [path[i - 1], path[i]];
    const faces = (Math.atan2(bx - ax, az - bz) / RAD + 360) % 360;
    k.field({ name: 'raked snow', x: (ax + bx) / 2, z: (az + bz) / 2, faces, long: Math.hypot(bx - ax, bz - az) + 2, wide, raise: (s, t, y) => y, made: 'sugar' });
  }
}
