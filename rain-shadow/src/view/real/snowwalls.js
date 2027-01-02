// The cut sides of every jump except Pour's, which has its own (snowkicker.js). Somebody pushed these up with the cat and
// cut them with a saw and a shovel as well: so a skin of uneven snow stands a finger in front of the even walls that nets.js
// draws, with a worn edge at the top, a slope of loose snow at its foot, and a lip that many skis have rounded.
//
// Every stroke you see comes from the picture of Pour's walls. Each wall starts somewhere else in it.

import * as THREE from 'three/webgpu';
import { attribute, sign, vec3, vec4 } from 'three/tsl';
import * as W from '../../sim/world.js';
import { pieces } from '../../sim/land/pieces.js';
import { KIND } from '../tones.js';
import { TO_SUN } from './light.js';
import { snowLook, wallLook } from './snow.js';
import { CUTS } from './snowtiles.js';

const BAND = 2.7; // meters of height in the picture. Higher walls have it again, upside down, as if they were built in lifts
const LOW = 0.22; // a wall that is lower than that is only a bank
const OUT = 0.045; // how far the skin stands in front of the even wall, at least
const PIXEL = 0.0092; // meters for each point of the picture (art/snow_kicker.py)
/** The long stretch of wall in the picture: the side in the shade and the one in the sun. Its first and last meters are corners. */
const PARTS = [{ row: 2, from: 2.3 }, { row: 348, from: 2.3 }];
const USED = 13.2; // meters of it
const TALL = 332 * PIXEL;

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** Uneven, but the same every time: 0 to 1, changing about once for each step of x and y. */
function rough(x, y) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const [a, b] = [smooth(x - i), smooth(y - j)];
  const at = (p, q) => {
    let t = Math.imul(p, 374761393) ^ Math.imul(q, 668265263);
    t = Math.imul(t ^ (t >>> 15), 2246822519);
    return ((t ^ (t >>> 13)) >>> 0) / 4294967296;
  };
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}

/** How far out an even wall is when it has come down this part of its height (shapes.js): it starts level and ends level. */
const bow = (k) => 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, k)) / 3);

/** All jumps of the map but Pour: where the lip is, and the way around them. */
export const jumps = () => pieces.filter((p) => p.kind === 'jump' && p.name !== 'Pour');

/**
 * Around one side of a jump, from where the kicker is knee high to the lip, along the face beside the lip, and down the deck
 * until its wall has become a slope. `side` is 1 on the right, seen downhill. Each place has its top and its foot,
 * both { x, y, z }, which way the wall faces there (nx, nz), how high it is, and how many meters along we are.
 */
export function aroundJump(p, side, step = 0.24) {
  const f = p.frame;
  const inner = p.halfAt(p.lip.s - 0.6); // the kicker at its lip, and the deck behind it, which is wider
  const outer = p.halfAt(p.lip.s + 0.6);
  let lip = p.lip.s - 0.6;
  while (lip < p.lip.s + 0.6 && p.halfAt(lip) < inner + (outer - inner) * 0.5) lip += 0.01;
  if (outer - inner < 0.3) lip = p.lip.s;
  const places = [];
  const high = (s, t) => W.height(f.px(s, t * side), f.pz(s, t * side));
  const put = (s, t, s2, t2, top, foot, ns, nt) => {
    const at = (a, b, y) => ({ x: f.px(a, b * side), y, z: f.pz(a, b * side) });
    places.push({
      s, t, top: at(s, t, top), foot: at(s2, t2, foot), high: top - foot, d: 0,
      nx: f.fx * ns - f.fz * nt * side, nz: f.fz * ns + f.fx * nt * side,
    });
  };
  const along = (s, ns = 0) => {
    const half = p.halfAt(s);
    const inside = s < lip ? Math.min(s, lip - 0.03) : Math.max(s, p.lip.s + 0.03);
    // Behind the lip the wall gets wider and wider, until it is a slope.
    let wide = 0.36;
    while (wide < 3.8 && high(inside, half + wide) - high(inside, half + wide + 0.12) > 0.05) wide += 0.12;
    put(s, half, s, half + wide, high(inside, half - 0.02), high(inside, half + wide + 0.04), ns, 1);
  };
  const tall = (s) => high(s, p.halfAt(s) - 0.02) - high(s, p.halfAt(s) + 0.42);
  let from = lip - 0.1;
  while (from > 0.3 && tall(from - 0.25) > LOW * 0.6) from -= 0.25;
  let to = lip + 0.3;
  while (to < p.long - 0.5 && tall(to + 0.25) > LOW * 1.4) to += 0.25;
  const parts = [[], [], []];
  const fill = (part, a, b, fn) => {
    const n = Math.max(1, Math.ceil((b - a) / step));
    const first = places.length;
    for (let i = 0; i <= n; i++) fn(a + ((b - a) * i) / n);
    parts[part] = [first, places.length];
  };
  if (lip - from > 0.6) fill(0, from, lip - 0.02, (s) => along(s));
  if (outer - inner > 0.4) fill(1, inner, outer - 0.14, (t) => put(lip, t, lip, t, high(p.lip.s + 0.05, t), high(lip - 0.05, t), -1, 0));
  fill(2, lip, to, (s) => along(s, s === lip ? -1 : 0));
  for (const [a, b] of parts) {
    for (let i = a + 1; i < b; i++) places[i].d = places[i - 1].d + Math.hypot(places[i].top.x - places[i - 1].top.x, places[i].top.z - places[i - 1].top.z);
  }
  return { places, parts: parts.filter((q) => q.length), from, to };
}

