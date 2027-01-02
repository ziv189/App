// A pile of triangles that becomes one mesh. What people built is put together here from a few simple shapes, boxes, bars
// pulled along a line and flat panels, and from the models that were made in Blender (real/things-kit.js). Each corner
// keeps its place, the way it faces, where on its sheet it lies and what it is made of (real/things-look.js): 32 bytes.

import * as THREE from 'three/webgpu';
import { sheetOf } from '../real/things-look.js';

/** Plain colors, for whoever draws without the sheets: cables, cloth, smoke. */
export const TONES = {
  wall: 0x59616a, roof: 0x434a52, wood: 0x6a6258, steel: 0x3f464d, dark: 0x22272c, snow: 0xc4cad1, rock: 0x5d6063,
  orange: 0xe2591c, pink: 0xe4588f, rail: 0x14171a, plastic: 0x2b3036, panel: 0x1d2125, end: 0x8b8071, board: 0x8d8375,
  skin: 0x77695f, bark: 0x38332e,
};

/** How many meters one sheet covers. Wood and everything that is pulled along a line runs along it. */
const SIZE = { wood: 1, boards: 1.35, bark: 0.9, zinc: 0.9, paint: 1.1, slide: 1.5, plastic: 1.3, tin: 1.25, weave: 0.6, stone: 1.1, snow: 1.2, bits: 1 };
const GRAIN = new Set(['wood', 'bark', 'slide', 'plastic']);

/** What things are made of: [sheet, red, green, blue, how worn the paint is, how much it glows]. */
export const MADE = {
  wall: ['boards', 0.5, 0.46, 0.43], roof: ['tin', 0.5, 0.52, 0.55], wood: ['wood', 0.92, 0.88, 0.84], steel: ['zinc', 1, 1, 1],
  dark: ['paint', 0.014, 0.016, 0.019, 0.17], snow: ['snow', 1, 1, 1], rock: ['stone', 1, 1, 1],
  orange: ['plastic', 1, 0.3, 0.055, 0, 0.3], pink: ['weave', 0.78, 0.1, 0.27],
  rail: ['slide', 0.011, 0.012, 0.015, 0.34], leg: ['paint', 0.013, 0.014, 0.017, 0.24], plastic: ['plastic', 0.036, 0.039, 0.046], panel: ['paint', 0.013, 0.014, 0.018, 0.13],
  slid: ['wood', 1, 0.9, 0.78],
  end: ['wood', 1, 0.92, 0.8], board: ['wood', 1, 0.94, 0.86], skin: ['plastic', 0.42, 0.33, 0.27], bark: ['bark', 1, 1, 1],
  dye: ['bits', 0.05, 0.16, 0.42], red: ['paint', 0.3, 0.02, 0.014, 0.16], white: ['plastic', 0.8, 0.82, 0.85], tin: ['tin', 0.9, 0.92, 0.95],
};
/** Ready to go along with a corner. The square root keeps dark colors apart in one byte. */
const known = new Map();
export function madeOf(tone) {
  const key = typeof tone === 'string' ? tone : JSON.stringify(tone);
  if (!known.has(key)) {
    const [sheet, r, g, b, wear = 0, glow = 0] = (Array.isArray(tone) ? tone : MADE[tone]) || MADE.steel;
    known.set(key, { sheet: sheetOf[sheet], name: sheet, size: SIZE[sheet], grain: GRAIN.has(sheet), tint: [r, g, b].map((v) => Math.round(Math.sqrt(v) * 255)), wear: Math.round(wear * 255), glow: Math.round(glow * 255) });
  }
  return known.get(key);
}

/** The unit arrows of something that stands at (x, y, z) and faces a compass way, tipped back by `lean` degrees. */
export function stand(x, y, z, faces, lean = 0) {
  const a = (faces * Math.PI) / 180;
  const b = (lean * Math.PI) / 180;
  const fx = Math.sin(a);
  const fz = -Math.cos(a);
  return {
    x, y, z,
    f: [fx * Math.cos(b), Math.sin(b), fz * Math.cos(b)], // ahead
    u: [-fx * Math.sin(b), Math.cos(b), -fz * Math.sin(b)], // up
    r: [-fz, 0, fx], // to the right
  };
}

