// Rails as you see them from close by: pipes welded to legs, legs bolted to feet that stand in the snow, boxes with a
// plastic top screwed down between two steel edges, trunks that have lost their bark where everybody slides. All of it
// follows the same lines as the skis do (sim/land/rails.js). From further away rails.js draws the simple version.

import { has, put } from '../real/things-kit.js';
import { bends, bent, beside, ground, legs, along, STEEL, SOLID, BODY, circle } from './rails.js';
import { luck, rim, stand, unit } from './pile.js';

const DEG = 180 / Math.PI;
const SHEET = 2.4; // meters of plastic in one piece
const RIB = 1.15; // meters between the ribs of a box
const facesOf = ([fx, fz]) => Math.atan2(fx, -fz) * DEG;

/** Soft random waves along something, -1 to 1. */
const wave = (s, k) => 0.5 * Math.sin(s * 1.7 + k * 9) + 0.32 * Math.sin(s * 3.9 + k * 23) + 0.18 * Math.sin(s * 8.3 + k * 41);

/** A leg from under the rail down to its foot. `pitch` is how much the rail climbs here, in degrees. */
function leg(pile, x, y, z, way, { r = 0.024, pitch = 0, tone = 'leg', plate = true } = {}) {
  const low = ground(x, z);
  const gap = y - low;
  if (gap < 0.06 || gap > 12) return;
  const thick = gap > 2.5 ? r * 1.7 : r;
  const faces = facesOf(way);
  pile.pole([x, low - 0.1, z], [x, y - 0.004, z], thick, tone, 9, thick, false);
  if (plate) put(pile, 'saddle', stand(x, y, z, faces, pitch));
  if (gap > 0.14) put(pile, gap > 0.34 ? 'foot' : 'footlow', stand(x, low, z, faces), { height: ground, wide: gap > 1.6 ? 1.35 : 1, high: gap > 1.6 ? 1.35 : 1 });
}

/** How steep the line is at a leg, in degrees, from two points of it. */
function pitchAt(points, x, z) {
  let best = [Infinity, 0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1e-6;
    const u = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[2]) * (b[2] - a[2])) / (l * l)));
    const d = Math.hypot(a[0] + (b[0] - a[0]) * u - x, a[2] + (b[2] - a[2]) * u - z);
    if (d < best[0] - 1e-6) best = [d, Math.atan2(b[1] - a[1], l) * DEG];
  }
  return best[1];
}

/** A row of places along a line of points, every so many meters, with the way it runs there. */
function walk(points, every, from = 0) {
  const list = [];
  let left = from;
  for (let i = 1; i < points.length; i++) {
    const l = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]);
    for (; left <= l; left += every) list.push([along(points[i - 1], points[i], left / l), unit([points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]])]);
    left -= l;
  }
  return list;
}

function pipe(pile, r, points, tone) {
  const wide = Math.max(r.wide, 0.07);
  const flat = r.kind === 'flat';
  const deep = flat ? 0.05 : wide;
  if (flat) {
    const { section, facing } = rim(wide, deep, 0.006);
    pile.bar(bent(points), section, tone, { facing });
  } else pile.bar(bent(points), circle(wide / 2, 14), tone, { round: true });
  // Pipes come in pieces of three meters. Where two meet there is a weld.
  if (!flat) for (const [p, d] of walk(points, 3.05, 2.2)) pile.bar([-0.006, 0.006].map((s) => [p[0] + d[0] * s, p[1] + 0.0022 + d[1] * s, p[2] + d[2] * s]), circle(wide / 2 + 0.0022, 14), 'leg', { round: true, ends: false });
  if (r.legs !== false) legs(points, ([x, y, z], way) => leg(pile, x, y - deep, z, way, { pitch: pitchAt(points, x, z) }));
}

/** The bank that the wind and the groomer leave along something that stands on the snow. `line` is its foot, `side` 1 if the bank lies to the right of it. */
export function bank(pile, line, side, { high = 0.12, wide = 0.5, seed = 0 } = {}) {
  const STEPS = 0.34;
  const spots = walk(line, STEPS);
  const last = line.at(-1);
  spots.push([last, spots.at(-1)[1]]);
  const share = [0, 0.08, 0.2, 0.38, 0.64, 1];
  const calm = (s, k) => 0.6 * Math.sin(s * 0.9 + k * 9) + 0.4 * Math.sin(s * 2.3 + k * 23);
  const rows = spots.map(([p, d], i) => {
    const s = i * STEPS;
    const k = Math.min(1, (Math.min(i, spots.length - 1 - i) * STEPS + 0.12) / 1.1);
    const end = Math.sqrt(k * (2 - k)); // it runs out round at both ends
    const h = high * (1 + 0.55 * calm(s, seed)) * end;
    const w = wide * (1 + 0.35 * calm(s * 0.8 + 5, seed + 1)) * (0.4 + 0.6 * end);
    const l = Math.hypot(d[0], d[2]) || 1;
    return share.map((k) => {
      const x = p[0] + (-d[2] / l) * side * (k * w - 0.03);
      const z = p[2] + (d[0] / l) * side * (k * w - 0.03);
      // Hollow toward the snow, so that it ends without an edge.
      return [x, ground(x, z) + h * (1 - k) ** 2.2 - 0.022 * k ** 3 - 0.004 * k, z];
    });
  });
  pile.net(rows, 'snow', [0, 1, 0]);
}

