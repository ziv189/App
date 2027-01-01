// Rails (p.34, p.36), drawn from the same lines the skis slide on (sim/land/rails.js). Their top edge is exactly where
// those lines are. They are the darkest thing in the picture, because you have to see them at 50 km/h. This is how they
// look from far away. What you see from close by is in rails-near.js.
//
//   round   a pipe on legs
//   flat    a bar on legs
//   box     a long plastic top between two round steel edges. Solid down to the snow, or on legs where it is high up
//   log     a trunk, with a few stubs left on it
//   wire    only a line, and a post at each end

import * as W from '../../sim/world.js';

const BEND = 0.17; // radius of the ends, which are bent down so that nobody gets caught on them
const DROP = 0.14; // and how far they go on straight down
export const STEEL = 0.027; // radius of the steel edges of a box
export const SOLID = 1.25; // a box lower than this stands on the snow with all of its length
export const BODY = 0.3; // how deep one on legs is
const APART = 2.8; // meters between legs

/** A circle with its top at 0, as an outline for Pile.bar. */
export function circle(r, sides) {
  return Array.from({ length: sides }, (_, i) => {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    const fit = r / Math.cos(Math.PI / sides); // the flat on top is where the edge is
    return [Math.sin(a) * fit, Math.cos(a) * fit - r];
  });
}

export const ground = (x, z) => W.height(x, z);
export const along = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** The points of a rail without those that lie on a straight line between their neighbors anyway. */
export function bends(r, flat = 0.004) {
  const all = r.x.map((x, i) => [x, r.y[i], r.z[i]]);
  const kept = [all[0]];
  let from = 0;
  for (let to = 2; to < all.length; to++) {
    for (let i = from + 1; i < to; i++) {
      const p = along(all[from], all[to], (r.s[i] - r.s[from]) / (r.s[to] - r.s[from]));
      if (Math.hypot(p[0] - all[i][0], p[1] - all[i][1], p[2] - all[i][2]) < flat) continue;
      from = to - 1;
      kept.push(all[from]);
      break;
    }
  }
  kept.push(all.at(-1));
  return kept;
}

/** The same line, `t` meters further to the right. */
export function beside(points, t) {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const before = Math.atan2(p[2] - a[2], p[0] - a[0]);
    const after = Math.atan2(b[2] - p[2], b[0] - p[0]);
    const from = i === 0 ? after : before;
    const to = i === points.length - 1 ? before : after;
    const half = Math.atan2(Math.sin(to - from), Math.cos(to - from)) / 2;
    const w = from + half;
    const far = t / Math.max(0.4, Math.cos(half));
    return [p[0] - Math.sin(w) * far, p[1], p[2] + Math.cos(w) * far];
  });
}

/** With both ends bent down. */
export function bent(points) {
  const end = (p, from) => {
    const flat = Math.hypot(p[0] - from[0], p[2] - from[2]) || 1;
    const ex = (p[0] - from[0]) / flat;
    const ez = (p[2] - from[2]) / flat;
    const a0 = Math.atan2(p[1] - from[1], flat);
    const put = (a) => {
      const out = BEND * (Math.sin(a0) - Math.sin(a));
      return [p[0] + ex * out, p[1] + BEND * (Math.cos(a) - Math.cos(a0)), p[2] + ez * out];
    };
    const list = [1, 2, 3, 4].map((k) => put(a0 + ((-Math.PI / 2 - a0) * k) / 4));
    const last = list[3];
    return [...list, [last[0], last[1] - DROP, last[2]]];
  };
  return [...end(points[0], points[1]).reverse(), ...points, ...end(points.at(-1), points.at(-2))];
}

/** Calls `each(point, way)` for every place along the rail where a leg belongs: near both ends, at kinks and in between. */
export function legs(points, each, apart = APART) {
  const long = [0];
  for (let i = 1; i < points.length; i++) long.push(long[i - 1] + Math.hypot(...[0, 1, 2].map((c) => points[i][c] - points[i - 1][c])));
  const all = long.at(-1);
  const near = Math.min(0.35, all / 3);
  const must = [near];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b] = [long[i] - long[i - 1], long[i + 1] - long[i]];
    const turn = [0, 1, 2].reduce((sum, c) => sum + ((points[i][c] - points[i - 1][c]) / a) * ((points[i + 1][c] - points[i][c]) / b), 0);
    if (turn < 0.995 && long[i] - must.at(-1) > 0.9 && all - near - long[i] > 0.9) must.push(long[i]);
  }
  if (all > 1) must.push(all - near);
  let i = 1;
  const put = (s) => {
    while (i < points.length - 1 && long[i] < s) i++;
    const size = long[i] - long[i - 1];
    each(along(points[i - 1], points[i], (s - long[i - 1]) / size), [(points[i][0] - points[i - 1][0]) / size, (points[i][2] - points[i - 1][2]) / size]);
  };
  must.forEach((s, k) => {
    const from = k ? must[k - 1] : s;
    const n = Math.max(1, Math.round((s - from) / apart));
    for (let q = k ? 1 : n; q <= n; q++) put(from + ((s - from) * q) / n);
  });
}

