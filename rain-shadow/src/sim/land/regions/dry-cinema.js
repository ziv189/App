// 63. The Drive-in (p.43, p.63) and 64. The Flat.

import { drawProfile } from '../../profile.js';
import { heap, humps, narrows, road, slab, smooth, table } from './dry-ground.js';

/** The middle of the foot of the screen, and the way it looks. */
export const SCREEN = { x: 5552, z: 3405, faces: 27.7, high: 12, half: 15, fade: 12 };
export const BANK = 102; // meters from the screen to the top of the salt bank opposite
const o = { y: 0, slope: 0 };
const slope = drawProfile(0, 22, 0).line(3).arc(-28, 16).lineToHeight(4).arc(0, 32).done();

export function build(k) {
  cinema(k);
  flat(k);
}

function cinema(k) {
  const at = (s, t = 0) => k.from(SCREEN.x, SCREEN.z, SCREEN.faces, s, t); // s: meters in front of the screen, t to the left of whoever comes at it
  const P = (s, t) => { const p = at(s, t); return [p.x, p.z]; };

  // The lot is pressed hard. Cars stood with their noses up on low rows of salt. The aisle in the middle is for you.
  k.field({
    name: 'the lot', ...at(26), faces: SCREEN.faces, long: 72, wide: 84,
    raise(s, t, y) {
      const on = s + 26 + (t * t) / 150;
      const side = smooth((Math.abs(t) - 4) / 2.5) * smooth((34 - Math.abs(t)) / 5) * (t < -2 && t > -16 && on > 21 ? 0 : 1);
      if (side <= 0 || on < 10 || on > 46) return y;
      const d = ((on - 10) % 12) / 7.5; // every 12 m, long and low, because you arrive at 60 km/h
      return d < 1 ? y + 0.36 * Math.sin(d * Math.PI) ** 2 * side : y;
    },
    made: () => 'salt',
  });

  // The screen. Its foot is round, and the wind has piled salt against both ends and up its back.
  const u = [-1, -0.5, 0, 0.5, 1].map((v) => P(4 * v * v, -v * (SCREEN.half + SCREEN.fade)));
  k.sweep({
    name: 'the screen', path: u.reverse(), step: 2, from: 0, fade: SCREEN.fade,
    made: (s, t) => (t < 9.2 ? 'tin' : 'salt'),
    section: (pen) => pen.arc(78, 6.5).lineToHeight(SCREEN.high).mark('top').line(1.4, 0).lineToHeight(1, -36).arc(0, 6),
  });

  // The way out: off the right end of it, and round to the sail.
  road({ name: 'the way out of the pictures', path: [P(9, -14), P(10, -30), P(18, -46), P(36, -58), [5496, 3322], [5488, 3284], [5483, 3254]], half: 8 });

  const top = P(BANK);
  const foot = P(BANK - slope.endS);
  heap({ name: 'the bank opposite', path: [top, foot], step: 2, high: (s) => slope.at(s, o).y, half: 11 });

  // The projection booth: up its ramp, over the roof, down the other side.
  slab(k, { name: 'the ramp to the booth', ...at(55, -9), faces: SCREEN.faces + 180, half: 2.6, wall: 0.4, made: 'salt', draw: (pen) => pen.arc(11, 22).lineToHeight(1.9) });
  k.block({ name: 'the projection booth', ...at(40, -9), faces: SCREEN.faces, long: 6, wide: 5, high: 1.7, made: 'tin' });
  slab(k, { name: 'behind the booth', ...at(36.9, -9), on: 1.6, faces: SCREEN.faces + 180, half: 3, wall: 1, made: 'salt', draw: (pen) => pen.arc(-15, 8).lineToHeight(-1.3).arc(0, 10) });
}

export const FLAT = [[5805, 2180], [5804, 2330], [5800, 2500], [5794, 2700], [5786, 2850]];

function flat(k) {
  const down = drawProfile(0, 22, 0).line(3).arc(-27, 16).lineToHeight(3).arc(0, 36).done();
  heap({ name: 'the bank at the Flat', path: [[5805, 2172], [5805, 2172 + down.endS]], step: 2, high: (s) => down.at(s, o).y, half: 9 });
  road({ name: 'The Flat', path: FLAT, half: 46, step: 20 });
  // A few low things, far apart.
  road({ name: 'two rolls', path: [[5804, 2258], [5804, 2312]], half: 22, rolls: humps([[16, 0.6, 20], [36, 0.6, 20]]) });
  heap({ name: 'the seam', path: [[5792, 2332, 0], [5795, 2345, 1.2], [5808, 2390, 1.2], [5811, 2403, 0]], half: 0.4, fall: 0.4, toe: 0.3, step: 3 });
  table(k, { name: 'the doorstep', x: 5801, z: 2432, faces: 181, half: 5, lip: 11, r: 14, top: 6, down: 15 });
  k.field({
    name: 'the saucer', x: 5799, z: 2516, faces: 180, long: 50, wide: 50,
    raise: (s, t, y) => { const d = Math.abs(Math.hypot(s, t) - 17) / 6; return d < 1 ? y + 0.9 * Math.cos((d * Math.PI) / 2) ** 2 : y; },
  });
  table(k, { name: 'the last step', x: 5790, z: 2592, faces: 181, half: 5, lip: 14, r: 12, top: 7, down: 18 });
  heap({ name: 'a windrow', path: [[5806, 2652, 0], [5804, 2666, 1.5], [5793, 2728, 1.5], [5790, 2742, 0]], half: 0.5, fall: 0.45, toe: 0.3, step: 3 });
  // From Pile Nine out here, and from here to the pictures.
  road({ name: 'the crust to the Flat', path: [[5362, 2744], [5440, 2728], [5540, 2676], [5660, 2580], [5770, 2490]], half: 7, rolls: humps([[120, 0.5], [134, 0.5], [148, 0.5], [290, 0.6, 18], [308, 0.6, 18]]) });
  road({ name: 'from the Flat to the pictures', path: [[5792, 2836], [5775, 2940], [5730, 3060], [5670, 3180], [5640, 3260], [5630, 3330], [5604, 3382], [5577, 3390]], half: narrows(42, 7, 15, 190), rolls: humps([[210, 0.5], [224, 0.5], [238, 0.5], [380, 0.5], [394, 0.5]]) });
  table(k, { x: 5748, z: 3009, faces: 200, half: 3, lip: 14 });
}