/** The point `s` ahead, `h` up and `t` to the right of it. */
export const point = (o, s, h, t) => [
  o.x + o.f[0] * s + o.u[0] * h + o.r[0] * t,
  o.y + o.f[1] * s + o.u[1] * h + o.r[1] * t,
  o.z + o.f[2] * s + o.u[2] * h + o.r[2] * t,
];

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const away = (a) => [-a[0], -a[1], -a[2]];
/** A number from 0 to 1 that belongs to this place, so that no two planks look the same. */
export const luck = (p, k = 0) => {
  const v = Math.sin(p[0] * 12.9898 + p[1] * 37.719 + p[2] * 78.233 + k * 4.1414) * 43758.5453;
  return v - Math.floor(v);
};

export class Pile {
  places = [];
  ways = [];
  shades = []; // color, and how much sky it sees
  spots = []; // where on its sheet
  whats = []; // which sheet, how worn, how much it glows, and the mark
  index = [];
  mark = 0; // goes along with every corner from now on, for whoever draws it in a special way
  shade = 255; // how much of the sky the next corners see
  home = null; // the small square [i, j] that has a better version of what comes next, or null
  homes = [];

  get corners() {
    return this.places.length / 3;
  }

  corner(p, n, tone, u = 0, v = 0) {
    this.places.push(p[0], p[1], p[2]);
    this.ways.push(n[0], n[1], n[2]);
    const m = typeof tone === 'object' && tone.tint ? tone : madeOf(tone);
    this.shades.push(m.tint[0], m.tint[1], m.tint[2], this.shade);
    this.spots.push(u, v);
    this.whats.push(m.sheet, m.wear, m.glow, this.mark);
    if (this.home) this.settle();
    return this.corners - 1;
  }

  /** Remembers the small square of the last corner. Only piles that need it keep such a list. */
  settle() {
    while (this.homes.length < (this.corners - 1) * 4) this.homes.push(0, 0, 0, 0);
    this.homes.push(this.home[0], this.home[1], 127, 0);
  }

  /** A triangle between three corners, turned so that it is seen from the side its corners are lit on. */
  triangle(a, b, c) {
    const { places: p, ways: w } = this;
    const at = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
    const n = cross(sub(at(b), at(a)), sub(at(c), at(a)));
    let lit = 0;
    for (let i = 0; i < 3; i++) lit += n[i] * (w[a * 3 + i] + w[b * 3 + i] + w[c * 3 + i]);
    if (lit < 0) this.index.push(a, c, b);
    else this.index.push(a, b, c);
  }

  /** A flat panel between corners that lie in one plane, seen from the side `n` points to. */
  panel(points, tone, n) {
    const first = this.corners;
    const m = madeOf(tone);
    // Grain runs along the longest edge. Boards and tin stand upright.
    let a = Math.abs(n[1]) > 0.999 ? [1, 0, 0] : unit(cross([0, 1, 0], n));
    if (m.grain) {
      let most = 0;
      for (let i = 0; i < points.length; i++) {
        const e = sub(points[(i + 1) % points.length], points[i]);
        const l = dot(e, e);
        if (l > most * 1.02) [most, a] = [l, unit(e)];
      }
    }
    const b = cross(n, a);
    const [u0, v0] = [luck(points[0]), luck(points[0], 1)];
    for (const p of points) {
      const d = sub(p, points[0]);
      this.corner(p, n, m, u0 + dot(a, d) / m.size, v0 - dot(b, d) / m.size);
    }
    for (let i = 2; i < points.length; i++) this.triangle(first, first + i - 1, first + i);
  }

  /** The same, seen from both sides. */
  sheet(points, tone) {
    const n = unit(cross(sub(points[1], points[0]), sub(points[2], points[0])));
    this.panel(points, tone, n);
    this.panel(points, tone, away(n));
  }

