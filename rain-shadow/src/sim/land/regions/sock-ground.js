// Two tools for the Sock Drawer: a strip of ground with a height that is drawn instead of smoothed, and a strip that only
// changes what you ski on.

import { RAD, SURFACES } from '../../numbers.js';
import { drawProfile } from '../../profile.js';
import { curve, nearest, stretch } from '../frames.js';
import { mapX, mapZ } from '../map.js';
import { shaping } from '../mountain.js';
import { add } from '../pieces.js';

export const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** A number that changes along the way: [[s, value], ...], with soft steps between them. */
export function steps(list) {
  return (s) => {
    let i = 0;
    while (i < list.length - 2 && s > list[i + 1][0]) i++;
    const [a, u] = list[i];
    const [b, v] = list[i + 1];
    return u + (v - u) * smooth((s - a) / (b - a));
  };
}

const boxOf = (c, reach) => ({ x0: Math.min(...c.x) - reach, z0: Math.min(...c.z) - reach, x1: Math.max(...c.x) + reach, z1: Math.max(...c.z) + reach });

/**
 * Ground along a path of map points, level from side to side, `high(s, length)` meters over the sea (also a little before its start and past its end). `half` and `blend`
 * are as in a groomed run, `bank` is how much higher its edges are, and both ends lead back to the hill over `ends` meters.
 */
export function lay({ name, path, high, half, blend, bank = 0, ends = blend }) {
  const c = curve(path, 5);
  const reach = half + blend + 2;
  shaping.push({
    name, ...boxOf(c, reach),
    over(box) {
      const part = stretch(c, box, reach);
      if (!part) return null;
      const o = {};
      return (x, z, y) => {
        nearest(c, x, z, part[0], part[1], o);
        const s = Math.min(c.length, Math.max(0, o.s));
        const side = 1 - smooth((Math.abs(o.t) - half) / blend);
        const end = 1 - smooth(Math.abs(o.s - s) / ends);
        const w = side * end;
        return w <= 0 ? y : y + (high(o.s, c.length) - 2260 + bank * smooth((Math.abs(o.t) - half * 0.4) / (half * 0.6)) - y) * w;
      };
    },
  });
  return c;
}

/** What lies on the ground along a path: `made(s, t)` names it, or says null. `raise(s, t, length)` may pile up some of it, in soft shapes. */
export function strew({ name, path, half, made, raise = null }) {
  const c = curve(path, 5);
  const version = (a, b) => {
    const o = {};
    return {
      name, trees: true,
      at(x, z, y) {
        if (!raise) return y;
        nearest(c, x, z, a, b, o);
        return Math.abs(o.t) > half || o.s < 0 || o.s > c.length ? y : y + raise(o.s, o.t, c.length);
      },
      made(x, z) {
        nearest(c, x, z, a, b, o);
        if (Math.abs(o.t) > half || o.s < 0 || o.s > c.length) return null;
        const what = typeof made === 'string' ? made : made(o.s, o.t);
        return what ? SURFACES[what] : null;
      },
    };
  };
  add({
    kind: 'strew', ...boxOf(c, half), ...version(0, c.count - 1),
    part(box) {
      const range = stretch(c, box, half);
      return range && version(range[0], range[1]);
    },
  });
  return c;
}

/** The map point `s` meters along a curve and `t` to the right of it, and the way it runs there. */
export function spot(c, s, t = 0) {
  const i = Math.min(c.count - 1, Math.round(s / c.step));
  return { x: mapX(c.x[i] - c.fz[i] * t), z: mapZ(c.z[i] + c.fx[i] * t), faces: (Math.atan2(c.fx[i], -c.fz[i]) * 180) / Math.PI };
}

/**
 * A wind lip on a steep slope: it bends up out of the hill to `to` degrees with radius `r` and falls off behind in a round
 * edge. It is as high over the hill everywhere across it, so it has no step at its foot where the hill leans sideways.
 * A square edge would catch the skis here, because on ground this steep your feet hang back behind you.
 */
export function lipOn(k, name, { x, z, faces }, { half, made, to, r, soft = 3, back = -56 }) {
  const ahead = k.from(x, z, faces, 6);
  const hill = (k.sea(ahead.x, ahead.z) - k.sea(x, z)) / 6;
  const side = drawProfile(0, 0, Math.atan(hill) / RAD).arc(to, r).mark('lip').arc(back, 2.5).line(r).done();
  const o = { y: 0, slope: 0 };
  const over = (s) => side.at(s, o).y - hill * s;
  const lip = side.marks.lip.s;
  let long = lip;
  while (long < side.endS && over(long) > 0) long += 0.5;
  const piece = k.field({
    name, ...k.from(x, z, faces, long / 2), faces, long, wide: 2 * (half + soft), size: 0.9,
    raise: (s, t, y) => y + Math.max(0, over(s + long / 2)) * (1 - smooth((Math.abs(t) - half) / soft)),
    made: (s, t) => (Math.abs(t) < half + soft * 0.6 ? made : null),
  });
  piece.lipAt = lip;
  piece.high = over(lip);
  k.dye({ points: [-half, half].map((t) => { const p = k.from(x, z, faces, lip - 0.3, t); return [p.x, p.z]; }), wide: 0.25 });
  return piece;
}
