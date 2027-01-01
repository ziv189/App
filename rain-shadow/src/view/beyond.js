// The land around the map. Nobody can go there, so the skiing knows nothing about it: it is only there to be seen, and to
// keep the horizon where it belongs. The snow side stands in its valley like an island: past the last run the ground sinks
// into the fog (real/sky.js), and the picture all around shows the mountains behind it. On the other side the salt runs out
// into low hills.

import { mapX, mapZ } from '../sim/land/map.js';
import { noise } from '../sim/land/noise.js';
import * as W from '../sim/world.js';

const WEST = -250; // map coordinates: from here on it is made up
const EAST = 6350;
const NORTH = -250;
const SOUTH = 4250;

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** Mountains with crests: -1 to 1, highest along lines. */
const crests = (x, z, kind) => 1 - 3.2 * Math.abs(noise(x, z, kind));

const DEEP = -335; // the valley floor, well below the top of the fog

/** How high the ground is at any place at all, in the game's own coordinates. */
export function beyond(x, z) {
  const y = W.bare(x, z); // off the map it goes on level from the edge
  const X = mapX(x);
  const Z = mapZ(z);
  const over = Math.max(0, WEST - X, X - EAST);
  const along = Math.max(0, NORTH - Z, Z - SOUTH);
  if (over === 0 && along === 0) return y;
  const off = Math.hypot(over, along);
  const east = smooth((X - EAST - 1500) / 4500);
  const hills = y + 330 * east + smooth(off / 1400) * (0.18 + 0.33 * east) * (170 * crests(X / 1900, Z / 1900, 11) + 60 * noise(X / 520, Z / 520, 12));
  const snow = smooth((4900 - X) / 900);
  if (snow === 0) return hills;
  // It never climbs on the way down, and the slope is a little different everywhere.
  const sunk = Math.min(y, DEEP + 18 * noise(X / 300, Z / 300, 12));
  const k = smooth(off / (1150 + 350 * noise(X / 700, Z / 700, 11)));
  return hills + (y + (sunk - y) * k - hills) * snow;
}
