// The ground of Cold Storage. The bowl is too flat at the bottom for what the bible wants to stand there, so snow has
// been moved: a nose above Popsicle, a long trough from there to Brain Freeze, and a steep landing behind the gap.

import { drawProfile } from '../../profile.js';
import { curve, nearest, stretch } from '../frames.js';
import { shaping } from '../mountain.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const give = (v) => (typeof v === 'function' ? v : () => v);

/**
 * A bed of snow along map points, as high as you say, unlike k.run, which follows the hill. Each point has its meters
 * over the sea, or `draw` gets a pen that starts at the height of the first one. `side(s, t)` adds to it off the middle:
 * banks, rollers. `blend` is how far beside it the hill takes over again, `groomed` the half width somebody has packed.
 */
export function bed({ name, path, draw = null, half = 10, blend = 30, side = () => 0, groomed = -9 }) {
  const c = curve(path, 2.5);
  const drawn = draw && draw(drawProfile(0, path[0][2] - 2260, 0)).done();
  const o = { y: 0, slope: 0 };
  const halfAt = give(half);
  const packed = give(groomed);
  const fade = give(blend);
  const high = (n) => {
    if (drawn) return drawn.at(Math.max(0, n.s), o).y;
    const j = Math.min(n.i + 1, c.count - 1);
    return c.rest[n.i][0] + (c.rest[j][0] - c.rest[n.i][0]) * n.u - 2260;
  };
  let wide = 0;
  for (let s = 0; s <= c.length; s += 5) wide = Math.max(wide, halfAt(s) + fade(s));
  const reach = wide + 2;
  shaping.push({
    name,
    x0: Math.min(...c.x) - reach, z0: Math.min(...c.z) - reach, x1: Math.max(...c.x) + reach, z1: Math.max(...c.z) + reach,
    over(box) {
      const part = stretch(c, box, reach);
      if (!part) return null;
      const n = {};
      return (x, z, y, out) => {
        nearest(c, x, z, part[0], part[1], n);
        const off = Math.hypot(Math.max(0, Math.abs(n.t) - halfAt(n.s)), Math.max(0, -n.s, n.s - c.length));
        const far = fade(n.s);
        if (off >= far) return y;
        out.groomed = Math.max(out.groomed, packed(n.s) - Math.abs(n.t) - Math.max(0, -n.s, n.s - c.length));
        return y + (high(n) + side(n.s, n.t) - y) * (1 - smooth(off / far));
      };
    },
  });
  return { length: c.length, marks: drawn?.marks };
}

// Where the two big things stand, so that the snow under them and what is built on it agree. Both face 300 degrees.
export const NOSE = { x: 2648, z: 1238, faces: 300 }; // the lip above Popsicle
export const LIP = { x: 2425, z: 955, faces: 300, back: 84 }; // the lip of Brain Freeze

