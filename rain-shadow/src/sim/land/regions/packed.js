// Snow against a rail. On a mountain most people who meet a log were not looking for it. They come from the side, and
// then it is a wall at the height of their shins. So the wind has filled it up on both sides, and whoever comes across
// rides over it. Those who came for the log still get on at its low end.

import { mapX, mapZ } from '../map.js';
import { ease } from '../shapes.js';

const ROUND = 2.5; // meters: how round the crest of the snow is. Any sharper and it throws people into the rail

/**
 * `r` is what `k.rail` gave back, a straight one. The snow ends `under` meters below its top (skis ride over anything
 * lower than 28 cm) and falls away to both sides by `side` meters per meter.
 */
export function packed(k, r, { under = 0.13, side = 0.36 } = {}) {
  const last = r.count - 1;
  const long = Math.hypot(r.x[last] - r.x[0], r.z[last] - r.z[0]);
  const faces = (Math.atan2(r.x[last] - r.x[0], -(r.z[last] - r.z[0])) * 180) / Math.PI;
  const far = r.x.map((x, i) => Math.hypot(x - r.x[0], r.z[i] - r.z[0])); // along it, seen from above
  const top = (s) => {
    let i = 1;
    while (i < last && far[i] < s) i++;
    const u = Math.min(1, Math.max(0, (s - far[i - 1]) / (far[i] - far[i - 1])));
    return r.y[i - 1] + (r.y[i] - r.y[i - 1]) * u;
  };
  const after = 5; // meters that it goes on behind the end, so you come down on a slope
  k.field({
    name: 'snow against it', x: mapX((r.x[0] + r.x[last]) / 2), z: mapZ((r.z[0] + r.z[last]) / 2), faces, long: long + after * 2, wide: 16, made: 'powder',
    raise(a, t, y) {
      const s = a + long / 2;
      const past = Math.max(0, -s, s - long);
      const high = top(s) - under - side * (Math.sqrt(t * t + ROUND * ROUND) - ROUND) - 0.5 * past;
      return y + ease(high - y + 0.1, 0.2);
    },
  });
  return r;
}