  /** A box in front of `o`: from and to along the way it faces, up, and to the right. `floor` also closes it from below. */
  box(o, s0, s1, h0, h1, t0, t1, tone, floor = false) {
    const face = (n, ...corners) => this.panel(corners.map(([s, h, t]) => point(o, s, h, t)), tone, n);
    face(o.u, [s0, h1, t0], [s0, h1, t1], [s1, h1, t1], [s1, h1, t0]);
    face(o.f, [s1, h0, t0], [s1, h0, t1], [s1, h1, t1], [s1, h1, t0]);
    face(away(o.f), [s0, h0, t0], [s0, h0, t1], [s0, h1, t1], [s0, h1, t0]);
    face(o.r, [s0, h0, t1], [s1, h0, t1], [s1, h1, t1], [s0, h1, t1]);
    face(away(o.r), [s0, h0, t0], [s1, h0, t0], [s1, h1, t0], [s0, h1, t0]);
    if (floor) face(away(o.u), [s0, h0, t0], [s0, h0, t1], [s1, h0, t1], [s1, h0, t0]);
  }

  /**
   * A bar pulled along `points`. `section` is its outline seen from behind, as [to the right, up] of the line, going
   * round like a clock. Corners of the line are mitered, so a kink stays as thick as the rest. `round` smooths it,
   * `ends` closes it. `from` is how far along its sheet it begins, in meters. `facing` is the way each point of the
   * outline faces, for edges that are only a little rounded (rim).
   */
  bar(points, section, tone, { round = false, ends = true, endTone = tone, from = luck(points[0]) * 9, facing = null } = {}) {
    const n = points.length;
    const k = section.length;
    const m = madeOf(tone);
    const ways = [];
    const long = [from];
    for (let i = 1; i < n; i++) {
      const d = sub(points[i], points[i - 1]);
      ways.push(unit(d));
      long.push(long[i - 1] + Math.hypot(...d));
    }
    // Straight up or down there is no right. So begin with the most level piece and carry its right along both ways.
    const level = (d) => Math.hypot(d[0], d[2]);
    let most = 0;
    ways.forEach((d, i) => { if (level(d) > level(ways[most]) + 1e-9) most = i; });
    const rights = [];
    const follow = (i, before) => {
      const d = ways[i];
      const r = level(d) < 0.35 ? before : unit(cross(d, [0, 1, 0]));
      const on = dot(r, d);
      return unit([r[0] - d[0] * on, r[1] - d[1] * on, r[2] - d[2] * on]);
    };
    rights[most] = follow(most, [1, 0, 0]);
    for (let i = most + 1; i < ways.length; i++) rights[i] = follow(i, rights[i - 1]);
    for (let i = most - 1; i >= 0; i--) rights[i] = follow(i, rights[i + 1]);
    const rings = points.map((p, i) => {
      const d = ways[Math.max(0, i - 1)];
      const e = ways[Math.min(n - 2, i)];
      const r = rights[Math.max(0, i - 1)];
      const u = cross(r, d);
      const t = unit([d[0] + e[0], d[1] + e[1], d[2] + e[2]]);
      const fit = 1 / Math.max(0.25, dot(d, t));
      return section.map(([x, y]) => {
        const o = [r[0] * x + u[0] * y, r[1] * x + u[1] * y, r[2] * x + u[2] * y];
        const back = dot(o, t) * fit;
        return [p[0] + o[0] - d[0] * back, p[1] + o[1] - d[1] * back, p[2] + o[2] - d[2] * back];
      });
    });
    const middle = section.reduce((a, [x, y]) => [a[0] + x / k, a[1] + y / k], [0, 0]);
    const over = around(section, m);
    for (let i = 0; i < n - 1; i++) {
      const r = rights[i];
      const u = cross(r, ways[i]);
      const face = (x, y) => unit([r[0] * x + u[0] * y, r[1] * x + u[1] * y, r[2] * x + u[2] * y]);
      const [a0, a1] = [long[i] / m.size, long[i + 1] / m.size];
      if (round || facing) {
        const first = this.corners;
        for (let q = 0; q <= k; q++) {
          const way = facing ? face(...facing[q % k]) : face(section[q % k][0] - middle[0], section[q % k][1] - middle[1]);
          this.corner(rings[i][q % k], way, m, a0, over[q]);
          this.corner(rings[i + 1][q % k], way, m, a1, over[q]);
        }
        for (let q = 0; q < k; q++) {
          const a = first + q * 2;
          this.triangle(a, a + 1, a + 2);
          this.triangle(a + 2, a + 1, a + 3);
        }
      } else {
        for (let q = 0; q < k; q++) {
          const [x0, y0] = section[q];
          const [x1, y1] = section[(q + 1) % k];
          const way = face(y0 - y1, x1 - x0);
          const first = this.corners;
          this.corner(rings[i][q], way, m, a0, over[q]);
          this.corner(rings[i + 1][q], way, m, a1, over[q]);
          this.corner(rings[i + 1][(q + 1) % k], way, m, a1, over[q + 1]);
          this.corner(rings[i][(q + 1) % k], way, m, a0, over[q + 1]);
          this.triangle(first, first + 1, first + 2);
          this.triangle(first, first + 2, first + 3);
        }
      }
    }
    if (ends) {
      this.panel([...rings[0]].reverse(), endTone, away(ways[0]));
      this.panel(rings[n - 1], endTone, ways[n - 2]);
    }
  }