export function shape(k) {
  const at = (p, s, t = 0) => {
    const q = k.from(p.x, p.z, p.faces, s, t);
    return [q.x, q.z];
  };

  // The nose: a tongue of old snow you roll out on, a round edge, and 45 degrees below it, because 14 m down onto
  // anything flatter is more than powder can swallow (p.47). You come off the shelves heading west, so it begins with a
  // bend to the right, and the outside of that is a berm. Further down a gutter takes you to the lip and not off one side.
  const path = [[2767, 1303], [2747, 1296], [2725, 1282.5], at(NOSE, -62), at(NOSE, -30), at(NOSE, 0), at(NOSE, 78)];
  const back = curve(path).length - 78;
  path[0].push(2468.5);
  bed({
    name: 'the nose', half: (s) => 9 + 9 * smooth((95 - s) / 60), blend: (s) => 6 + 46 * smooth(s / 70), path,
    side(s, t) {
      const ends = smooth((back - 4 - s) / 8);
      const berm = t < 0 ? 5 * smooth((s + 10) / 20) * smooth((115 - s) / 50) * smooth((-t - 4) / 13) : 0;
      const gutter = 0.5 * smooth((s - back + 60) / 15) * smooth((Math.abs(t) - 3) / 6);
      return ends * Math.max(berm, gutter);
    },
    draw: (p) => p.lineTo(back - 4, -4.6).arc(-58, 4).lineTo(back + 5.6).arc(-45, 8).lineTo(back + 32).arc(-1, 34).line(28),
  });

  // The way around it: a road down the right side of the nose, hugging the hill, for whoever is careful or in a hurry.
  bed({
    name: 'around Popsicle', half: 5, blend: (s) => 9 + 15 * smooth((s - 35) / 40),
    path: [[2694, 1254, 2459.5], [2683, 1229, 2450], [2664, 1200, 2436.5], [2643, 1172, 2423.5], [2614, 1146, 2414.5], [2580, 1120, 2410.5], [2552, 1096, 2407.6]],
  });

  // The way in from Leftovers and Ice Tray, so that the quiet side ends at the same lip.
  bed({
    name: 'from Leftovers', half: 6, blend: 20,
    path: [[2648, 1027, 2439], [2604, 1025, 2428.5], [2562, 1019, 2420], [2526, 1010, 2411.5], [2497, 998, 2405.8]],
    side: (s, t) => (t < 0 ? 1.8 * smooth(s / 30) * smooth((130 - s) / 30) * smooth((-t - 2) / 6) : 0),
  });

  // The Crisper: from under Popsicle to the run-in of Brain Freeze, packed, and falling just enough to keep what you
  // brought. The right bank starts later, where the way around has come in.
  bed({
    name: 'The Crisper', half: 11, blend: (s) => 5 + 21 * smooth(s / 40), groomed: (s) => (s > 8 ? 9 : -9),
    path: [[...at(NOSE, 58), 2409], [2573, 1191, 2408.6], [2555, 1163, 2408.1], [2544, 1126, 2407.5], [2533, 1082, 2406.8], [2515, 1037, 2406], [2492, 1002, 2405], [...at(LIP, -50), 2399.8]],
    side(s, t) {
      const ends = smooth((s - (t > 0 ? 125 : 0)) / 30) * smooth(((t > 0 ? 200 : 265) - s) / 50);
      const turn = t < 0 ? 1 + 0.5 * smooth((110 - s) / 40) : 1; // the outside of the first bend is a berm
      return ends * turn * 3.2 * smooth((Math.abs(t) - 3.5) / 7.5);
    },
  });

  // Brain Freeze: the run-in, a ledge that breaks away, and a landing as steep as the chutes of the Sock Drawer.
  bed({
    name: 'under Brain Freeze', groomed: (s) => (s < LIP.back ? 9 : -9), half: (s) => 13 + 5 * smooth((s - LIP.back - 20) / 40), blend: (s) => 14 + 62 * smooth((s - 60) / 80),
    path: [[...at(LIP, -LIP.back), 2405.5], [...at(LIP, 175), 2340]],
    draw: (p) => p.lineTo(LIP.back, -9.6).arc(-50, 3).line(2.5).arc(-23, 6).lineTo(LIP.back + 29).arc(-37, 16).lineTo(LIP.back + 62).arc(-8, 46).lineTo(LIP.back + 175),
  });

  // Below the bottom shelf the hill is scooped out a little, so that a drop of 10 m lands on 35 degrees and not on 30.
  k.hill({ name: 'below the shelves', x: 2800, z: 1302, faces: 270, long: 44, wide: 115, high: -6, top: 0.1 });

  // Leftovers: a chute dug by water long ago. It bends at the end, so nobody sees it from below.
  k.dig({ name: 'Leftovers', path: [[3012, 920], [2975, 922], [2935, 925], [2890, 944], [2848, 972], [2800, 985], [2756, 1004], [2716, 1016], [2684, 1022]], half: 15, deep: 8, up: 1.5, flat: 0.35, fade: 45 });

  // The Scoop: the floor the wind left, and the way out of it, which is the way into Leftovers.
  k.level({ name: 'The Scoop', x: 3060, z: 908, faces: 222, long: 44, wide: 44, blend: 15, tilt: 5, lift: -5.5 });
bed({ name: 'out of The Scoop', half: 5, blend: 9, path: [[3046, 907, 2632.6], [3030, 911, 2631.6], [3010, 917, 2630], [2990, 921, 2626]] });
}