/** Points in rows and columns as triangles, and which way each of them faces. */
function makeSheet() {
  const place = [];
  const way = [];
  const spot = [];
  const index = [];
  const size = (a, b, c) => {
    const [x, y, z, u, v, w] = [place[b] - place[a], place[b + 1] - place[a + 1], place[b + 2] - place[a + 2], place[c] - place[a], place[c + 1] - place[a + 1], place[c + 2] - place[a + 2]];
    return Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u);
  };
  return {
    /** `list[row][column]` = [x, y, z, u, v]. It is seen from where `to` points. `hand` goes into the fourth number of its way. */
    add(list, to, hand = 1) {
      const rows = list.length;
      const cols = list[0].length;
      const [o, e0, e1] = [list[0][0], list[0][cols - 1], list[rows - 1][0]].map((q) => q.slice(0, 3));
      const [i, j] = [e0, e1].map((q) => q.map((v, k) => v - o[k]));
      const flip = (i[1] * j[2] - i[2] * j[1]) * to[0] + (i[2] * j[0] - i[0] * j[2]) * to[1] + (i[0] * j[1] - i[1] * j[0]) * to[2] < 0;
      const first = place.length / 3;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const q = list[r][c];
          const [a, b] = [list[r][Math.max(0, c - 1)], list[r][Math.min(cols - 1, c + 1)]];
          const [d, e] = [list[Math.max(0, r - 1)][c], list[Math.min(rows - 1, r + 1)][c]];
          const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], e[0] - d[0], e[1] - d[1], e[2] - d[2]];
          let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
          const l = (Math.hypot(...n) || 1) * (flip ? -1 : 1);
          n = n.map((v) => v / l);
          place.push(q[0], q[1], q[2]);
          way.push(...n, hand);
          spot.push(q[3] ?? 0, q[4] ?? 0);
          if (r && c) {
            const k = first + r * cols + c;
            const [p0, p1, p2, p3] = [k - cols - 1, k - cols, k - 1, k];
            // Where a wall is low its last rows lie in one place. Nothing of them has to be drawn.
            for (const [i0, i1, i2] of [[p0, p1, p2], [p1, p3, p2]]) if (size(i0 * 3, i1 * 3, i2 * 3) > 1e-4) index.push(i0, flip ? i2 : i1, flip ? i1 : i2);
          }
        }
      }
    },
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(way, (v) => Math.round(v * 127)), 4, true));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(spot, 2));
      g.setIndex(index);
      g.computeBoundingSphere();
      return g;
    },
  };
}

