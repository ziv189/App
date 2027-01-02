// The houses of Hollis and everything else with walls that is only a block to the skiing. People built them over a hundred
// years, each a little differently: plaster below and boards above, a roof of tin with a winter of snow on it, and at this
// hour somebody is home in every third window.
//
// A house is a shell around its block, a few centimeters further out. The top of the snow on a roof stays where the skiing
// has it, so you land on what you see. The simple version is seen through the fog from everywhere. What only matters from
// a few steps away, like the bars of a window, comes on top of it.

import * as W from '../../sim/world.js';
import { pieces } from '../../sim/land/pieces.js';
import { cross, madeOf, point, unit } from './pile.js';

/** What walls are painted with. They were all brighter once. */
const PLASTER = [[0.62, 0.55, 0.45], [0.58, 0.43, 0.27], [0.50, 0.27, 0.20], [0.42, 0.46, 0.40], [0.44, 0.47, 0.52], [0.60, 0.50, 0.40]];
const BOARDS = [[0.62, 0.46, 0.34], [0.42, 0.34, 0.28], [0.74, 0.62, 0.50], [0.50, 0.22, 0.17]];
/** How each kind is built: how many meters of plaster below the boards (of all the wall), what the roof wears, and how many windows are lit. */
const KINDS = {
  'house': {}, 'Mrs. Vance’s house': {}, 'the dental office': {}, 'the post office': {},
  'flat roof': {}, 'the laundry': { boards: 0, lit: 0.6 }, 'tin roof': { boards: 1, lit: 0.15 },
  'station roof': { lit: 0.5 }, 'battery shed': { boards: 1, lit: 0 }, 'lift station': { boards: 1, lit: 0.5, one: true },
  'a house in Dry Hollis': { bare: true, lit: 0 }, 'the belt house': { boards: 1, lit: 0.3, bare: true },
};
const neg = (v) => v.map((x) => -x);
const ROOM = [0.008, 0.303, 0.008, 0.3]; // the inside of a room, on the sheet of small parts
const CURTAIN = [0.68, 0.94, 0.36, 0.6]; // nothing on it, so the light is even
const GLASS = [0.262, 0.365, 0.318, 0.425];

const FRAME = ['wood', 0.55, 0.5, 0.45];
const DARK = ['wood', 0.3, 0.24, 0.2];
const SOFFIT = ['boards', 0.34, 0.27, 0.22];
const TIN = ['tin', 0.5, 0.52, 0.55];
const STONE = ['stone', 1, 0.97, 0.92];
const PANE = ['bits', 0.55, 0.62, 0.72];

/** A number from 0 to 1 that always belongs to this house. */
const dice = (p, k) => {
  const v = Math.sin(p.frame.x * 12.99 + p.frame.z * 78.23 + k * 37.7) * 43758.5453;
  return v - Math.floor(v);
};

export const isHouse = (p) => p.kind === 'block' && p.name in KINDS && p.long < 60;
export const houses = () => pieces.filter(isHouse);