  /** A round post from one point to another. */
  pole(a, b, r, tone, sides = 6, thin = r, cap = true) {
    const m = madeOf(tone);
    const d = unit(sub(b, a));
    const r0 = Math.abs(d[1]) > 0.99 ? [1, 0, 0] : unit(cross(d, [0, 1, 0]));
    const u = cross(r0, d);
    const first = this.corners;
    const long = Math.hypot(...sub(b, a)) / m.size;
    const [u0, v0] = [luck(a), luck(a, 1)];
    const wide = (Math.PI * 2 * r) / m.size;
    for (let q = 0; q <= sides; q++) {
      const w = ((q % sides) / sides) * Math.PI * 2;
      const n = [0, 1, 2].map((i) => r0[i] * Math.cos(w) + u[i] * Math.sin(w));
      this.corner([0, 1, 2].map((i) => a[i] + n[i] * r), n, m, u0, v0 + (q / sides) * wide);
      this.corner([0, 1, 2].map((i) => b[i] + n[i] * thin), n, m, u0 + long, v0 + (q / sides) * wide);
    }
    for (let q = 0; q < sides; q++) {
      const c = first + q * 2;
      this.triangle(c, c + 2, c + 1);
      this.triangle(c + 2, c + 3, c + 1);
    }
    if (!cap) return;
    const top = [];
    for (let q = 0; q < sides; q++) top.push(this.places.slice((first + q * 2 + 1) * 3, (first + q * 2 + 1) * 3 + 3));
    this.panel(top, tone, d);
  }