function box(pile, r, points, top) {
  const half = r.wide / 2;
  const edges = [-1, 1].map((side) => beside(points, side * (half - STEEL)));
  for (const e of edges) pile.bar(bent(e), circle(STEEL, 12), 'rail', { round: true });
  const inner = [-1, 1].map((side) => beside(points, side * (half - 0.012)));
  // Places along the middle line, and the same share of the way on both sides.
  const long = [0];
  for (let i = 1; i < points.length; i++) long.push(long[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]));
  const all = long.at(-1);
  const on = (line, s) => {
    let i = 1;
    while (i < points.length - 1 && long[i] < s) i++;
    return along(line[i - 1], line[i], (s - long[i - 1]) / (long[i] - long[i - 1]));
  };
  /** The way it runs, out to the right, and up, at s. */
  const ways = (s) => {
    let i = 1;
    while (i < points.length - 1 && long[i] < s) i++;
    const d = unit([points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]]);
    const l = Math.hypot(d[0], d[2]) || 1;
    const out = [-d[2] / l, 0, d[0] / l];
    return { d, out, up: [out[1] * d[2] - out[2] * d[1], out[2] * d[0] - out[0] * d[2], out[0] * d[1] - out[1] * d[0]] };
  };
  let most = 0;
  for (let s = 0; s <= all; s += 0.6) { const p = on(points, s); most = Math.max(most, p[1] - ground(p[0], p[2])); }
  const solid = r.legs === false || most < SOLID;
  const foot = (p) => (solid ? Math.min(ground(p[0], p[2]) - 0.15, p[1] - 0.08) : p[1] - BODY);

  // Sheets of plastic between the edges, screwed down, with a gap where two of them meet, and at every kink.
  const cuts = [0];
  for (let i = 1; i < points.length; i++) {
    const n = Math.max(1, Math.round((long[i] - long[i - 1]) / SHEET));
    for (let k = 1; k <= n; k++) cuts.push(long[i - 1] + ((long[i] - long[i - 1]) * k) / n);
  }
  const at0 = luck(points[0]) * 7;
  const lift = (p, up, h) => [p[0] + up[0] * h, p[1] + up[1] * h, p[2] + up[2] * h];
  const quad = (a, b, c, d, n, tone, u0, u1, wide) => {
    const k = pile.corners;
    pile.corner(a, n, tone, u0, 0.13);
    pile.corner(b, n, tone, u1, 0.13);
    pile.corner(c, n, tone, u1, 0.13 + wide);
    pile.corner(d, n, tone, u0, 0.13 + wide);
    pile.triangle(k, k + 1, k + 2);
    pile.triangle(k, k + 2, k + 3);
  };
  for (let i = 1; i < cuts.length; i++) {
    const [s0, s1] = [cuts[i - 1] + (i > 1 ? 0.003 : 0), cuts[i] - (i < cuts.length - 1 ? 0.003 : 0)];
    const { up, d } = ways((s0 + s1) / 2);
    const [a, b, c, e] = [on(edges[0], s0), on(edges[0], s1), on(edges[1], s1), on(edges[1], s0)].map((p) => lift(p, up, -0.006));
    quad(a, b, c, e, up, top, (at0 + s0) / 1.3, (at0 + s1) / 1.3, (r.wide - 2 * STEEL) / 1.3);
    for (const [p, q] of [[a, e], [b, c]]) quad(p, q, lift(q, up, -0.014), lift(p, up, -0.014), d.map((v) => (p === a ? -v : v)), 'plastic', 0, 0.3, 0.01);
    const n = Math.max(2, Math.round((s1 - s0) / 0.55));
    for (let k = 0; k <= n; k++) {
      const s = s0 + 0.06 + ((s1 - s0 - 0.12) * k) / n;
      for (const side of [0, 1]) {
        const o = ways(s).out;
        const t = (half - STEEL * 2 - 0.022) * (side ? 1 : -1);
        const p = lift(on(points, s), up, -0.0062);
        pile.head([p[0] + o[0] * t, p[1], p[2] + o[2] * t], up, 0.0075, 0.0014, 'steel', 6);
      }
    }
  }

  // Its sides: a strip of steel under each edge, ribs with bolts, and painted panels between them.
  const rows = Math.max(1, Math.round(all / 0.9));
  for (const side of [0, 1]) {
    const line = Array.from({ length: rows + 1 }, (_, i) => on(inner[side], (all * i) / rows));
    for (let i = 1; i <= rows; i++) {
      const [p, q] = [line[i - 1], line[i]];
      const { out } = ways((all * (i - 0.5)) / rows);
      const n = out.map((v) => (side ? v : -v));
      pile.panel([[p[0], p[1] - STEEL, p[2]], [q[0], q[1] - STEEL, q[2]], [q[0], foot(q), q[2]], [p[0], foot(p), p[2]]], 'panel', n);
    }
    const proud = (k) => (p) => { const { out } = ways(all / 2); return [p[0] + out[0] * (side ? k : -k), p[1] - STEEL * 1.35, p[2] + out[2] * (side ? k : -k)]; };
    const strip = rim(0.014, 0.05, 0.003);
    pile.bar(beside(points, (side ? 1 : -1) * (half - 0.009)).map((p) => [p[0], p[1] - STEEL * 1.35, p[2]]), strip.section, 'leg', { facing: strip.facing });
    const n = Math.max(1, Math.round(all / RIB));
    for (let k = 0; k <= n; k++) {
      const s = Math.min(all - 0.03, Math.max(0.03, (all * k) / n));
      const p = proud(0.011)(on(inner[side], s));
      const { out, d } = ways(s);
      const low = solid ? ground(p[0], p[2]) - 0.1 : p[1] - BODY + STEEL;
      if (p[1] - low < 0.14) continue;
      const rib = rim(0.05, 0.016, 0.003);
      const turn = side ? 1 : -1;
      // Upright bars: their outline lies flat, so they are pulled from below to above.
      pile.bar([[p[0], low, p[2]], [p[0], p[1] - 0.045, p[2]]], upright(rib.section, d, out, turn), 'leg', { facing: upright(rib.facing, d, out, turn) });
      for (const h of [p[1] - 0.085, Math.max(low + 0.16, p[1] - Math.min(0.4, (p[1] - low) * 0.62))]) {
        if (h < ground(p[0], p[2]) + 0.05 || h > p[1] - 0.06) continue;
        pile.head([p[0], h, p[2]], out.map((v) => v * turn), 0.011, 0.007, 'steel', 6);
      }
    }
    if (solid) bank(pile, line.map((p) => [p[0], ground(p[0], p[2]), p[2]]), side ? 1 : -1, { high: 0.1, wide: 0.42, seed: side * 3 + at0 });
  }
  // Closed at both ends.
  for (const s of [0, all]) {
    const [a, c] = [on(inner[0], s), on(inner[1], s)];
    const { d } = ways(s);
    const l = Math.hypot(d[0], d[2]);
    const n = [d[0] / l, 0, d[2] / l].map((v) => (s ? v : -v));
    pile.panel([[a[0], a[1] - 0.006, a[2]], [c[0], c[1] - 0.006, c[2]], [c[0], foot(c), c[2]], [a[0], foot(a), a[2]]], 'panel', n);
  }
  if (solid) return;
  const under = (i) => inner.map((l) => on(l, (all * i) / rows)).map((p) => [p[0], p[1] - BODY, p[2]]);
  for (let i = 1; i <= rows; i++) { const [[a, c], [b, e]] = [under(i - 1), under(i)]; pile.panel([a, b, e, c], 'panel', [0, -1, 0]); }
  for (const side of [-1, 1]) legs(beside(points, side * (half - 0.07)), ([x, y, z], way) => leg(pile, x, y - BODY, z, way, { r: 0.036, plate: false }), 3.4);
}