/** One side of one jump: its skin, and the loose snow at its foot. */
function dress(p, side, number, wall, loose) {
  let { places, parts } = aroundJump(p, side, 0.5);
  const highest = places.reduce((most, q) => Math.max(most, q.high), 0);
  if (highest < 3.5) ({ places, parts } = aroundJump(p, side));
  else if (highest > 8) ({ places, parts } = aroundJump(p, side, 0.8));
  const row = highest < 1.5 ? 0.25 : highest < 3.5 ? BAND / 5 : BAND / 3; // meters from one row of points down to the next
  const seed = number * 7.3 + side * 31;
  parts.forEach(([a, b], n) => {
    const own = places.slice(a, b);
    const long = own[own.length - 1].d;
    /** How much of the wall there is: it runs out where the kicker begins and where the deck turns into its landing. */
    const there = (q) => smooth((q.high - 0.12) / 0.3) * (n === 0 && parts.length > 1 ? smooth(q.d / 0.5) : 1) * (n === parts.length - 1 ? smooth((long - q.d) / 2) : 1);
    const middle = own[own.length >> 1];
    const sunny = middle.nx * TO_SUN.x + middle.nz * TO_SUN.z > 0.05 ? 1 : 0;
    const begin = rough(seed + n, 3.7) * USED;
    for (let c0 = 0, turn = 0; c0 < own.length - 1; turn++) {
      // So many columns until the picture is used up, and then from its beginning again.
      let c1 = c0;
      const offset = turn === 0 ? begin : 0;
      while (c1 < own.length - 1 && own[c1 + 1].d - own[c0].d + offset < USED) c1++;
      if (c1 === c0) c1 = Math.min(own.length - 1, c0 + 1);
      const list = [];
      const rows = Math.ceil(own.slice(c0, c1 + 1).reduce((most, q) => Math.max(most, q.high), 0) / row);
      for (let r = -2; r <= rows; r++) {
        list.push(own.slice(c0, c1 + 1).map((q) => {
          const much = there(q);
          const down = Math.min(Math.max(q.high, 0), Math.max(0, r) * row);
          const k = bow(down / Math.max(q.high, 0.01));
          const u = q.d * 1.9 + seed;
          // Flat cuts as wide as a shovel, one a little deeper than the next, and the soft middle wears back.
          const cut = rough(Math.floor(u) * 1.7 + 0.5, down * 0.7 + seed) * 0.055 + rough(u * 2.3, down * 2.6) * 0.03;
          const edge = Math.exp(-((down / 0.13) ** 2)) * (0.02 + 0.05 * rough(u * 0.9, 9.1));
          const out = (OUT + cut - edge * 0.7) * much - 0.05 * (1 - much);
          const from = PARTS[sunny];
          const band = Math.floor(down / BAND + 1e-4);
          const inBand = band % 2 ? BAND - (down - band * BAND) : down - band * BAND;
          const spot = [(from.from + offset + q.d - own[c0].d) / CUTS.long, (from.row * PIXEL + TALL - 0.03 - inBand) / CUTS.tall];
          // Over the edge and onto the snow people ride on.
          if (r < 0) return [q.top.x + q.nx * r * 0.07, q.top.y + (r === -1 ? 0.004 : -0.012) * much - 0.02 * (1 - much), q.top.z + q.nz * r * 0.07, ...spot];
          const y = q.top.y - down - (r === 0 ? edge * 0.5 : 0) - (down >= q.high ? 0.12 : 0);
          return [q.top.x + (q.foot.x - q.top.x) * k + q.nx * out, y, q.top.z + (q.foot.z - q.top.z) * k + q.nz * out, ...spot];
        }));
      }
      wall.add(list, [own[c0].nx, 0, own[c0].nz], -side);
      c0 = c1;
    }
    // What fell off lies against it, here more and there less.
    const slope = [0, 1, 2, 3].map((r) => own.map((q) => {
      const much = there(q) * smooth((q.high - 0.25) / 0.5);
      const u = q.d * 0.8 + seed;
      const wide = (0.3 + 0.75 * rough(u, 1.5) ** 2) * (0.5 + 0.5 * much);
      const tall = (0.1 + 0.34 * rough(u * 0.9, 5.5) ** 1.5 * Math.min(1, q.high / 1.2)) * much;
      const o = [-0.02, 0.33, 0.68, 1][r];
      const lump = (rough(u * 4, r * 1.3) - 0.5) * 0.06 * much * (r === 3 ? 0 : 1);
      const x = q.foot.x + q.nx * (OUT + wide * o);
      const z = q.foot.z + q.nz * (OUT + wide * o);
      return [x, W.height(x, z) + tall * [1, 0.5, 0.16, 0][r] + lump - (r === 3 ? 0.03 : 0) - 0.05 * (1 - much), z];
    }));
    slope[0].forEach((v, i) => (v[1] = Math.min(v[1], own[i].foot.y + (own[i].high - 0.1) * 0.7)));
    loose.add(slope, [0, 1, 0]);
  });
}

