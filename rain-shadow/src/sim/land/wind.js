// The wind. At Loudmouth (p.38) "gusts reach 90 km/h. Jump into a gust and it holds you up." It comes over the pass from the
// west in long breaths. On your skis you feel a push in the back, in the air it carries you.
//
// And out on the Flat (p.43): "Be here with a kite at one o'clock." There it blows all day, from the north, down the whole
// length of it to the pictures, and off the mountain along the road from the brine pond toward the station, but not as far as Short Shift, where nothing may disturb you. Nothing rolls on flat salt by
// itself, but standing up you are a sail, and it takes you along.

import { gx, gz } from './map.js';

/**
 * Where it blows: the middle, the way it goes as an arrow, and half sizes along that and across it. `push` is what it does to you on the ground and
 * `carry` and `lift` in the air, in m/s². It can't push you any faster than `speed`. `least` is what is left of it between
 * two breaths, and `sail` how much of the push you lose in a crouch.
 */
const WINDS = [
  { x: gx(3230), z: gz(1000), long: 330, wide: 190, to: [1, 0], push: 1.3, carry: 4.2, lift: 5.2, speed: 1e9, breath: 11, least: 0.14, sail: 0 },
  { x: gx(5770), z: gz(2780), long: 760, wide: 150, to: [-0.16, 0.987], push: 2.3, carry: 0.8, lift: 0.2, speed: 25, breath: 14, least: 0.72, sail: 0.6 },
  { x: gx(4740), z: gz(2475), long: 228, wide: 75, to: [0.73, 0.68], push: 2.1, carry: 0.8, lift: 0.2, speed: 22, breath: 12, least: 0.65, sail: 0.6 },
];

/** What kind of wind the last one was that somebody asked for with gust(). */
export const wind = { x: 1, z: 0, push: 0, carry: 0, lift: 0, speed: 1, sail: 0 };

/** How hard it blows here and now: 0 nothing, 1 as hard as it gets. What it does to you is then in `wind`. */
export function gust(x, z, t) {
  for (let i = 0; i < WINDS.length; i++) {
    const w = WINDS[i];
    const [fx, fz] = w.to;
    const on = ((x - w.x) * fx + (z - w.z) * fz) / w.long;
    const aside = ((z - w.z) * fx - (x - w.x) * fz) / w.wide;
    const d = on * on + aside * aside;
    if (d >= 1) continue;
    wind.x = fx;
    wind.z = fz;
    wind.push = w.push;
    wind.carry = w.carry;
    wind.lift = w.lift;
    wind.speed = w.speed;
    wind.sail = w.sail;
    const k = 1 - d;
    const wave = Math.sin((t / w.breath) * 2 * Math.PI + 0.7 * Math.sin(t / 7.3)) * 0.5 + 0.5;
    return k * k * (3 - 2 * k) * (w.least + (1 - w.least) * wave * wave * (3 - 2 * wave));
  }
  return 0;
}
