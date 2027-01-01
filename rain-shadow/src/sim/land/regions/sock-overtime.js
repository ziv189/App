// 50. Overtime (p.50, p.63): five dune steps on the morning after a west storm. The wind has turned them round, so each
// one has its gentle side up the hill and its steep face toward the pond, and that makes them five jumps in a row.
//
// Down the middle the crests throw you from one steep face to the next. Toward both ends the steps get lower, down to
// rolls that anybody can ride.

import { drawProfile } from '../../profile.js';
import { RAD } from '../../numbers.js';
import { frame } from '../frames.js';
import { mapX, mapZ } from '../map.js';
import { smooth } from './sock-ground.js';

export const AT = { x: 4060, z: 2273, faces: 103 }; // the first crest, and the way down to the pond

const f = frame(AT.x, AT.z, AT.faces);

/** The map point `s` meters past the first crest and `t` to the right of the middle. */
export const point = (s, t = 0) => [mapX(f.px(s, t)), mapZ(f.pz(s, t))];

/**
 * Crests: how far along, how high over the sea, how steeply you leave it, how steep the face behind it is, and how steep
 * the gentle side before it. Flat sand would stop you, so even the gentle sides fall. These numbers were found by
 * skiing it: whoever arrives with 36 or with 120 km/h lands five times and leaves with about 90.
 */
export const shape = {
  from: [-95, 2261.5, -30],
  crests: [[-4, 2230, 0, 32, -3], [96, 2198, 0, 33, -15.5], [183, 2167, 0, 32, -17], [278.5, 2136, 0, 33, -16], [371, 2106, -1, 33, -15.5]],
  to: [431, 2087, -8, 0, -11],
  soft: 54, // radius of the hollow under a steep face
  kick: 27, // and of the last meters up to the next crest
  brink: 3,
  snow: -88, // from here on the hollows hold snow
};

/** Draw from crest to crest: a round brink, the face, a wide hollow, and up to the next one. */
export function draw(o = shape) {
  const all = [o.from, ...o.crests, o.to];
  const pen = drawProfile(o.from[0], o.from[1] - 2260, o.from[2]);
  let angle = o.from[2];
  let [s, y] = o.from;
  for (let i = 1; i < all.length; i++) {
    const [s1, y1, lip, , gentle] = all[i];
    const face = i === 1 ? -o.from[2] : all[i - 1][3];
    // What the three bends take, and then two straight pieces make up the rest.
    const bends = [[angle, -face, o.brink], [-face, gentle, o.soft], [gentle, lip, o.kick]].filter(([a, b]) => Math.abs(a - b) > 0.01);
    let dx = s1 - s;
    let dy = y1 - y;
    for (const [a, b, r] of bends) {
      const way = b > a ? 1 : -1;
      dx -= way * r * (Math.sin(b * RAD) - Math.sin(a * RAD));
      dy -= way * r * (Math.cos(a * RAD) - Math.cos(b * RAD));
    }
    const f = -Math.tan(face * RAD);
    const g = Math.tan(gentle * RAD);
    const down = (dy - g * dx) / (f - g);
    const on = dx - down;
    if (down < 0 || on < 0) throw new Error(`Step ${i} does not fit: ${down.toFixed(1)} m of face, ${on.toFixed(1)} m of gentle side`);
    if (i > 1) pen.arc(-face, o.brink);
    pen.line(down / Math.cos(face * RAD)).arc(gentle, o.soft).line(on / Math.cos(gentle * RAD));
    if (Math.abs(lip - gentle) > 0.01) pen.arc(lip, o.kick);
    pen.mark(i < all.length - 1 ? `crest${i}` : 'end');
    angle = lip;
    s = s1;
    y = y1;
  }
  return pen.done();
}

export const line = { profile: draw() };

const HALF = 20; // the fast line down the middle
const SIDE = 125; // where the steps have died away
const o = { y: 0, slope: 0 };

export function build(k) {
  const long = shape.to[0] - shape.from[0];
  const middle = (shape.to[0] + shape.from[0]) / 2;
  const at = k.from(AT.x, AT.z, AT.faces, middle);
  k.field({
    name: 'Overtime', ...at, faces: AT.faces, long, wide: 2 * SIDE,
    raise(u, t, y) {
      const w = 1 - smooth((Math.abs(t) - HALF) / (SIDE - HALF));
      // The crests are drawn back at both ends, as the map shows them.
      const s = u + middle + (t * t) / 700;
      line.profile.at(Math.min(shape.to[0], s), o);
      const ends = smooth((u + long / 2) / 30) * smooth((long / 2 - u) / 20);
      return y + (o.y - y) * w * ends;
    },
    // The storm left snow in every hollow and on every gentle side. Only the steep faces are blown clean.
    made(u, t) {
      const s = u + middle + (t * t) / 700;
      if (Math.abs(t) > 106 + 5 * Math.sin(s / 7) + 3 * Math.sin(s / 2.9) || s < shape.snow || s > shape.to[0]) return null;
      line.profile.at(s, o);
      return o.slope < -0.4 ? 'loose' : 'powder';
    },
  });
}
