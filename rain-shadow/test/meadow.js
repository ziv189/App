// Snow that belongs to the tests. A flat piece of it, groomed: 260 m long, 150 m wide, skied to the west. It lies in the forest far
// below the park, where nobody builds, and it is only there while a test is running. Whatever needs nothing but snow is
// tried here, because on the map somebody puts a ramp on every flat spot sooner or later.

import { makeKit } from '../src/sim/land/kit.js';
import { gx, gz } from '../src/sim/land/map.js';
import { ground, startOver } from '../src/sim/land/mountain.js';
import * as W from '../src/sim/world.js';

const MIDDLE = { x: 640, z: 3800 };
const WEST = 270;
export const k = makeKit({ height: W.height, ground }, 'meadow');
k.level({ name: 'meadow', ...MIDDLE, faces: WEST, long: 260, wide: 150, blend: 30, groomed: true });
// And a slope without anything on it, for whoever wants to do the same thing for a whole minute.
k.line({ name: 'the white hill', x: 900, z: 3500, faces: WEST, half: 40, blend: 30, fit: false, draw: (p) => p.line(620, -7) });
startOver();

/** The top of that slope on the map. */
export const HILL = [890, 3500];
/** The upper end of it on the map, with a few meters behind you... */
export const TOP = [MIDDLE.x + 125, MIDDLE.z];
/** ...and a point that is `down` meters further and `side` to the south, in the game's own coordinates. */
export const meadow = (down = 0, side = 0) => ({ x: gx(TOP[0] - down), z: gz(TOP[1] + side) });
