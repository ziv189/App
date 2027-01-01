// Small things all three parts of the Ridge need.

import { gx, gz, mapX, mapZ } from '../map.js';
import { ground } from '../mountain.js';
import { RAD } from '../../numbers.js';
import { drawProfile } from '../../profile.js';

/** What the wind carries over an edge it drops right behind it: deep and soft, so a big drop can be survived. */
export function lee(k, x, z, faces, long, wide) {
  const p = k.from(x, z, faces, long / 2);
  k.field({ name: 'wind-blown snow', x: p.x, z: p.z, faces, long, wide, raise: (s, t, y) => y, made: 'powder' });
}

/** Dye along a piece that was pulled along a path, `t` meters to its right. */
export function dyeAlong(k, piece, t, every = 2) {
  const { x, z, fx, fz, count } = piece.curve;
  const points = [];
  for (let i = 0; i < count; i += every) points.push([mapX(x[i] - fz[i] * t), mapZ(z[i] + fx[i] * t)]);
  k.dye({ points });
}

/** The map point `s` meters along a pulled piece and `t` to its right, and the way it runs there. */
export function onPath(piece, s, t = 0) {
  const c = piece.curve;
  const i = Math.min(c.count - 1, Math.max(0, Math.round(s / c.step)));
  return { x: mapX(c.x[i] - c.fz[i] * t), z: mapZ(c.z[i] + c.fx[i] * t), faces: ((Math.atan2(c.fx[i], -c.fz[i]) / RAD) + 360) % 360 };
}

/**
 * Snow drifted up against something: `long` meters from (x, z) it is `top` meters over the sea and leans `end` degrees,
 * so skis go from the snow onto the roof behind it without a step.
 */
export function drift(k, { name = 'drift', x, z, faces, long, top, end = -7, half, wall = 2.5, made = 'slab', r = 16, over = 9 }) {
  const rise = top - k.sea(x, z);
  const draw = (angle) => (p) => {
    const bare = drawProfile(0, 0, draw.start).arc(angle, r).arc(end, over).done().endS;
    return p.arc(angle, r).line(Math.max(0.01, (long - bare) / Math.cos(angle * RAD))).arc(end, over);
  };
  return k.ramp({
    name, x, z, faces, half, wall, made,
    draw(p, start) {
      draw.start = start;
      let a = Math.max(start, end) + 0.5;
      let b = 50;
      for (let i = 0; i < 24; i++) {
        const mid = (a + b) / 2;
        const last = draw(mid)(drawProfile(0, 0, start)).mark('top').done().marks.top;
        if (last.y < rise) a = mid;
        else b = mid;
      }
      return draw(a)(p);
    },
  });
}

/**
 * The ice that builds up along the eaves of a roof that leans `tilt` degrees: the last bit of it is level, so you leave it
 * flying and not falling. (x, z) is the middle of the edge, `top` its height over the sea without the ice.
 */
export function eave(k, { x, z, faces, half, top, tilt }) {
  const r = 9;
  const long = r * (Math.sin(tilt * RAD) + Math.sin(1.5 * RAD));
  const from = k.from(x, z, faces, 0.02 - long);
  return k.ramp({
    name: 'ice on the eaves', ...from, faces, half, wall: 0.05, calm: 0.02, level: true, made: 'ice',
    lift: top + Math.tan(tilt * RAD) * long - (ground(gx(from.x), gz(from.z)) + 2260),
    draw: (p) => p.line(0.02, -tilt).arc(1.5, r),
  });
}

/**
 * Waves in the snow along map points. `bands` are [how many, how long each of them, how high]. In between the snow is left
 * alone for a third of a wave. Returns the piece, with `bands` as [from, to] in meters along it.
 */
export function waves(k, { name, path, bands, half = 7, first = 6, step = 1, made = 'slab' }) {
  const all = [];
  let s0 = first;
  for (const [n, long, high] of bands) {
    all.push({ from: s0, to: s0 + n * long, long, high });
    s0 += n * long + long * 0.35;
  }
  const scale = (s) => {
    for (const b of all) if (s > b.from && s < b.to) return b.high * (0.5 - 0.5 * Math.cos(((s - b.from) / b.long) * 2 * Math.PI));
    return 0;
  };
  // One meter high at its middle and nothing at its sides.
  const section = (p) => {
    const low = 8 * (1 - Math.cos(20 * RAD));
    return p.arc(20, 8).lineToHeight(1 - low).arc(0, 8).lineTo(half - 4).arc(-20, 8).lineToHeight(low).arc(0, 8);
  };
  const piece = k.sweep({ name, path, step, from: -half - 2, made, scale, section });
  piece.bands = all;
  return piece;
}
