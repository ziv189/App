// 48. Costume Change, where snow becomes sand, and 49. The Long Apron below it, a ramp of blown sand (p.41, p.63).
// Together they lead from the mouth of Left Sock to Overtime without a bump: nobody has edges at 120 km/h. Anything to
// play with stands beside that line, never on it.

import { drawProfile } from '../../profile.js';
import { curve } from '../frames.js';
import { lay, lipOn, smooth, spot, strew } from './sock-ground.js';
import * as Overtime from './sock-overtime.js';

// From the mouth of Left Sock to the first step of Overtime, and on under it.
export const WAY = [[3600, 2061], [3650, 2083], [3700, 2106], [3790, 2155], [3870, 2198], [3968, 2249]];
const UNDER = [-55, -15, 30].map((s) => Overtime.point(s));
export const way = curve(WAY, 5);
const LONG = way.length;

const o = { y: 0, slope: 0 };
// Bend first, all on snow, and then 30 degrees for as long as it lasts.
const fall = drawProfile(0, 2521, -42).line(62).arc(-30, 260).mark('apron').line(600).done();

export function shape() {
  lay({
    name: 'The Long Apron', path: [...WAY, ...UNDER], half: 50, blend: 62, ends: 34,
    high: (s) => (s < LONG ? fall.at(s, o).y : Overtime.line.profile.at(s - LONG + Overtime.shape.from[0], o).y + 2260),
  });
}

// Stripes: where each one begins, in meters along the way. First a little sand on the snow, then a little snow on the sand.
const STRIPES = [[0, 'slab'], [84, 'loose'], [87, 'slab'], [97, 'loose'], [102, 'slab'], [109, 'loose'], [117, 'slab'], [121, 'loose'], [150, null]];

function stripe(s, t) {
  const at = s + 3 * Math.sin(t / 9) + 1.5 * Math.sin(t / 3.7);
  let what = null;
  for (const [from, made] of STRIPES) if (at >= from) what = made;
  return what;
}

export function build(k) {
  strew({ name: 'Costume Change', path: WAY, half: 48, made: stripe });
  // Low rolls on both sides of the fast line, as the wind leaves them where two things meet.
  const at = spot(way, 112);
  k.field({
    name: 'rolls', ...at, long: 62, wide: 96,
    raise(s, t, y) {
      const side = smooth((Math.abs(t) - 13) / 6) * smooth((47 - Math.abs(t)) / 8) * smooth((31 - Math.abs(s)) / 10);
      return y + 0.32 * (1 - Math.cos(((s + 31) / 15.5) * 2 * Math.PI)) * side;
    },
  });
  const lip = spot(way, 128, 30);
  lipOn(k, 'the change', lip, { half: 4.5, made: 'slab', to: -12, r: 26 });
  // Further down a white hump for whoever still has too much speed, and a seam of sand along the right edge.
  lipOn(k, 'the pocket', spot(way, 205, -27), { half: 5, made: 'loose', to: -14, r: 48 });
  k.sweep({
    name: 'the seam', path: [180, 225, 270, 315, 365].map((q) => { const p = spot(way, q, 41); return [p.x, p.z]; }),
    from: -14, fade: 45, made: 'loose',
    section: (pen) => pen.arc(17, 8).lineToHeight(3.3).arc(-31, 2).lineToHeight(0.6).arc(0, 4),
  });
}
