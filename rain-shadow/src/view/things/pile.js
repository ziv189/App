// A pile of triangles that becomes one mesh. Everything that stands around is cut out of a few simple shapes: boxes,
// bars pulled along a line, and flat panels. Each corner keeps its place, the way it faces and its tone, 20 bytes in all.

import * as THREE from 'three/webgpu';

/** Grays, and the only two colors there are: orange for stoves and pink for sails (p.71). */
export const TONES = {
  wall: 0x59616a, roof: 0x434a52, wood: 0x6a6258, steel: 0x3f464d, dark: 0x22272c, snow: 0xc4cad1, rock: 0x5d6063,
  orange: 0xe2591c, pink: 0xe4588f,
  rail: 0x14171a, plastic: 0x2b3036, panel: 0x1d2125, // the darkest things in the picture: anything you can slide on
  end: 0x8b8071, board: 0x8d8375, skin: 0x77695f, bark: 0x38332e,
};
const tones = {};
for (const name in TONES) {
  const c = new THREE.Color(TONES[name]);
  tones[name] = [c.r, c.g, c.b].map((v) => Math.round(Math.sqrt(v) * 255)); // a square root keeps dark grays apart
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

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const away = (a) => [-a[0], -a[1], -a[2]];

export class Pile {
  places = [];
  ways = [];
  shades = [];
  index = [];
  mark = 0; // goes along with every corner from now on, for whoever draws it in a special way

  get corners() {
    return this.places.length / 3;
  }

  corner(p, n, tone) {
    this.places.push(p[0], p[1], p[2]);
    this.ways.push(n[0], n[1], n[2]);
    const c = tones[tone] || tones.steel;
    this.shades.push(c[0], c[1], c[2], this.mark);
    return this.corners - 1;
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
    for (const p of points) this.corner(p, n, tone);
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
   * `ends` closes it.
   */
  bar(points, section, tone, { round = false, ends = true, endTone = tone } = {}) {
    const n = points.length;
    const k = section.length;
    const ways = [];
    for (let i = 1; i < n; i++) ways.push(unit(sub(points[i], points[i - 1])));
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
    for (let i = 0; i < n - 1; i++) {
      const r = rights[i];
      const u = cross(r, ways[i]);
      const face = (x, y) => unit([r[0] * x + u[0] * y, r[1] * x + u[1] * y, r[2] * x + u[2] * y]);
      if (round) {
        const first = this.corners;
        for (let q = 0; q < k; q++) {
          const way = face(section[q][0] - middle[0], section[q][1] - middle[1]);
          this.corner(rings[i][q], way, tone);
          this.corner(rings[i + 1][q], way, tone);
        }
        for (let q = 0; q < k; q++) {
          const a = first + q * 2;
          const b = first + ((q + 1) % k) * 2;
          this.triangle(a, a + 1, b);
          this.triangle(b, a + 1, b + 1);
        }
      } else {
        for (let q = 0; q < k; q++) {
          const [x0, y0] = section[q];
          const [x1, y1] = section[(q + 1) % k];
          this.panel([rings[i][q], rings[i + 1][q], rings[i + 1][(q + 1) % k], rings[i][(q + 1) % k]], tone, face(y0 - y1, x1 - x0));
        }
      }
    }
    if (ends) {
      this.panel([...rings[0]].reverse(), endTone, away(ways[0]));
      this.panel(rings[n - 1], endTone, ways[n - 2]);
    }
  }

  /** A round post from one point to another. */
  pole(a, b, r, tone, sides = 6, thin = r) {
    const d = unit(sub(b, a));
    const r0 = Math.abs(d[1]) > 0.99 ? [1, 0, 0] : unit(cross(d, [0, 1, 0]));
    const u = cross(r0, d);
    const first = this.corners;
    for (let q = 0; q < sides; q++) {
      const w = (q / sides) * Math.PI * 2;
      const n = [0, 1, 2].map((i) => r0[i] * Math.cos(w) + u[i] * Math.sin(w));
      this.corner([0, 1, 2].map((i) => a[i] + n[i] * r), n, tone);
      this.corner([0, 1, 2].map((i) => b[i] + n[i] * thin), n, tone);
    }
    for (let q = 0; q < sides; q++) {
      const c = first + q * 2;
      const e = first + ((q + 1) % sides) * 2;
      this.triangle(c, e, c + 1);
      this.triangle(e, e + 1, c + 1);
    }
    const cap = [];
    for (let q = 0; q < sides; q++) cap.push(this.places.slice((first + q * 2 + 1) * 3, (first + q * 2 + 1) * 3 + 3));
    this.panel(cap, tone, d);
  }

  /** One mesh out of everything in here, its corners measured from (x, y, z). */
  geometry(x = 0, y = 0, z = 0) {
    const n = this.corners;
    const place = new Float32Array(n * 3);
    const way = new Int8Array(n * 4);
    const shade = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      place[i * 3] = this.places[i * 3] - x;
      place[i * 3 + 1] = this.places[i * 3 + 1] - y;
      place[i * 3 + 2] = this.places[i * 3 + 2] - z;
      for (let c = 0; c < 3; c++) way[i * 4 + c] = Math.round(this.ways[i * 3 + c] * 127);
    }
    shade.set(this.shades);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(place, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(way, 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(shade, 4, true));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.index) : new Uint16Array(this.index), 1));
    g.computeBoundingSphere();
    return g;
  }
}
