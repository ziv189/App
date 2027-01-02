// The seven parts of the park: a name, and where it lies. Which places belong to which part is found out from where they
// stand, but for those that are named here. What is written about them on the map is in park.js.

import { mapX, mapZ } from '../../sim/land/map.js';
import { spots } from '../../sim/land/places.js';

/**
 * `in` is [x from, z from, x to, z to] in meters on the map, `also` keys of places that lie somewhere else,
 * and `main` the place that stands for all of it. */
export const ZONES = [
  { key: 'pipes', main: 'sink', name: 'Deep Sink', in: [[1338, 3270, 1575, 3330], [1195, 3345, 1337, 3390]], also: ['sink', 'fingerbowl', 'splashback'] },
  { key: 'stairs', main: 'stairs', name: 'The Servants’ Stairs', in: [[1090, 2960, 1430, 3180], [1310, 3391, 1480, 3450]], also: ['cutlery', 'grinder', 'stool', 'cellar'] },
  { key: 'air', main: 'lastcall', name: 'Big Air', in: [[1480, 3700, 2400, 3800], [1580, 3120, 2010, 3408]], also: ['pour', 'shake', 'spill', 'second', 'lastcall', 'lastorders', 'roast'] },
  { key: 'lanes', main: 'starters', name: 'Four Lanes', in: [[1180, 3490, 2260, 3700], [1560, 3409, 1680, 3470], [1600, 2990, 1780, 3050]], also: ['pinch', 'bag', 'firstbite', 'starters', 'mains', 'flambe', 'divider'] },
  { key: 'arena', main: 'bakeoff', name: 'The Bake-Off', in: [[1095, 3185, 1337, 3344]], also: ['bakeoff', 'bigrun', 'cherry'] },
  { key: 'courses', main: 'seven', name: 'Seven Courses', in: [[1400, 3801, 2400, 3960], [1240, 3720, 1479, 3860]], also: ['seven', 'potluck'] },
  { key: 'shed', main: 'woodshed', name: 'The Woodshed', in: [[1085, 2695, 1810, 2959]], also: ['woodshed', 'kindling', 'spaghetti'] },
];

/** How hard a lane is, and the color it has everywhere: on the map, on its flags and on its sign. */
export const LEVELS = { firstbite: 'green', starters: 'blue', mains: 'red', flambe: 'black' };
export const LEVEL_WORDS = { green: 'Green, for the very first time', blue: 'Blue, easy', red: 'Red, medium', black: 'Black, hard' };

/** What the sheet of the park shows, in meters on the map. */
export const PARK = { x0: 640, z0: 2640, x1: 2610, z1: 3948 };
/** Further up everything belongs to other parts of the mountain. */
export const inPark = (X, Z) => X > 1050 && X < 2250 && Z > PARK.z0 && Z < PARK.z1;

/** The nearest of the seven: whatever lies between them belongs to one of them as well. */
function nearest(X, Z) {
  let best = ZONES[0];
  let least = Infinity;
  for (let i = 0; i < ZONES.length; i++) {
    for (let k = 0; k < ZONES[i].in.length; k++) {
      const box = ZONES[i].in[k];
      const far = Math.hypot(Math.max(box[0] - X, 0, X - box[2]), Math.max(box[1] - Z, 0, Z - box[3]));
      if (far < least) {
        least = far;
        best = ZONES[i];
      }
    }
  }
  return best;
}

/** The part of the park that a place on the map belongs to. */
export const zoneOf = (key, X, Z) => ZONES.find((z) => z.also.includes(key)) ?? nearest(X, Z);

/** What the place is called where you are, in the game's own meters: a part of the park, or a region of the mountain. */
export function whereAt(x, z) {
  const X = mapX(x);
  const Z = mapZ(z);
  if (inPark(X, Z)) return nearest(X, Z).key;
  let best = '';
  let least = Infinity;
  for (let i = 0; i < spots.length; i++) {
    const far = (spots[i].X - X) ** 2 + (spots[i].Z - Z) ** 2;
    if (far < least) {
      least = far;
      best = spots[i].region;
    }
  }
  return best;
}
