// 44. Left Sock and 45. Right Sock (p.41, p.56): two chutes of 44 degrees with walls of rock, and one gap in the rib
// between them. Left Sock is the first 440 m of the Handshake, so its floor is as smooth as a groomer could get it.

import { gx, gz, mapX, mapZ, ROCKS } from '../map.js';
import { rock, shaping } from '../mountain.js';
import { noise } from '../noise.js';
import { curve } from '../frames.js';
import { lipOn, smooth, spot, steps, strew } from './sock-ground.js';

export const LEFT = [[3240, 1926], [3290, 1949], [3345, 1969], [3430, 2000], [3520, 2033], [3600, 2061], [3640, 2078]];
export const RIGHT = [[3222, 2158], [3290, 2160], [3370, 2160], [3460, 2166], [3550, 2186], [3625, 2216], [3700, 2250]];

// How far apart the walls stand at their feet, by meters along the floor.
const leftWide = steps([[40, 26], [110, 16], [170, 14], [215, 8.5], [265, 8.5], [350, 18]]);
const rightWide = steps([[30, 24], [110, 11], [165, 6.5], [215, 6.5], [250, 13], [330, 24]]);

const RIB = ROCKS.find((r) => r[2] === 2115);

/** The lower half of the rib between them has to go, or nobody could get across. */
function cutRib() {
  shaping.push({
    name: 'the cut rib', x0: gx(3380), x1: gx(3670), z0: gz(RIB[2] - 60), z1: gz(RIB[2] + 60),
    over: () => (x, z, y) => {
      const X = mapX(x);
      const Z = mapZ(z);
      return y - rock(X, Z) * (13 + 4 * noise(X / 17, Z / 17, 5)) * smooth((X - 3385) / 40);
    },
  });
}

/** A strip of the chute's floor moved sideways: where the foot of a wall runs, every 12 m. `side` 1 is the right one. */
export function foot(c, wide, side, from, to) {
  const at = [];
  for (let s = from; s <= to + 0.1; s += (to - from) / Math.round((to - from) / 12)) {
    const i = Math.min(c.count - 1, Math.round(s / c.step));
    const off = (side * wide(s)) / 2;
    at.push([mapX(c.x[i] - c.fz[i] * off), mapZ(c.z[i] + c.fx[i] * off)]);
  }
  return side > 0 ? at.reverse() : at; // the wall is always on the left of its path
}

/** Rock on the left of a path, `high` meters, with a foot you can carve on and a back you can walk down. */
export function wall(k, { name, path, high, steep = 60, r = 2.6, fade = 12, rough = 0.28, top = 1.8, scale = null, made = null }) {
  const bend = r * (1 - Math.cos((steep * Math.PI) / 180));
  const from = -(high / Math.tan((46 * Math.PI) / 180) + top + (high - bend) / Math.tan((steep * Math.PI) / 180) + r * Math.sin((steep * Math.PI) / 180));
  return k.sweep({
    name, path, step: 3, from, fade,
    section: (pen) => pen.lineToHeight(high, 46).line(top, 0).lineToHeight(bend, -steep).arc(0, r),
    scale: scale || ((s) => 1 + rough * noise(s / 14, high, name.length)),
    made: made || ((s, t) => (t > -1.6 ? 'slab' : 'rock')),
  });
}

export function shape(k) {
  cutRib();
  k.run({ name: 'Left Sock', path: LEFT, half: 9, blend: 18, calm: 45, groomed: false });
  k.run({ name: 'Right Sock', path: RIGHT, half: 8, blend: 20, calm: 45, groomed: false });
}

// The gap in the rib, in meters along Left Sock.
export const GAP = [150, 200];


export function build(k) {
  strew({ name: 'snow where the rib was', path: [[3392, 2112], [3660, 2122]], half: 42, made: 'slab' });
  strew({ name: 'Left Sock', path: LEFT, half: 13, made: 'slab' });
  strew({ name: 'Right Sock', path: RIGHT.slice(0, 6), half: 12, made: 'slab' });
  const l = curve(LEFT, 5);
  const r = curve(RIGHT, 5);
  const jump = spot(l, 152, 8.5);
  strew({ name: 'deep snow behind the rib', path: [[3415, 2018], [3475, 2080], [3540, 2140]], half: 34, made: 'powder' });
  wall(k, { name: 'Left Sock, left wall', path: foot(l, leftWide, -1, 62, 345), high: 7 });
  wall(k, { name: 'the rib above the gap', path: foot(l, leftWide, 1, 66, GAP[0]), high: 6, fade: 9 });
  wall(k, { name: 'the rib below the gap', path: foot(l, leftWide, 1, GAP[1] - 8, 340), high: 6, fade: 24 });
  wall(k, { name: 'Right Sock, left wall', path: foot(r, rightWide, -1, 50, 226), high: 6 });
  wall(k, { name: 'Right Sock, right wall', path: foot(r, rightWide, 1, 50, 330), high: 7 });
  // It starts beside the middle of the floor, so the straight line stays free.
  lipOn(k, 'Sock swap', { ...jump, faces: jump.faces + 22 }, { half: 3.6, made: 'slab', to: -25, r: 32, soft: 5, back: -57 });
}
