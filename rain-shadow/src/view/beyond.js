// The land around the map. Nobody can go there, so the skiing knows nothing about it: it is only there to be seen from
// The Bell, and to keep the horizon where it belongs. "One simple ring around the map" (p.18), in gray: on past the
// Coldwater the next range begins, and behind the salt the plain runs out into low hills.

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

/** How high the ground is at any place at all, in the game's own coordinates. */
export function beyond(x, z) {
  const y = W.bare(x, z); // off the map it goes on level from the edge
  const X = mapX(x);
  const Z = mapZ(z);
  const over = Math.max(0, WEST - X, X - EAST);
  const along = Math.max(0, NORTH - Z, Z - SOUTH);
  if (over === 0 && along === 0) return y;
  const k = smooth(Math.hypot(over, along) / 1400);
  const west = smooth((WEST - X) / 3600);
  const east = smooth((X - EAST - 1500) / 4500);
  // The snow side and the ridge go on to the north and south, rougher than the plain.
  const wild = 0.18 + 0.82 * Math.max(west, east * 0.4, smooth((4700 - X) / 900));
  return y + 620 * west + 330 * east + k * wild * (170 * crests(X / 1900, Z / 1900, 11) + 60 * noise(X / 520, Z / 520, 12));
}
