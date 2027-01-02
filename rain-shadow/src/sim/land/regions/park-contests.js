// Where the competitions of the Bake-Off begin and end. The gates and the arch are built in park-arena.js, and event.js
// watches who skis through them. Only numbers in here, so that both can read it.
//
// All x and z are map meters. `half` is how far the posts stand from the middle.

/** The gate on the shelf above Deep Sink. */
export const TOP = { x: 1596, z: 3288, faces: 270, half: 4.5 };
/** The gate of the big run stands beside the lane of The Spill, so that nobody starts a competition by mistake. */
export const FAR = { x: 2092, z: 3394, faces: 270, half: 3.2 };
/** You are through once you are between the fences. */
export const ARCH = { x: 1146, z: 3288, faces: 270, half: 25 };

/** `full`: how many things a whole run has in it. `pause`: how many seconds may lie between two of them. */
export const CONTESTS = [
  { key: 'bakeoff', name: 'The Pipe', gate: TOP, arch: ARCH, full: 6, pause: 3 },
  { key: 'bigrun', name: 'The Big Run', gate: FAR, arch: ARCH, full: 8, pause: 7 },
];