  /** A small round head, like that of a screw: a flat cone at p, facing n. */
  head(p, n, r, high, tone, sides = 6) {
    const a = unit(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const b = cross(n, a);
    const top = this.corner([0, 1, 2].map((i) => p[i] + n[i] * high), n, tone, 0.5, 0.5);
    for (let q = 0; q < sides; q++) {
      const w = (q / sides) * Math.PI * 2;
      const out = [0, 1, 2].map((i) => a[i] * Math.cos(w) + b[i] * Math.sin(w));
      this.corner([0, 1, 2].map((i) => p[i] + out[i] * r), unit([0, 1, 2].map((i) => n[i] + out[i] * 0.8)), tone, 0.5 + Math.cos(w) * r, 0.5 + Math.sin(w) * r);
    }
    for (let q = 0; q < sides; q++) this.triangle(top, top + 1 + q, top + 1 + ((q + 1) % sides));
  }

  /** A bent sheet through rows of points. `up` is roughly where its outside looks, or null if that is where a clock over its rows and columns looks. `uv(row, column)` in meters. */
  net(rows, tone, up, uv = null, twoSided = false) {
    const m = madeOf(tone);
    const [n, k] = [rows.length, rows[0].length];
    const at = (i, j) => rows[Math.min(n - 1, Math.max(0, i))][Math.min(k - 1, Math.max(0, j))];
    for (const side of twoSided ? [1, -1] : [1]) {
      const first = this.corners;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < k; j++) {
          let w = unit(cross(sub(at(i, j + 1), at(i, j - 1)), sub(at(i + 1, j), at(i - 1, j))));
          if (up ? dot(w, up) * side < 0 : side < 0) w = away(w);
          const [a, b] = uv ? uv(i, j) : [at(i, j)[0] + at(i, j)[1] * 0.3, at(i, j)[2]];
          this.corner(at(i, j), w, m, a / m.size, b / m.size);
        }
      }
      for (let i = 1; i < n; i++) {
        for (let j = 1; j < k; j++) {
          const c = first + i * k + j;
          this.triangle(c - k - 1, c - k, c - 1);
          this.triangle(c - k, c, c - 1);
        }
      }
    }
  }

  /** Forget everything. All piles of the mountain together are 300 MB of numbers that nobody needs once they are meshes. */
  clear() {
    this.places = [];
    this.ways = [];
    this.shades = [];
    this.spots = [];
    this.whats = [];
    this.index = [];
    this.homes = [];
  }

  /** One mesh out of everything in here, its corners measured from (x, y, z). */
  geometry(x = 0, y = 0, z = 0) {
    const n = this.corners;
    const place = new Float32Array(n * 3);
    const way = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) {
      place[i * 3] = this.places[i * 3] - x;
      place[i * 3 + 1] = this.places[i * 3 + 1] - y;
      place[i * 3 + 2] = this.places[i * 3 + 2] - z;
      for (let c = 0; c < 3; c++) way[i * 4 + c] = Math.round(this.ways[i * 3 + c] * 127);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(place, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(way, 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(this.shades), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(this.spots), 2));
    g.setAttribute('what', new THREE.BufferAttribute(Uint8Array.from(this.whats), 4, true));
    const home = new Int8Array(n * 4); // the square, and whether there is one at all
    home.set(this.homes);
    g.setAttribute('home', new THREE.BufferAttribute(home, 4, true));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.index) : new Uint16Array(this.index), 1));
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * The outline of a bar with its edges taken off by `r`: its top is at 0, its middle at `x`. Light runs softly around the
 * edges although they only cost one more strip each.
 */
export function rim(wide, deep, r = 0.005, x = 0) {
  const [a, b] = [x - wide / 2, x + wide / 2];
  const section = [[a + r, 0], [b - r, 0], [b, -r], [b, r - deep], [b - r, -deep], [a + r, -deep], [a, r - deep], [a, -r]];
  return { section, facing: [[0, 1], [0, 1], [1, 0], [1, 0], [0, -1], [0, -1], [-1, 0], [-1, 0]] };
}

/** Where the corners of a section lie across its sheet. On steel that is slid on, the middle of the sheet is the top. */
function around(section, m) {
  const k = section.length;
  const at = [0];
  let top = 0;
  let high = -Infinity;
  for (let q = 0; q < k; q++) {
    const [x0, y0] = section[q];
    const [x1, y1] = section[(q + 1) % k];
    const l = Math.hypot(x1 - x0, y1 - y0);
    at.push(at[q] + l);
    const u = x0 === x1 ? 0 : Math.min(1, Math.max(0, x0 / (x0 - x1)));
    const y = y0 + (y1 - y0) * u;
    if (y > high + 1e-9) [high, top] = [y, at[q] + l * u];
  }
  const all = at[k];
  return at.map((v) => (m.name === 'slide' ? 0.5 + (v - top) / all : (v - top) / m.size));
}