/** From under the rail down into the ground, unless there is no room for it or nothing under it for a long way. */
function leg(pile, x, y, z, r, tone) {
  const low = ground(x, z);
  const gap = y - low;
  if (gap < 0.05 || gap > 12) return;
  const thick = gap > 2.5 ? r * 1.7 : r;
  pile.pole([x, low - 0.12, z], [x, y, z], thick, tone, gap > 2.5 ? 6 : 5);
}

function box(pile, r, points, tone) {
  const half = r.wide / 2;
  const edges = [-1, 1].map((side) => beside(points, side * (half - STEEL)));
  const inner = [-1, 1].map((side) => beside(points, side * (half - 0.012)));
  for (const e of edges) pile.bar(bent(e), circle(STEEL, 8), 'rail', { round: true });
  // Points close enough together to follow the ground.
  const rows = [[], []];
  let most = 0;
  for (let i = 1; i < points.length; i++) {
    const long = Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]);
    const n = Math.max(1, Math.ceil(long / 1.2));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      for (const side of [0, 1]) {
        const p = along(inner[side][i - 1], inner[side][i], k / n);
        rows[side].push([...p, ground(p[0], p[2])]);
        most = Math.max(most, p[1] - rows[side].at(-1)[3]);
      }
    }
  }
  const solid = r.legs === false || most < SOLID;
  const foot = (p) => (solid ? Math.min(p[3] - 0.15, p[1] - 0.06) : p[1] - BODY);
  const n = rows[0].length;
  for (let i = 1; i < n; i++) {
    const [a, b] = [rows[0][i - 1], rows[0][i]]; // left
    const [c, d] = [rows[1][i - 1], rows[1][i]]; // right
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const out = [-(b[2] - a[2]) / l, 0, (b[0] - a[0]) / l];
    const up = [-((b[0] - a[0]) * (b[1] - a[1])) / l, l, -((b[2] - a[2]) * (b[1] - a[1])) / l].map((v) => v / Math.hypot(l, b[1] - a[1]));
    const top = (p) => [p[0], p[1] - 0.006, p[2]];
    const under = (p) => [p[0], p[1] - STEEL, p[2]];
    const low = (p) => [p[0], foot(p), p[2]];
    pile.panel([top(a), top(b), top(d), top(c)], tone || 'plastic', up);
    pile.panel([under(a), under(b), low(b), low(a)], 'panel', out.map((v) => -v));
    pile.panel([under(c), under(d), low(d), low(c)], 'panel', out);
    if (!solid) pile.panel([low(a), low(b), low(d), low(c)], 'panel', up.map((v) => -v));
  }
  for (const [i, j] of [[0, 1], [n - 1, n - 2]]) {
    const [a, c] = [rows[0][i], rows[1][i]];
    const l = Math.hypot(a[0] - rows[0][j][0], a[2] - rows[0][j][2]) || 1;
    const way = [(a[0] - rows[0][j][0]) / l, 0, (a[2] - rows[0][j][2]) / l];
    pile.panel([[a[0], a[1] - 0.006, a[2]], [c[0], c[1] - 0.006, c[2]], [c[0], foot(c), c[2]], [a[0], foot(a), a[2]]], 'panel', way);
  }
  if (solid) return;
  for (const side of [-1, 1]) legs(beside(points, side * (half - 0.07)), ([x, y, z]) => leg(pile, x, y - BODY, z, 0.04, 'rail'), 3.4);
}

function log(pile, r, points) {
  const half = r.wide / 2;
  const tone = r.tone === 'wood' ? 'bark' : r.tone || 'bark';
  pile.bar(points, circle(half, 9), tone, { round: true, endTone: 'end' });
  legs(points, ([x, y, z], [fx, fz]) => {
    leg(pile, x, y - r.wide * 0.9, z, Math.max(0.05, Math.min(0.1, half * 0.5)), tone);
    if (half < 0.14) return;
    // What is left of a branch. Never on top, where you slide.
    const side = Math.sin(x * 12.9898 + z * 78.233) > 0 ? 1 : -1;
    const from = [x + fx * 0.9, y - half, z + fz * 0.9];
    pile.pole(from, [from[0] - fz * side * (half + 0.16), from[1] + 0.05, from[2] + fx * side * (half + 0.16)], 0.035, tone, 5, 0.022);
  }, 4.5);
}

/** Put one rail on the pile. `line(points, thick, tone)` takes what is too thin for triangles. */
export function drawRail(pile, r, line) {
  if (!r.drawn || r.count < 2) return;
  const points = bends(r);
  if (r.kind === 'box') return box(pile, r, points, r.tone);
  if (r.kind === 'log') return log(pile, r, points);
  const tone = r.tone && r.tone !== 'steel' ? r.tone : 'rail';
  if (r.kind === 'wire') {
    line(points, Math.max(0.035, r.wide), 'rail');
    if (r.legs !== false) for (const p of [points[0], points.at(-1)]) leg(pile, p[0], p[1] + 0.05, p[2], 0.05, tone);
    return;
  }
  const wide = Math.max(r.wide, 0.07);
  const deep = r.kind === 'flat' ? 0.05 : wide;
  const section = r.kind === 'flat' ? [[-wide / 2, 0], [wide / 2, 0], [wide / 2, -deep], [-wide / 2, -deep]] : circle(wide / 2, 8);
  pile.bar(bent(points), section, tone, { round: r.kind !== 'flat' });
  if (r.legs !== false) legs(points, ([x, y, z]) => leg(pile, x, y - deep, z, 0.026, tone));
}
