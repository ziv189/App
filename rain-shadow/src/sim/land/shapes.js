// The building blocks (pieces.js says what a piece is). All sizes are in meters, all angles in degrees.
//
//   ramp     a line drawn from the side, as wide as you like, cut square: kickers, tables, step-ups, banks
//   sweep    a line drawn from the front, pulled along a path: pipes, quarter pipes, curved walls, spines, cornices, troughs
//   block    a box with a flat, leaning or pitched top: roofs, wagons, pegs, walls, loading docks
//   lump     something round: pillows, domes, cones
//   field    any formula inside a frame: moguls, stripes, steps
//
// Each returns its piece with a few things worth knowing, such as where the lip is.

import { drawProfile } from '../profile.js';
import { RAD, SURFACES } from '../numbers.js';
import { around, beside, curve, frame, nearest, stretch } from './frames.js';
import { mapX, mapZ } from './map.js';
import { ground } from './mountain.js';
import { add } from './pieces.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const give = (v) => (typeof v === 'function' ? v : () => v);

/** Zero at or below nothing, then rises without a kink. */
export function ease(d, e = 0.12) {
  if (d <= 0) return 0;
  return d < e ? (d * d) / (2 * e) : d - e / 2;
}

/** Where a drawing needs points: close together where it bends, and its clean cuts. */
function readDrawing(profile) {
  const rows = [];
  const cuts = [];
  const o = { y: 0, slope: 0 };
  profile.parts.forEach((p, i) => {
    const long = p.s1 - p.s0;
    const size = p.kind === 1 ? Math.max(0.12, Math.min(0.8, p.r * 0.055)) : 3;
    const n = Math.max(1, Math.ceil(long / size));
    for (let k = 0; k <= n; k++) rows.push(p.s0 + (long * k) / n);
    const next = profile.parts[i + 1];
    if (next) {
      profile.at(p.s1 - 1e-6, o);
      if (Math.abs(o.y - next.y0) > 0.03) cuts.push(p.s1);
    }
  });
  return { rows, cuts };
}

/**
 * `draw` gets a pen (profile.js) that stands on the ground at (x, z) and points the way the ground runs there.
 * `half` and `wall` (how wide its cut sides are) may be functions of s. `lift` starts it higher up. Without `square` its
 * sides are no cut but a slope you can ride on.
 */