/** The lip itself: skis have pushed it over a little, and its edge is broken and round. */
function dressLip(p, number, loose) {
  const f = p.frame;
  const lip = p.lip.s;
  const half = p.halfAt(lip - 0.01);
  const n = Math.ceil((half * 2) / 0.22);
  const drop = p.lip.y - W.height(f.px(lip + 0.08, 0), f.pz(lip + 0.08, 0));
  const slope = (W.height(f.px(lip - 0.02, 0), f.pz(lip - 0.02, 0)) - W.height(f.px(lip - 0.32, 0), f.pz(lip - 0.32, 0))) / 0.3;
  const rows = [[-0.3, 0.003], [-0.1, 0.006], [0.02, 0.002], [0.07, -0.02], [0.085, -0.07], [0.05, -Math.min(0.3, drop) - 0.01]];
  loose.add(rows.map(([s, up], r) => Array.from({ length: n + 1 }, (_, i) => {
    const t = -half + (2 * half * i) / n;
    const u = t * 1.6 + number * 9;
    const used = Math.exp(-((t / 1.5) ** 2)); // most people go over the middle of it
    const more = r > 1 ? (0.4 + 0.9 * rough(u * 2, 3) + 0.25 * used) : 1;
    const a = s * (s > 0 ? more : 1);
    const y = s < 0 ? W.height(f.px(lip + s, t), f.pz(lip + s, t)) : W.height(f.px(lip - 0.02, t), f.pz(lip - 0.02, t)) + slope * a * (1 - 0.5 * used);
    return [f.px(lip + a, t), y + up - (r > 1 && r < 5 ? 0.012 * rough(u * 3, 8) + 0.01 * used : 0), f.pz(lip + a, t)];
  })), [0, 1, 0]);
}

/** Everything of one lane is two things to draw. Answers what has to be told where the eye is. */
export function makeWalls(group) {
  const lanes = new Map();
  const list = [];
  return {
    load() {
      jumps().forEach((p, number) => {
        if (!lanes.has(p.lip.z)) lanes.set(p.lip.z, { wall: makeSheet(), loose: makeSheet() });
        const { wall, loose } = lanes.get(p.lip.z);
        for (const side of [-1, 1]) dress(p, side, number, wall, loose);
        dressLip(p, number, loose);
      });
      const looks = {
        wall: wallLook(sign(attribute('normal', 'vec4').w), attribute('normal', 'vec4').xyz),
        loose: snowLook(vec4(0, 0, 0, KIND.hard / 127), vec3(1), vec4(0, 0, 0, 0.01)),
      };
      for (const sheets of lanes.values()) {
        for (const name in sheets) {
          const mesh = new THREE.Mesh(sheets[name].done(), looks[name]);
          mesh.name = `${name} of a lane`;
          mesh.matrixAutoUpdate = false;
          mesh.receiveShadow = true;
          mesh.renderOrder = -2;
          group.add(mesh);
          const { center, radius } = mesh.geometry.boundingSphere;
          list.push({ mesh, center, far: radius + (name === 'wall' ? 420 : 130) });
        }
      }
    },
    update(eye) {
      for (let i = 0; i < list.length; i++) list[i].mesh.visible = list[i].center.distanceToSquared(eye) < list[i].far ** 2;
    },
  };
}