/** An outline that was drawn as [along the box, out of it], as [right, up] for a bar that goes straight up. */
function upright(list, d, out, turn) {
  // A bar without a level piece takes [1, 0, 0] as its right, so right is east and up is south of it (pile.js: bar).
  const l = Math.hypot(d[0], d[2]) || 1;
  return list.map(([a, b]) => {
    return [(d[0] / l) * a + out[0] * turn * b, (d[2] / l) * a + out[2] * turn * b];
  });
}

function log(pile, r, points) {
  const half = r.wide / 2;
  const fine = [];
  for (const [p, d] of walk(points, 0.34)) fine.push([p, d]);
  const last = points.at(-1);
  if (Math.hypot(fine.at(-1)[0][0] - last[0], fine.at(-1)[0][2] - last[2]) > 0.05) fine.push([last, fine.at(-1)[1]]);
  const seed = luck(points[0]) * 50;
  const SIDES = 14;
  /** Around the trunk: its top stays where the skis are, the rest is as crooked as trees are. */
  const ring = ([p, d], i, a) => {
    const l = Math.hypot(d[0], d[2]) || 1;
    const out = [-d[2] / l, 0, d[0] / l];
    const up = [-(d[0] * d[1]) / l, l, -(d[2] * d[1]) / l];
    const loose = Math.min(1, Math.abs(a) / 1.2);
    const R = half * (1 + loose * 0.09 * (wave(i * 0.5 + seed, 1) + Math.sin(a * 3 + seed + i * 0.35)));
    return [0, 1, 2].map((k) => p[k] + out[k] * Math.sin(a) * R + up[k] * (Math.cos(a) * R - half));
  };
  const strip = (from, to, n, tone) => pile.net(fine.map((f, i) => Array.from({ length: n + 1 }, (_, j) => ring(f, i, from + ((to - from) * j) / n))), tone, null, (i, j) => [i * 0.34 + seed, (from + ((to - from) * j) / n) * half + seed]);
  strip(-0.62, 0.62, 4, 'slid'); // where everybody slides there is no bark any more
  strip(0.62, Math.PI * 2 - 0.62, SIDES - 4, r.tone && r.tone !== 'wood' ? r.tone : 'bark');
  for (const [f, i, s] of [[fine[0], 0, -1], [fine.at(-1), fine.length - 1, 1]]) pile.panel(Array.from({ length: SIDES }, (_, q) => ring(f, i, (q / SIDES) * Math.PI * 2)), 'end', f[1].map((v) => v * s));
  legs(points, ([x, y, z], way) => {
    const low = ground(x, z);
    const gap = y - r.wide * 0.94 - low;
    if (gap > 0.16 && gap < 4) put(pile, 'trestle', stand(x, low, z, facesOf(way)), { high: gap, wide: Math.max(0.8, Math.min(1.5, half / 0.15)) });
    else if (gap > 0.02) pile.pole([x - way[1] * 0.4, low + gap * 0.45, z + way[0] * 0.4], [x + way[1] * 0.4, low + gap * 0.45, z - way[0] * 0.4], Math.max(0.05, gap * 0.55), 'bark', 9);
    if (half < 0.14) return;
    const side = Math.sin(x * 12.9898 + z * 78.233) > 0 ? 1 : -1; // what is left of a branch, never on top
    const from = [x + way[0] * 0.9, y - half, z + way[1] * 0.9];
    pile.pole(from, [from[0] - way[1] * side * (half + 0.13), from[1] + 0.05, from[2] + way[0] * side * (half + 0.13)], 0.036, 'bark', 7, 0.026);
  }, 4.5);
  const side = (k) => fine.map(([p, d]) => { const l = Math.hypot(d[0], d[2]) || 1; return [p[0] - (d[2] / l) * k * half * 0.8, 0, p[2] + (d[0] / l) * k * half * 0.8, p[1] - r.wide]; });
  // Where it touches the snow, snow lies against it.
  for (const k of [-1, 1]) {
    const low = side(k).filter((p) => p[3] - ground(p[0], p[2]) < 0.06).map((p) => [p[0], ground(p[0], p[2]), p[2]]);
    if (low.length > 2) bank(pile, low, k, { high: 0.1, wide: 0.34, seed });
  }
}

/** Put one rail on the pile, with everything you can see from two meters away. */
export function drawRailNear(pile, r, line) {
  if (!r.drawn || r.count < 2) return;
  const points = bends(r, 0.0015);
  if (r.kind === 'box') return box(pile, r, points, r.tone && r.tone !== 'dark' ? r.tone : 'plastic');
  if (r.kind === 'log') return log(pile, r, points);
  const tone = r.tone && r.tone !== 'steel' ? r.tone : 'rail';
  if (r.kind === 'wire') {
    line(points, Math.max(0.035, r.wide), 'rail');
    if (r.legs !== false) for (const p of [points[0], points.at(-1)]) leg(pile, p[0], p[1] + 0.05, p[2], [1, 0], { r: 0.05, plate: false });
    return;
  }
  pipe(pile, r, points, tone);
}
export const ready = () => has('foot');