/** `pile` gets the house. `near`, if there is one, what you only see from close by. */
export function drawHouse(p, pile, near) {
  const kind = KINDS[p.name];
  const f = p.frame;
  const at = (s, h, t) => [f.px(s, t), h, f.pz(s, t)];
  const ahead = [f.fx, 0, f.fz];
  const right = [-f.fz, 0, f.fx];
  const OFF = 0.05;
  const s1 = p.long / 2 + OFF;
  const t1 = p.wide / 2 + OFF;
  const eaves = p.roof(0, p.wide / 2);
  const gable = p.roof(0, 0) - eaves > 0.1;
  const rise = gable ? (p.roof(0, 0) - eaves) / (p.wide / 2) : 0;
  const top = (s, t) => p.roof(Math.max(-p.long / 2, Math.min(p.long / 2, s)), 0) - Math.abs(t) * rise; // the roof, also where it stands out
  const ground = (s, t) => W.height(f.px(s, t), f.pz(s, t));
  const pick = (list, k) => list[Math.floor(dice(p, k) * list.length)];
  const plaster = ['snow', ...pick(PLASTER, 1)];
  const boards = ['boards', ...pick(BOARDS, 2)];
  const lit = kind.lit ?? 0.34;

  /** A piece of wall between two places, from `low` to `high`, each [at the first, at the second]. Darker where little light gets in. */
  const wall = (a, b, n, low, high, tone, shades, to = pile) => {
    const m = madeOf(tone);
    const long = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const first = to.corners;
    [[a, low[0], 0, shades[0]], [b, low[1], long, shades[0]], [b, high[1], long, shades[1]], [a, high[0], 0, shades[1]]].forEach(([q, h, u, shade]) => {
      to.shade = shade;
      to.corner(at(q[0], h, q[1]), n, m, u / m.size + a[0] * 0.37, -h / m.size);
    });
    to.shade = 255;
    to.triangle(first, first + 1, first + 2);
    to.triangle(first, first + 2, first + 3);
  };
  /** A flat picture on a wall: its middle `u` along the wall, `h` up, and how far it stands out. */
  const patch = (w, u, h, wide, high, out, tone, uv, to = pile) => {
    const m = madeOf(tone);
    const first = to.corners;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const q = w.at(u + (x * wide) / 2);
      const o = at(q[0], h + (y * high) / 2, q[1]);
      to.corner([0, 1, 2].map((i) => o[i] + w.n[i] * out), w.n, m, uv ? (x < 0 ? uv[0] : uv[1]) : (x * wide) / 2 / m.size, uv ? (y < 0 ? uv[3] : uv[2]) : (-y * high) / 2 / m.size);
    }
    to.triangle(first, first + 1, first + 2);
    to.triangle(first, first + 2, first + 3);
  };
  /** A bar on a wall, standing out `out` meters. Only the sides somebody can see: its front, and from above or below when it is flat, from left and right when it stands. */
  const bar = (w, u, h, wide, high, out, tone, to) => {
    const q = w.at(u);
    const o = { x: f.px(q[0], q[1]), y: h, z: f.pz(q[0], q[1]), f: w.n, u: [0, 1, 0], r: cross(w.n, [0, 1, 0]) };
    const [x, y] = [wide / 2, high / 2];
    const side = (n, ...corners) => to.panel(corners.map(([s, a, t]) => point(o, s, a, t)), tone, n);
    side(o.f, [out, -y, -x], [out, -y, x], [out, y, x], [out, y, -x]);
    if (out < 0.08) return;
    side(o.u, [0, y, -x], [0, y, x], [out, y, x], [out, y, -x]);
    side(neg(o.u), [0, -y, -x], [0, -y, x], [out, -y, x], [out, -y, -x]);
  };

  const walls = [
    { n: right, a: [-s1, t1], b: [s1, t1] },
    { n: neg(right), a: [s1, -t1], b: [-s1, -t1] },
    { n: ahead, a: [s1, t1], b: [s1, -t1], end: true },
    { n: neg(ahead), a: [-s1, -t1], b: [-s1, t1], end: true },
  ];
  walls.forEach((w, side) => {
    const { a, b, n } = w;
    const long = Math.hypot(a[0] - b[0], a[1] - b[1]);
    w.at = (u) => [a[0] + ((b[0] - a[0]) * (u + long / 2)) / long, a[1] + ((b[1] - a[1]) * (u + long / 2)) / long];
    const eave = [a, b].map((q) => top(q[0], t1));
    const low = [a, b].map((q) => Math.min(ground(q[0] * 1.03, q[1] * 1.03), eave[0] - 2));
    const foot = Math.min(...low) - 0.7;
    const high = Math.min(...eave) - Math.max(...low);
    // Stone at the foot, plaster, and under the roof boards.
    const stone = low.map((v) => v + 0.55);
    wall(a, b, n, [foot, foot], stone, STONE, [170, 215]);
    // The wind has piled snow up against it, and people have thrown more on top when they cleared their door.
    const bank = (i, k, h) => {
      const u = (i / 4 - 0.5) * (long + 1.6 * k);
      const q = w.at(u);
      const [s, t] = [q[0] + (w.end ? Math.sign(a[0]) * k : 0), q[1] + (w.end ? 0 : Math.sign(a[1]) * k)];
      return at(s, ground(s, t) + h, t);
    };
    const heap = (i) => 0.28 + 0.5 * dice(p, 60 + side * 5 + i);
    pile.net([0, 1, 2, 3, 4].map((i) => [bank(i, 0.02, heap(i)), bank(i, 0.38, heap(i) * 0.72), bank(i, 1.15, -0.04)]), 'snow', [n[0], 1, n[2]]);
    const share = kind.boards ?? (dice(p, 3) < 0.25 ? 0 : dice(p, 3) < 0.4 ? 1 : 0.5);
    const change = Math.max(...stone) + (share === 1 ? 0 : share === 0 ? 1e9 : Math.max(0, Math.floor((high * (1 - share)) / 3) * 3 - 0.55));
    const middle = eave.map((v, i) => Math.max(stone[i], Math.min(v, change)));
    if (share < 1) wall(a, b, n, stone, middle, plaster, [200, 245]);
    if (middle[0] < eave[0]) wall(a, b, n, middle, eave, boards, [235, 190]);
    const upper = middle[0] < eave[0] ? boards : plaster;
    if (w.end && gable) {
      const m = madeOf(upper);
      const first = pile.corners;
      pile.shade = 200;
      for (const [q, h] of [[a, eave[0]], [b, eave[1]], [[a[0], 0], top(a[0], 0)]]) pile.corner(at(q[0], h, q[1]), n, m, q[1] / m.size, -h / m.size);
      pile.shade = 255;
      pile.triangle(first, first + 1, first + 2);
    }
    if (share > 0 && share < 1 && middle[0] < eave[0] && near) bar(w, 0, middle[0], long, 0.16, 0.05, DARK, near);

    // Windows, a row for each storey, and a door.
    const base = Math.max(...low);
    const storeys = kind.one ? 1 : Math.max(1, Math.round(high / 3));
    const count = Math.max(1, Math.floor((long - 1.2) / 2.7));
    const apart = long / count;
    const door = side === Math.floor(dice(p, 4) * 2) ? Math.floor(dice(p, 5) * count) : -1;
    for (let k = 0; k < storeys + (w.end && gable ? 1 : 0); k++) {
      const attic = k === storeys;
      const h = attic ? eave[0] + 0.95 : base + 1.75 + k * ((high - 0.3) / storeys);
      for (let i = 0; i < (attic ? 1 : count); i++) {
        const u = attic ? 0 : (i + 0.5) * apart - long / 2;
        const luck = dice(p, 11 + side * 131 + k * 17 + i);
        if (luck > 0.93 || h > (attic ? top(a[0], 0) - 1 : Math.min(...eave) - 1)) continue;
        if (k === 0 && i === door) {
          patch(w, u, base + 1.02, 1.3, 2.3, 0.03, FRAME);
          patch(w, u, base + 0.98, 1.02, 2.08, 0.045, DARK);
          patch(w, u, base + 1.72, 0.5, 0.4, 0.055, ['bits', 1, 0.5, 0.16, 0, 0.11], CURTAIN);
          if (near) bar(w, u, base + 2.45, 1.9, 0.12, 0.75, DARK, near), bar(w, u, base + 2.58, 1.96, 0.16, 0.8, 'snow', near);
          continue;
        }
        const wide = attic ? 0.85 : 1.05;
        const tall = attic ? 1 : 1.35;
        const home = luck < lit;
        patch(w, u, h, wide + 0.28, tall + 0.28, 0.025, FRAME);
        if (!home) patch(w, u, h, wide, tall, 0.04, PANE, GLASS);
        else if (luck < lit * 0.5) patch(w, u, h, wide, tall, 0.04, ['bits', 1, 0.62, 0.3, 0, 0.22], ROOM);
        else patch(w, u, h, wide, tall, 0.04, ['bits', 1, luck < lit * 0.75 ? 0.44 : 0.56, 0.17, 0, 0.1 + 0.05 * dice(p, luck)], CURTAIN);
        if (!near) continue;
        bar(w, u, h, 0.05, tall, 0.07, FRAME, near);
        bar(w, u, h + tall * 0.16, wide, 0.045, 0.07, FRAME, near);
        bar(w, u, h - tall / 2 - 0.1, wide + 0.34, 0.07, 0.15, FRAME, near);
        if (luck * 7 % 1 < 0.7 && !kind.bare) bar(w, u, h - tall / 2 - 0.045, wide + 0.26, 0.06, 0.13, 'snow', near);
        if (upper === plaster && !attic && dice(p, 6) < 0.6) for (const x of [-1, 1]) bar(w, u + x * (wide / 2 + 0.36), h, 0.4, tall + 0.05, 0.05, boards, near);
      }
    }
  });

  // The roof. On most of them lies the snow of the whole winter. It comes down over the eaves, and there you see how deep it is.
  const bare = kind.bare || p.name === 'tin roof';
  const over = gable ? 0.6 : 0.3;
  const a = s1 + (gable ? 0.45 : 0.25);
  const deep = bare ? 0.05 : 0.2 + 0.22 * dice(p, 7);
  const cover = bare ? TIN : 'snow';
  const quad = (points, tone, n, shade = 255, to = pile) => { to.shade = shade; to.panel(points, tone, n); to.shade = 255; };
  const lift = 0.035; // over the block
  const Y = (s, t, down) => top(s, t) + lift - down;
  const P = (s, t, down) => at(s, Y(s, t, down), t);
  if (gable) {
    for (const k of [-1, 1]) {
      const e = k * (t1 + over);
      const n = unit([right[0] * k * rise, 1, right[2] * k * rise]);
      const out = right.map((v) => v * k);
      // The edge of the snow is round.
      const r = bare ? 0.02 : 0.16;
      quad([P(-a + r, e - k * r, 0), P(a - r, e - k * r, 0), P(a - r, 0, 0), P(-a + r, 0, 0)], cover, n);
      quad([P(-a, e, deep * 0.5), P(a, e, deep * 0.5), P(a - r, e - k * r, 0), P(-a + r, e - k * r, 0)], cover, unit([out[0], 0.8, out[2]]));
      quad([P(-a, e, deep), P(a, e, deep), P(a, e, deep * 0.5), P(-a, e, deep * 0.5)], cover, out);
      quad([P(-a, e, deep + 0.17), P(a, e, deep + 0.17), P(a, e, deep), P(-a, e, deep)], DARK, out);
      quad([P(-a, e, deep + 0.17), P(a, e, deep + 0.17), P(a, 0, deep + 0.17), P(-a, 0, deep + 0.17)], SOFFIT, neg(n), 110);
      for (const j of [-1, 1]) {
        const way = ahead.map((v) => v * j);
        const q = (t, down, back = 0) => at(j * (a - back), Y(j * a, t, down), t);
        quad([q(e, deep + 0.2), q(e, deep), q(0, deep), q(0, deep + 0.2)], DARK, way);
        quad([q(e, deep), q(e, deep * 0.5), q(0, deep * 0.5), q(0, deep)], cover, way);
        quad([q(e, deep * 0.5), q(e - k * r, 0, r), q(0, 0, r), q(0, deep * 0.5)], cover, unit([way[0], 0.8, way[2]]));
      }
    }
  } else {
    // A flat roof is skied on, so only its edge is dressed: a board all around, and snow hanging over it.
    for (const w of walls) {
      const A = (q) => [q[0] * (1 + 0.16 / s1), q[1] * (1 + 0.16 / t1)];
      const [b0, b1] = [A(w.a), A(w.b)];
      const h = [b0, b1].map((q) => p.roof(Math.max(-p.long / 2, Math.min(p.long / 2, q[0])), 0) + 0.03);
      const e = (i, down) => at((i ? b1 : b0)[0], h[i] - down, (i ? b1 : b0)[1]);
      const inner = (i) => at((i ? w.b : w.a)[0] * 0.985, h[i] + 0.01, (i ? w.b : w.a)[1] * 0.985);
      const hangs = bare ? 0.03 : 0.16;
      quad([e(0, hangs + 0.3), e(1, hangs + 0.3), e(1, hangs), e(0, hangs)], DARK, w.n);
      quad([e(0, hangs), e(1, hangs), e(1, 0), e(0, 0)], cover, w.n);
      quad([e(0, 0), e(1, 0), inner(1), inner(0)], cover, [0, 1, 0]);
    }
  }

  // A chimney against one end of the house, with its own cap of snow.
  if (gable && !kind.bare && dice(p, 8) < 0.75) {
    const j = dice(p, 9) < 0.5 ? -1 : 1;
    const t = (dice(p, 10) - 0.5) * p.wide * 0.5;
    const o = { x: f.px(j * s1, t), y: 0, z: f.pz(j * s1, t), f: ahead.map((v) => v * j), u: [0, 1, 0], r: right };
    const high = top(0, 0) + 0.9;
    pile.box(o, -0.05, 0.62, ground(j * (s1 + 0.4), t) - 0.5, high, -0.42, 0.42, ['stone', 0.95, 0.72, 0.6]);
    pile.box(o, -0.12, 0.7, high, high + 0.1, -0.5, 0.5, STONE, true);
    pile.box(o, -0.08, 0.66, high + 0.1, high + 0.26, -0.46, 0.46, 'snow');
  }
}