export function ramp({ name, x, z, faces, half, wall = 0.35, draw, made = 'groomed', lift = 0, level = false, calm = 0.12, square = true }) {
  const f = frame(x, z, faces);
  const g = {};
  const y0 = ground(f.x, f.z, g) + lift;
  const start = level ? 0 : Math.atan(g.dx * f.fx + g.dz * f.fz) / RAD;
  const profile = draw(drawProfile(0, 0, start), start).done();
  const long = profile.endS;
  const halfAt = give(half);
  const wallAt = give(wall);
  let wide = 0;
  for (let s = 0; s <= long; s += 0.5) wide = Math.max(wide, halfAt(s) + wallAt(s));
  const o = { y: 0, slope: 0 };
  const surface = typeof made === 'string' ? SURFACES[made] : null;
  const { rows, cuts } = readDrawing(profile);
  const piece = {
    name, kind: 'ramp', frame: f, y: y0, marks: profile.marks, long, profile, halfAt,
    ...around(f, 0, long, -wide, wide),
    at(px, pz, y) {
      const s = (px - f.x) * f.fx + (pz - f.z) * f.fz;
      if (s < 0 || s > long) return y;
      const t = Math.abs((pz - f.z) * f.fx - (px - f.x) * f.fz);
      const k = 1 - smooth((t - halfAt(s)) / wallAt(s));
      if (k <= 0) return y;
      profile.at(s, o);
      return y + ease(y0 + o.y - y, calm) * k;
    },
    made(px, pz) {
      const s = f.s(px, pz);
      if (s < 0 || s > long || Math.abs(f.t(px, pz)) > halfAt(s) + 0.1) return null;
      profile.at(s, o);
      return y0 + o.y > ground(px, pz) + 0.03 ? surface || SURFACES[made(s, f.t(px, pz))] : null;
    },
    cut(px, pz) {
      const s = f.s(px, pz);
      const t = Math.abs(f.t(px, pz));
      if (!square || s < 0 || s > long || t < halfAt(s) + 0.02 || t > halfAt(s) + wallAt(s)) return false;
      profile.at(s, o);
      return y0 + o.y > ground(px, pz) + 0.4;
    },
    net: {
      place: (s, t, out) => { out.x = f.px(s, t); out.z = f.pz(s, t); },
      rows, cuts: [0, ...cuts, long],
      cols: [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((u) => (s) => u * halfAt(s)),
      walls: [[(s) => -halfAt(s) - wallAt(s), (s) => -halfAt(s)], [halfAt, (s) => halfAt(s) + wallAt(s)]],
    },
  };
  return add(piece);
}

/**
 * `section` gets a pen that starts `from` meters to the left of the path, at height 0 and level, and draws to the right.
 * Left is negative. `scale` may change the height along the way, `fade` lets both ends run out softly instead of being cut.
 * `path` are map points; `closed` joins the last to the first. `inside` tells where between its sides it is a pipe, and
 * `more` how many meters of it there are before its start and after its end: less than 0 where the walls only run out.
 */
export function sweep({ name, path, step = 2, closed = false, from, section, scale = 1, fade = 0, made = 'groomed', cut = null, inside = null, more = [0, 0] }) {
  const c = curve(path, step, closed);
  const profile = section(drawProfile(from, 0, 0)).done();
  const to = profile.endS;
  const reach = Math.max(Math.abs(from), Math.abs(to));
  const size = give(scale);
  const surface = typeof made === 'string' ? SURFACES[made] : null;
  const { rows: cols, cuts: sideCuts } = readDrawing(profile);
  const p = { y: 0, slope: 0 };
  const o = {};
  const end = (s) => (closed || fade <= 0 ? 1 : smooth(s / fade) * smooth((c.length - s) / fade));
  function look(x, z, a, b) {
    nearest(c, x, z, a, b, o);
    if (o.t < from || o.t > to || (!closed && (o.s < 0 || o.s > c.length))) return 0;
    profile.at(o.t, p);
    return p.y * size(o.s, c.length) * end(o.s);
  }
  const version = (a, b) => ({
    name,
    at: (x, z, y) => y + look(x, z, a, b),
    made: (x, z) => (look(x, z, a, b) > 0.03 ? surface || SURFACES[made(o.s, o.t)] : null),
    cut: (x, z) => cut !== null && look(x, z, a, b) > 0.4 && cut(o.s, o.t),
    /** Between the two edges of a pipe: which way it runs here (steep.js). */
    flow: inside && ((x, z, out) => {
      look(x, z, a, b);
      if (o.s < 0 || o.s > c.length || !inside(profile.marks, o.t)) return false;
      out.fx = c.fx[o.i];
      out.fz = c.fz[o.i];
      out.s = o.s + more[0];
      out.long = more[0] + c.length + more[1];
      out.tall = size(o.s, c.length) * end(o.s);
      return true;
    }),
  });
  const piece = {
    curve: c, profile, marks: profile.marks,
    x0: Math.min(...c.x) - reach, z0: Math.min(...c.z) - reach, x1: Math.max(...c.x) + reach, z1: Math.max(...c.z) + reach,
    ...version(0, c.count - 1),
    kind: 'sweep',
    part(box) {
      const range = stretch(c, box, reach);
      return range && Object.assign(version(range[0], range[1]), { of: piece });
    },
    net: {
      place(s, t, out) {
        const u = Math.min(c.count - 1.0001, Math.max(0, s / c.step));
        const i = Math.floor(u);
        const k = u - i;
        const fx = c.fx[i] + (c.fx[i + 1] - c.fx[i]) * k;
        const fz = c.fz[i] + (c.fz[i + 1] - c.fz[i]) * k;
        const l = Math.hypot(fx, fz) || 1;
        out.x = c.x[i] + (c.x[i + 1] - c.x[i]) * k - (fz / l) * t;
        out.z = c.z[i] + (c.z[i + 1] - c.z[i]) * k + (fx / l) * t;
      },
      rows: c.s, cuts: closed || fade > 0 ? [] : [0, c.length], cols, sideCuts: [from, ...sideCuts, to],
    },
  };
  return add(piece);
}

/**
 * `high` above the ground at its middle, or `top` in meters over the sea. `tilt` lets the top fall the way it faces,
 * `gable` gives it a ridge along its length with both sides falling by so many degrees.
 */
export function block({ name, x, z, faces = 0, long, wide, high = 0, top = null, tilt = 0, gable = 0, made = 'tin', on = 0 }) {
  const f = frame(x, z, faces);
  const y0 = top !== null ? top - 2260 : ground(f.x, f.z) + on + high;
  const fall = Math.tan(tilt * RAD);
  const pitch = Math.tan(gable * RAD);
  const s1 = long / 2;
  const t1 = wide / 2;
  const surface = SURFACES[made];
  const inside = (px, pz) => Math.abs(f.s(px, pz)) <= s1 && Math.abs(f.t(px, pz)) <= t1;
  const roof = (s, t) => y0 - fall * s + (pitch > 0 ? (t1 - Math.abs(t)) * pitch : 0);
  const cols = gable ? [-t1, 0, t1] : [-t1, t1];
  return add({
    name, kind: 'block', frame: f, y: y0, roof, long, wide,
    ...around(f, -s1, s1, -t1, t1),
    at(px, pz, y) {
      const s = (px - f.x) * f.fx + (pz - f.z) * f.fz;
      if (s < -s1 || s > s1) return y;
      const t = (pz - f.z) * f.fx - (px - f.x) * f.fz;
      if (t < -t1 || t > t1) return y;
      const h = roof(s, t);
      return h > y ? h : y;
    },
    made: (px, pz) => (inside(px, pz) && roof(f.s(px, pz), f.t(px, pz)) > ground(px, pz) + 0.05 ? surface : null),
    net: { place: (s, t, out) => { out.x = f.px(s, t); out.z = f.pz(s, t); }, rows: [-s1, s1], cuts: [-s1, s1], cols, sideCuts: [-t1, t1], room: 1 },
  });
}

// How high something round is at this share of the way from its middle to its edge.
const ROUND = {
  dome: (d) => (1 - d * d) ** 1.5,
  hill: (d) => 1 - smooth(d),
  cone: (d) => (1 - d) * (1 - 0.06 * (1 - Math.exp(-d * 9))),
  /** Snow on a boulder: nearly flat on top, steep at the sides. */
  pillow: (d) => (1 - d ** 5) ** 0.62 * (1 - 0.08 * d * d),
};

/** `long` and `wide` are half sizes. A pillow's `front` above 0 pushes its top forward, so you roll off its nose. */
export function lump({ name, x, z, faces = 0, wide, long = wide, high, kind = 'dome', front = 0, made = 'powder', drawn = true }) {
  const f = frame(x, z, faces);
  const how = ROUND[kind];
  const surface = SURFACES[made];
  const far = (px, pz) => {
    const s = f.s(px, pz) / long;
    return Math.hypot(s < 0 ? s / (1 + front) : s / (1 - front * 0.6), f.t(px, pz) / wide);
  };
  const back = long * (1 + front);
  const nose = long * (1 - front * 0.6);
  return add({
    name, kind: 'lump', frame: f,
    ...around(f, -back, nose, -wide, wide),
    at(px, pz, y) {
      const d = far(px, pz);
      return d >= 1 ? y : y + high * how(d);
    },
    made: (px, pz) => (far(px, pz) < 0.98 ? surface : null),
    net: drawn && {
      place(d, a, out) {
        const s = Math.cos(a);
        out.x = f.px(s * d * (s < 0 ? back : nose), Math.sin(a) * d * wide);
        out.z = f.pz(s * d * (s < 0 ? back : nose), Math.sin(a) * d * wide);
      },
      rows: [0, 0.2, 0.4, 0.55, 0.68, 0.78, 0.86, 0.92, 0.96, 0.985, 1], cuts: [],
      cols: Array.from({ length: 25 }, (_, i) => (i / 24) * Math.PI * 2),
    },
  });
}

/**
 * Any formula: `raise(s, t, y)` gives the new height inside a frame `long` by `wide` around (x, z). `size` is how close
 * together it has to be drawn. Leave it out and the rings of ground around the skier draw it, which is fine for
 * anything without an edge.
 */
export function field({ name, x, z, faces, long, wide, raise, made = null, size = 0, cuts = [], sideCuts = [], cut = null }) {
  const f = frame(x, z, faces);
  const s1 = long / 2;
  const t1 = wide / 2;
  const surface = typeof made === 'string' ? SURFACES[made] : null;
  const count = (l) => Math.max(1, Math.ceil(l / (size || 1)));
  const steps = (h) => Array.from({ length: count(2 * h) + 1 }, (_, i) => -h + (2 * h * i) / count(2 * h));
  return add({
    name, kind: 'field', frame: f,
    ...around(f, -s1, s1, -t1, t1),
    at(px, pz, y) {
      const s = f.s(px, pz);
      const t = f.t(px, pz);
      return Math.abs(s) > s1 || Math.abs(t) > t1 ? y : raise(s, t, y);
    },
    made(px, pz) {
      const s = f.s(px, pz);
      const t = f.t(px, pz);
      if (!made || Math.abs(s) > s1 || Math.abs(t) > t1) return null;
      if (surface) return surface;
      const what = made(s, t);
      return what ? SURFACES[what] : null;
    },
    cut: (px, pz) => cut !== null && cut(f.s(px, pz), f.t(px, pz)),
    net: size > 0 && { place: (s, t, out) => { out.x = f.px(s, t); out.z = f.pz(s, t); }, rows: steps(s1), cuts, cols: steps(t1), sideCuts },
  });
}

// ------------------------------------------------------------------------------------- put together

/**
 * A whole jump, drawn like Pour (p.36, p.47): kicker, cut lip, flat deck, round knuckle, landing. (x, z) is the lip.
 * `gap` is from the lip to halfway round the knuckle. The ground under it should fall away after the knuckle.
 */
export function jump({ name, x, z, faces, gap, lip, half = 3.2, deck = half + 1.8, land = half + 4.8, r = Math.max(7, gap * 0.727), down = 33, drop = 0.2, made = 'salted' }) {
  const f = frame(x, z, faces);
  // The kicker ends at the lip, so first find out where it has to begin.
  let back = r * (Math.sin(lip * RAD) + Math.sin(5 * RAD));
  const g = {};
  for (let i = 0; i < 4; i++) {
    ground(f.px(-back, 0), f.pz(-back, 0), g);
    back = r * (Math.sin(lip * RAD) - Math.sin(Math.atan(g.dx * f.fx + g.dz * f.fz)));
  }
  const k = gap / 22;
  const piece = ramp({
    name, x: mapX(f.px(-back, 0)), z: mapZ(f.pz(-back, 0)), faces, made,
    half: (s) => (s <= back ? half + Math.max(0, 1 - s / back) * 1.6 : deck + (land - deck) * smooth((s - back - 12 * k) / (14 * k))),
    wall: (s) => (s <= back ? 0.35 : 0.35 + 3.2 * smooth((s - back - 12 * k) / (14 * k))),
    draw: (pen) => pen.arc(lip, r).mark('lip').drop(drop).mark('deck').line(16 * k, -2).arc(-down, 14 * k).mark('landing').line(60 * k),
  });
  piece.kind = 'jump';
  piece.gap = gap;
  piece.lip = { x: f.x, z: f.z, y: piece.y + piece.marks.lip.y, s: piece.marks.lip.s };
  piece.knuckle = piece.marks.lip.s + gap;
  piece.soft = piece.marks.lip.s + 2 * gap;
  return piece;
}

/** A pipe along map points: a level floor, two round walls up to `steep` degrees, decks on top, and banks outside. */
export function pipe({ name, path, floor, r, high, steep = 80, deck = 4, outside = 38, made = 'groomed', step = 4, fade = 0, more }) {
  const most = Math.acos(Math.max(-1, 1 - high / r)) / RAD;
  const a = Math.min(steep, most);
  const bend = r * (1 - Math.cos(a * RAD)); // where the round part ends and the wall goes on straight
  const straight = steep < most;
  const wall = r * Math.sin(a * RAD) + (straight ? (high - bend) / Math.tan(a * RAD) : 0);
  const piece = sweep({
    name, path, step, made, fade, more,
    inside: (marks, t) => t > marks.left.s && t < marks.right.s,
    from: -(floor / 2 + wall + deck + high / Math.tan(outside * RAD)),
    section(pen) {
      pen.lineToHeight(high, outside).line(deck, 0).mark('left');
      if (straight) pen.lineToHeight(bend, -a);
      else pen.line(0, -a);
      pen.arc(0, r).mark('floor').line(floor).arc(a, r);
      if (straight) pen.lineToHeight(high);
      return pen.mark('right').line(deck, 0).lineToHeight(0, -outside);
    },
  });
  piece.kind = 'pipe';
  return piece;
}

/**
 * Two sides that meet in a crest: a dune, a snow spine, the arm of a star dune. `path` are map points with the height of
 * the crest over `base` (meters over the sea, or the ground under each point). `left` and `right` are how steep the two
 * sides are, seen along the path. `round` is the radius of the crest, `toe` how softly the sides meet the ground.
 */
export function ridge({ name, path, left, right, base = null, round = 0.4, toe = 2, step = 5, made = 'powder', drawn = true }) {
  const c = curve(path, step);
  const foot = c.x.map((x, i) => (base === null ? ground(x, c.z[i]) : base - 2260));
  const tall = c.rest.map(([h]) => Math.max(0, h));
  const fall = [Math.tan(left * RAD), Math.tan(right * RAD)];
  // A round crest: a circle first, and from `bend` meters on straight down.
  const bend = [round * Math.sin(left * RAD), round * Math.sin(right * RAD)];
  const sunk = [round * (1 - Math.cos(left * RAD)), round * (1 - Math.cos(right * RAD))];
  const far = (i, k) => tall[i] / fall[k] + 3 + toe * 2;
  const reach = Math.max(...tall.map((_, i) => Math.max(far(i, 0), far(i, 1))));
  const o = {};
  const give = typeof made === 'string' ? () => SURFACES[made] : (s, t) => SURFACES[made(s, t)];
  function top(x, z, a, b) {
    beside(c, x, z, a, b, o);
    const past = Math.max(0, -o.s, o.s - c.length);
    const d = past > 0 ? Math.sqrt(o.t * o.t + past * past) : Math.abs(o.t);
    const j = Math.min(c.count - 1, o.i + 1);
    const u = o.u < 0 ? 0 : o.u > 1 ? 1 : o.u;
    const k = o.t < 0 ? 0 : 1;
    const down = d < bend[k] ? round - Math.sqrt(round * round - d * d) : fall[k] * (d - bend[k]) + sunk[k];
    return foot[o.i] + (foot[j] - foot[o.i]) * u + tall[o.i] + (tall[j] - tall[o.i]) * u - down;
  }
  /** A big dune lies deep under its neighbours in many places. Nobody has to ask it there. */
  function showsIn(box, range) {
    const gap = (box.x1 - box.x0) / 4;
    const slack = (fall[0] > fall[1] ? fall[0] : fall[1]) * gap * 0.75 + 0.5;
    for (let i = 0; i <= 4; i++) {
      for (let j = 0; j <= 4; j++) {
        const x = box.x0 + i * gap;
        const z = box.z0 + j * gap;
        if (top(x, z, range[0], range[1]) + slack > ground(x, z)) return true;
      }
    }
    return false;
  }
  const version = (a, b) => ({
    name,
    at: (x, z, y) => y + ease(top(x, z, a, b) - y, toe),
    made: (x, z) => (top(x, z, a, b) > ground(x, z) + 0.05 ? give(o.s, o.t) : null),
  });
  return add({
    kind: 'ridge', curve: c,
    x0: Math.min(...c.x) - reach, z0: Math.min(...c.z) - reach, x1: Math.max(...c.x) + reach, z1: Math.max(...c.z) + reach,
    ...version(0, c.count - 1),
    part(box) {
      const range = stretch(c, box, reach);
      return range && (reach < 60 || showsIn(box, range)) ? version(range[0], range[1]) : null;
    },
    net: drawn && {
      place(s, t, out) {
        const at = Math.min(c.length, Math.max(0, s));
        const u = Math.min(c.count - 1.0001, at / c.step);
        const i = Math.floor(u);
        const k = u - i;
        const over = s - at;
        out.x = c.x[i] + (c.x[i + 1] - c.x[i]) * k - c.fz[i] * t + c.fx[i] * over;
        out.z = c.z[i] + (c.z[i + 1] - c.z[i]) * k + c.fx[i] * t + c.fz[i] * over;
      },
      rows: [-1, -0.5, -0.2].map((u) => u * Math.max(far(0, 0), far(0, 1))).concat(c.s, [0.2, 0.5, 1].map((u) => c.length + u * Math.max(far(c.count - 1, 0), far(c.count - 1, 1)))),
      cuts: [],
      cols: [-1, -0.94, -0.88, -0.8, -0.65, -0.5, -0.35, -0.2, -0.1, -0.05, -0.02, 0, 0.02, 0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.88, 0.94, 1].map((u) => (s) => {
        const i = Math.min(c.count - 1, Math.max(0, Math.round(s / c.step)));
        return u * far(i, u < 0 ? 0 : 1);
      }),
      sideCuts: [],
    },
  });
}

/**
 * A step down in the mountain. Walk along `path` and the drop is on your right. Above it the ground rises slowly over
 * `back` meters, so you roll toward the edge instead of falling off a wall. `scale` may change the height along the way.
 */
export function cliff({ name, path, drop, back = 60, fade = 22, step = 3, made = 'powder', scale = 1 }) {
  const angle = (2 * Math.atan(drop / back)) / RAD;
  const r = back / (2 * Math.sin(angle * RAD));
  const piece = sweep({
    name, path, step, fade, made, scale, from: -back,
    section: (pen) => pen.arc(angle, r).arc(0, r).mark('edge').drop(drop).line(0.05),
  });
  piece.kind = 'cliff';
  piece.drop = drop;
  return piece;
}

/** A house: walls, and a pitched roof that stands over them a little. The roof can be landed on. */
export function house({ name = 'house', x, z, faces = 0, long, wide, high = 4, gable = 28 }) {
  return block({ name, x, z, faces, long, wide, high, gable, made: 'tin' });
}
