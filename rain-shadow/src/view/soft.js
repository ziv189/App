// Which of the things people built have no edge anywhere: dunes, moguls, banks, round hills. The rings of ground are fine
// enough to draw those themselves while you are close to them, and they do it to the centimeter, also where two dunes
// run into each other. So the net of such a piece is only there to be seen from further off, and can be a coarse one.

import { makeRandom } from '../sim/random.js';
import { height } from './shape.js';

export const NEAR = 26; // meters around you, counted along the grid: closer than that the nets of soft things are gone
export const SOFT_RINGS = 3; // the finest rings that show soft things. They reach to 43 m, past the longest triangle

const STEP = 0.25; // the finest ring
const TRIES = 90;
const FAR = 0.03; // meters. No point may be further off than this
const WELL = 0.012; // and nearly all of them closer

const _out = { rise: 0 };
const WAY = 0.5; // meters between the points of the second ring, which would make a crest look like a saw

/**
 * Is this the top of a sharp crest? There the net stays where it is while the rest of it sinks. So from close by you see
 * the rings, and on top of them one clean line.
 */
export function onCrest(x, z, order) {
  const y = height(x, z, order) - 0.04;
  return y > (height(x - WAY, z, order) + height(x + WAY, z, order)) / 2 || y > (height(x, z - WAY, order) + height(x, z + WAY, order)) / 2;
}

/** Try it out at some places: is the finest ring close enough to the real thing? */
export function isSoft(piece, order) {
  const { net } = piece;
  if (piece.kind === 'block' || net.walls?.length || (net.cuts?.length ?? 0) > 2) return false;
  const random = makeRandom(1951 + order);
  const p = { x: 0, z: 0 };
  const pick = (list) => list[Math.floor(random() * list.length)];
  const any = (list, get) => {
    const i = Math.floor(random() * (list.length - 1));
    return get(list[i]) + (get(list[i + 1]) - get(list[i])) * random();
  };
  net.soft = true; // so that the rings would show it
  let seen = 0;
  let off = 0;
  for (let n = 0; n < TRIES; n++) {
    // Every other time right beside a row or a column, because that is where things bend.
    const s = any(net.rows, (v) => v);
    const at = (c) => (typeof c === 'function' ? c(s) : c);
    const t = n % 2 ? at(pick(net.cols)) + (random() - 0.5) * 0.2 : any(net.cols, at);
    net.place(s, t, p);
    _out.rise = 0;
    const real = height(p.x, p.z, order, _out);
    if (_out.rise < 0.002) continue;
    seen++;
    const i = Math.floor(p.x / STEP);
    const j = Math.floor(p.z / STEP);
    const u = p.x / STEP - i;
    const v = p.z / STEP - j;
    const a = height(i * STEP, j * STEP, -1);
    const b = height((i + 1) * STEP, j * STEP, -1);
    const c = height(i * STEP, (j + 1) * STEP, -1);
    const d = height((i + 1) * STEP, (j + 1) * STEP, -1);
    const drawn = u > v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u;
    const steep = Math.hypot(1, (b - a) / STEP, (c - a) / STEP);
    const gap = Math.abs(drawn - real) / steep;
    if (gap > WELL) off++;
    if (gap > FAR || off > 5) {
      net.soft = false;
      return false;
    }
  }
  if (seen < 10) net.soft = false; // hardly anything there: better be careful
  return net.soft;
}
