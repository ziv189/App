// The valley's ground, in real metres: one height function h(x, z) built from the 2D map's regions,
// rivers, roads and places, plus what the ground is made of at each point (for the terrain shader),
// the zone names, water levels and river distances the game needs. Pure maths, no three.js.
import { REGIONS, RIVERS, ROADS, EDGES, LANDMARKS, PLACES_3D, toWorld } from '../data/valley-data.js';

// ---- random and noise -----------------------------------------------------------------------------
export function mulberry32(a) {
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function hash2(i, j, s = 0) {
  let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(s | 0, 1440670441);
  h = Math.imul(h ^ h >>> 13, 1274126177); return (h ^ h >>> 16) >>> 0;
}

const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
export class Simplex {
  constructor(seed = 1) {
    const r = mulberry32(seed), p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    this.perm = new Uint8Array(512); this.gx = new Float32Array(512); this.gy = new Float32Array(512);
    for (let i = 0; i < 512; i++) {
      const v = p[i & 255]; this.perm[i] = v;
      const a = (v / 256) * Math.PI * 2 + 0.3; this.gx[i] = Math.cos(a); this.gy[i] = Math.sin(a);
    }
  }
  noise(xin, yin) {
    const perm = this.perm, gx = this.gx, gy = this.gy;
    const s = (xin + yin) * F2, i = Math.floor(xin + s), j = Math.floor(yin + s);
    const t = (i + j) * G2, x0 = xin - (i - t), y0 = yin - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let n = 0, t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) { const g = perm[ii + perm[jj]]; t0 *= t0; n += t0 * t0 * (gx[g] * x0 + gy[g] * y0); }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) { const g = perm[ii + i1 + perm[jj + j1]]; t1 *= t1; n += t1 * t1 * (gx[g] * x1 + gy[g] * y1); }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) { const g = perm[ii + 1 + perm[jj + 1]]; t2 *= t2; n += t2 * t2 * (gx[g] * x2 + gy[g] * y2); }
    return 99 * n;    // about -1..1
  }
}
const N0 = new Simplex(2026), N1 = new Simplex(77), N2 = new Simplex(4242);
// fractal sum, rotated a little between octaves; result roughly -0.75..0.75
export function fbm(x, y, oct = 4, N = N0) {
  let a = 0.5, s = 0, norm = 0;
  for (let o = 0; o < oct; o++) {
    s += a * N.noise(x, y); norm += a;
    const nx = x * 1.6 - y * 1.2, ny = x * 1.2 + y * 1.6;   // x2 and a turn
    x = nx + 17.3; y = ny - 9.1; a *= 0.5;
  }
  return s / norm;
}
// ridged multifractal, 0..1 (sharp crests)
export function ridged(x, y, oct = 5, N = N1) {
  let a = 0.5, s = 0, w = 1, norm = 0;
  for (let o = 0; o < oct; o++) {
    let n = 1 - Math.abs(N.noise(x, y)); n *= n; n *= w;
    w = Math.min(1, Math.max(0, n * 1.8));
    s += n * a; norm += a;
    const nx = x * 1.7 - y * 1.1, ny = x * 1.1 + y * 1.7; x = nx + 5.7; y = ny + 3.3; a *= 0.5;
  }
  return s / norm;
}
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// ---- curves -----------------------------------------------------------------------------------------
// Catmull-Rom through the points, sampled `per` times per span (the same curve as the 2D map draws).
export function smoothCurve(pts, closed, per = 10) {
  const n = pts.length, out = [];
  const at = i => closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    for (let k = 0; k < per; k++) {
      const s = k / per, u = 1 - s;
      out.push([u * u * u * p1[0] + 3 * u * u * s * c1[0] + 3 * u * s * s * c2[0] + s * s * s * p2[0],
        u * u * u * p1[1] + 3 * u * u * s * c1[1] + 3 * u * s * s * c2[1] + s * s * s * p2[1]]);
    }
  }
  if (!closed) out.push(pts[n - 1].slice());
  return out;
}
// resample a polyline every `step` metres; returns {x, z, s} arrays
function resample(pts, step) {
  const x = [pts[0][0]], z = [pts[0][1]], s = [0];
  let acc = 0, need = step;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], az = pts[i - 1][1], bx = pts[i][0], bz = pts[i][1];
    const L = Math.hypot(bx - ax, bz - az); let used = 0;
    while (L - used >= need) { used += need; const f = used / L; acc += need; x.push(ax + (bx - ax) * f); z.push(az + (bz - az) * f); s.push(acc); need = step; }
    need -= L - used; acc += L - used;
  }
  const lx = pts[pts.length - 1][0], lz = pts[pts.length - 1][1];
  if (Math.hypot(lx - x[x.length - 1], lz - z[z.length - 1]) > step * 0.3) { x.push(lx); z.push(lz); s.push(acc); }
  return { x, z, s };
}

// y = f(x) from map points, smoothed and tabulated every 50 m (flat beyond the ends)
class Profile {
  constructor(pts, step = 50) {
    const sm = smoothCurve(pts, false, 12);
    this.x0 = sm[0][0]; this.step = step;
    const n = Math.ceil((sm[sm.length - 1][0] - this.x0) / step) + 1;
    this.t = new Float32Array(n);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const x = this.x0 + i * step;
      while (k < sm.length - 2 && sm[k + 1][0] < x) k++;
      const [xa, ya] = sm[k], [xb, yb] = sm[k + 1];
      this.t[i] = ya + (yb - ya) * clamp(xb === xa ? 0 : (x - xa) / (xb - xa), 0, 1);
    }
  }
  at(x) {
    const u = (x - this.x0) / this.step, n = this.t.length - 1;
    if (u <= 0) return this.t[0]; if (u >= n) return this.t[n];
    const i = u | 0, f = u - i; return this.t[i] + (this.t[i + 1] - this.t[i]) * f;
  }
}

// ---- grids over the map -----------------------------------------------------------------------------
const GX0 = -18000, GZ0 = -22800, GS = 100, GNX = 361, GNZ = 457;
class Field {
  constructor(fill = 0) { this.a = new Float32Array(GNX * GNZ).fill(fill); }
  sample(x, z) {
    let u = (x - GX0) / GS, v = (z - GZ0) / GS;
    u = u < 0 ? 0 : u > GNX - 1.001 ? GNX - 1.001 : u; v = v < 0 ? 0 : v > GNZ - 1.001 ? GNZ - 1.001 : v;
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, a = this.a, k = j * GNX + i;
    const a0 = a[k] + (a[k + 1] - a[k]) * fu, a1 = a[k + GNX] + (a[k + GNX + 1] - a[k + GNX]) * fu;
    return a0 + (a1 - a0) * fv;
  }
}
// signed distance to a closed outline (positive inside), exact within `cap` metres of the edge
function sdField(poly, cap) {
  const f = new Field(cap), a = f.a, n = poly.length;
  for (let e = 0; e < n; e++) {
    const [ax, az] = poly[e], [bx, bz] = poly[(e + 1) % n], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - cap - GX0) / GS)), i1 = Math.min(GNX - 1, Math.ceil((Math.max(ax, bx) + cap - GX0) / GS));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - cap - GZ0) / GS)), j1 = Math.min(GNZ - 1, Math.ceil((Math.max(az, bz) + cap - GZ0) / GS));
    for (let j = j0; j <= j1; j++) {
      const z = GZ0 + j * GS;
      for (let i = i0; i <= i1; i++) {
        const x = GX0 + i * GS;
        let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x - ax - t * dx, ez = z - az - t * dz, d = Math.sqrt(ex * ex + ez * ez), k = j * GNX + i;
        if (d < a[k]) a[k] = d;
      }
    }
  }
  const inside = new Uint8Array(GNX * GNZ);
  for (let j = 0; j < GNZ; j++) {
    const z = GZ0 + j * GS + 0.01, xs = [];
    for (let e = 0; e < n; e++) {
      const [ax, az] = poly[e], [bx, bz] = poly[(e + 1) % n];
      if ((az > z) !== (bz > z)) xs.push(ax + (z - az) * (bx - ax) / (bz - az));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - GX0) / GS)), i1 = Math.min(GNX - 1, Math.floor((xs[k + 1] - GX0) / GS));
      for (let i = i0; i <= i1; i++) inside[j * GNX + i] = 1;
    }
  }
  for (let k = 0; k < a.length; k++) if (!inside[k]) a[k] = -a[k];
  return f;
}
// a nearest-sample index over the map, for fast "closest river / road" lookups
class IndexGrid {
  constructor(cell) { this.cell = cell; this.nx = Math.ceil(36000 / cell) + 1; this.nz = Math.ceil(45600 / cell) + 1; this.idx = new Int32Array(this.nx * this.nz).fill(-1); this.d = new Float32Array(this.nx * this.nz).fill(1e9); }
  splat(x, z, reach, id) {
    const c = this.cell, i0 = Math.max(0, Math.floor((x - reach - GX0) / c)), i1 = Math.min(this.nx - 1, Math.ceil((x + reach - GX0) / c));
    const j0 = Math.max(0, Math.floor((z - reach - GZ0) / c)), j1 = Math.min(this.nz - 1, Math.ceil((z + reach - GZ0) / c));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = GX0 + i * c - x, dz = GZ0 + j * c - z, d = dx * dx + dz * dz;
      if (d < reach * reach) { const k = j * this.nx + i; if (d < this.d[k]) { this.d[k] = d; this.idx[k] = id; } }
    }
  }
  get(x, z) {
    const i = Math.round((x - GX0) / this.cell), j = Math.round((z - GZ0) / this.cell);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return -1;
    return this.idx[j * this.nx + i];
  }
}

// ---- the world ----------------------------------------------------------------------------------------
const wpt = p => toWorld(p[0], p[1]);
const ATTRS = 10;  // grass, forest, sand, snow, dirt, rock, tint r, g, b, canopy (forest seen from afar; +1 = autumn)

export class ValleyWorld {
  constructor() {
    const t0 = performance.now();
    // canyon edges as 1D profiles
    this.westFoot = new Profile(EDGES.westFoot.map(p => { const [x, z] = wpt(p); return [z, x]; }));
    this.eastFoot = new Profile(EDGES.eastFoot.map(p => { const [x, z] = wpt(p); return [z, x]; }));
    this.northFoot = new Profile(EDGES.northFoot.map(wpt));
    this.northBand = new Profile(EDGES.northBand.map(wpt));
    this.seaEdge = new Profile(EDGES.seaEdge.map(wpt));
    // region outlines as signed distance fields
    const poly = name => smoothCurve(REGIONS.find(r => r.name === name).pts.map(wpt), true, 10);
    this.sd = {
      highlands: sdField(poly('highlands'), 3000), foothills: sdField(poly('foothills'), 3200),
      greatwoods: sdField(poly('greatwoods'), 2500), autumn: sdField(poly('autumn'), 1500), marsh: sdField(poly('marsh'), 1500),
      killingfield: sdField(poly('killingfield'), 700), marsyard: sdField(poly('marsyard'), 500),
    };
    this.roads = this._roads();
    this.places = this._places();
    this.pads = [];
    this.pads = this._pads();
    this.rivers = [];
    this.rivers = this._rivers();
    this.bridge = this._bridgeSpot();
    this.buildMs = performance.now() - t0;
  }

  // ---- canyon walls: nearly vertical, terraced cliffs (rock strata), 6-8 km high, 2-4 km deep ----
  _wall(s, along, seed, h, x, z) {
    if (s < -700) return h;
    const D = 2000 + 2000 * (0.5 + 0.5 * fbm(along * 0.00011 + seed, 0.5 + seed, 2, N2));
    const T = 6000 + 2000 * (0.5 + 0.5 * fbm(along * 0.00008 - seed, 1.5 - seed, 2, N2));
    // meanders, spurs and narrow ravines cut into the face
    const gully = Math.pow(Math.max(0, 1 - Math.abs(N1.noise(along * 0.00045 + seed * 7, s * 0.0002))), 8);
    const sw = s + 300 * fbm(along * 0.0006 + seed * 3, s * 0.0005, 3) - 650 * gully;
    if (sw <= 0) return h;
    const u = sw / D, talus = 0.07;
    let f;
    if (u < talus) f = 0.05 * (u / talus) * (u / talus);
    else if (u >= 1) f = 1;
    else {
      const v = (u - talus) / (1 - talus), K = 7 + Math.round(2 * N2.noise(along * 0.00005, seed));
      const k = Math.floor(v * K), fr = v * K - k, rf = 0.58 + 0.12 * N1.noise(k * 3.1 + seed, along * 0.0003);
      const rise = fr < rf ? smooth(fr / rf) : 1;
      f = 0.05 + 0.95 * (k + rise) / K;
    }
    const top = T + 140 * fbm(x * 0.0005 + seed, z * 0.0005, 3);
    return h + (top - h) * f;
  }

  // ---- the ground before rivers (regions, mountains, walls, sea) ----
  _base(x, z, A) {
    const px = x / 360 + 50, py = z / 456 + 50;
    let h = 9 + 15 * fbm(x * 0.00032, z * 0.00032, 4) + 3.5 * fbm(x * 0.0021 + 11.3, z * 0.0021 - 4.1, 3)
      + 0.35 * N1.noise(x * 0.07, z * 0.07) + 0.15 * N2.noise(x * 0.21, z * 0.21);
    let wForest = 0, wSand = 0, wSnow = 0, wDirt = 0, rock = 0, tr = 1, tg = 1, tb = 0.94, canopy = 0;
    if (py > 86) { tr = 1.06; tg = 1.02; tb = 0.82; }          // the drier south
    // highlands: a plateau 120-300 m with rolling hills
    const sH = this.sd.highlands.sample(x, z) + 380 * N1.noise(x * 0.00042 + 5.2, z * 0.00042 - 1.7);
    const wH = smooth((sH + 800) / 2000);
    if (wH > 0) {
      const plateau = 120 + 180 * (0.5 + 0.5 * fbm(x * 0.00011 + 3.3, z * 0.00011 - 4.4, 3));
      const roll = 48 * fbm(x * 0.0007 - 7.7, z * 0.0007 + 2.2, 4) + 10 * fbm(x * 0.0031, z * 0.0031 + 9, 2);
      h += (plateau + roll - h) * wH;
      const heath = smooth(0.5 + 1.6 * fbm(x * 0.0011 + 2.9, z * 0.0011 - 6.3, 3));
      tr = lerp(tr, lerp(0.96, 1.02, heath), wH); tg = lerp(tg, lerp(0.9, 0.74, heath), wH); tb = lerp(tb, lerp(0.78, 0.86, heath), wH); wDirt += (0.08 + 0.25 * heath) * wH;
    }
    // the olive and wildflower hills of Minerva (east)
    const sW = this.sd.greatwoods.sample(x, z);
    const wWoods = smooth((sW + 250) / 700);
    const wM = smooth((px - 63) / 7) * smooth((py - 21) / 6) * (1 - smooth((py - 43) / 6)) * (1 - wH) * (1 - wWoods);
    if (wM > 0) {
      const hill = 40 + 80 * (0.5 + 0.5 * fbm(x * 0.00045 + 1.1, z * 0.00045 + 7.7, 4));
      h += (hill - h) * wM;
      tr = lerp(tr, 1.12, wM); tg = lerp(tg, 1.03, wM); tb = lerp(tb, 0.7, wM); canopy = Math.max(canopy, 0.22 * wM);
    }
    // the western mountains: ridges rising to 1.5-2.5 km toward the wall
    const sF = this.sd.foothills.sample(x, z) + 450 * N2.noise(x * 0.00033 - 9.1, z * 0.00033 + 1.3);
    const wF = smooth((sF + 300) / 2600);
    if (wF > 0) {
      const r = ridged(x * 0.00021 + 1.7, z * 0.00021 - 3.1, 5);
      const west = smooth((-x - 7500) / 6500);
      const peak = 200 + (700 + 1550 * west) * Math.pow(r, 1.35) + 90 * fbm(x * 0.0019 + 4, z * 0.0019, 3);
      h += (peak - h) * wF;
      wDirt += 0.35 * wF; tr = lerp(tr, 0.96, wF); tg = lerp(tg, 0.9, wF); tb = lerp(tb, 0.84, wF); canopy = Math.max(canopy, 0.14 * wF);
    }
    // the Greatwoods: forest floor
    if (wWoods > 0) {
      wForest = 0.92 * wWoods;
      const wA = smooth((this.sd.autumn.sample(x, z) + 300) / 900);
      tr = lerp(tr, 0.88 + 0.16 * wA, wWoods); tg = lerp(tg, 0.92 - 0.02 * wA, wWoods); tb = lerp(tb, 0.82 - 0.1 * wA, wWoods);
      canopy = Math.max(canopy, 0.95 * wWoods + wA);
      h += 6 * fbm(x * 0.0012, z * 0.0012, 2) * wWoods;
    }
    // the north: snowy pine country rising to 600-1,500 m toward the north wall
    const zs = this.northBand.at(x), zn = this.northFoot.at(x);
    const tN = (zs - z) / Math.max(500, zs - zn), wN = smooth((tN + 0.18) / 0.36);
    if (wN > 0) {
      const t = clamp(tN, 0, 1.25);
      const top = 600 + 900 * (0.5 + 0.5 * fbm(x * 0.00007 + 2.2, 0.37, 2));
      const nh = 70 + (top - 70) * Math.pow(t, 1.6) + 55 * fbm(x * 0.0009 + 8.8, z * 0.0009 - 2, 4) * (0.35 + t);
      h += (nh - h) * wN;
      wSnow = wN * (0.35 + 0.65 * smooth(t)); tr = lerp(tr, 0.95, wN); tg = lerp(tg, 0.98, wN); tb = lerp(tb, 1.05, wN); canopy = Math.max(canopy, 0.6 * wN * (1 - smooth((t - 0.9) / 0.3)));
    }
    // the southern marshes: low, wet ground with pools
    const sMa = this.sd.marsh.sample(x, z) + 200 * N0.noise(x * 0.0007, z * 0.0007 + 3);
    const wMa = smooth((sMa + 500) / 1000);
    if (wMa > 0) {
      const mh = 0.45 + 1.3 * fbm(x * 0.004, z * 0.004, 3) + 0.9 * fbm(x * 0.0008 + 2, z * 0.0008, 2);
      h += (mh - h) * wMa;
      tr = lerp(tr, 0.74, wMa); tg = lerp(tg, 0.86, wMa); tb = lerp(tb, 0.62, wMa); wDirt += 0.3 * wMa;
    }
    // mud of Minerva's killing field and the cobbled yard below Castle Mars
    const wK = smooth((this.sd.killingfield.sample(x, z) + 120) / 260);
    if (wK > 0) { const mud = smooth(0.5 + 1.4 * fbm(x * 0.004, z * 0.004, 2)) * wK; wDirt += 1.1 * mud; tr = lerp(tr, 0.8, mud); tg = lerp(tg, 0.66, mud); tb = lerp(tb, 0.55, mud); }
    // the sea in the south
    const sS = z - this.seaEdge.at(x) + 160 * N0.noise(x * 0.0006, 3.3);
    const wS = smooth((sS + 700) / 1100);
    if (wS > 0) {
      const sh = -8 - 26 * smooth(sS / 3500) + 2 * fbm(x * 0.002, z * 0.002, 2);
      h += (sh - h) * wS;
    }
    // the canyon walls (west, east, north), joined smoothly at the corners
    const hW = this._wall(this.westFoot.at(z) - x, z, 1.3, h, x, z);
    const hE = this._wall(x - this.eastFoot.at(z), z, 4.7, h, x, z);
    const hNw = this._wall(zn - z, x, 8.1, h, x, z);
    const hw = Math.max(hW, hE, hNw);
    if (hw > h + 0.01) { rock = smooth((hw - h) / 40); h = hw; }
    if (A) {
      if (h < 4 && wS > 0.05) wSand = Math.max(wSand, (1 - smooth((h + 3) / 7)) * smooth((sS + 1400) / 900));
      wSnow = Math.max(wSnow, smooth((h - 4800) / 900), smooth((h - 1700) / 900) * wF);
      if (wH > 0) canopy = Math.max(canopy, 0.05 * wH);
      A[0] = 1; A[1] = wForest; A[2] = wSand; A[3] = wSnow; A[4] = wDirt; A[5] = rock; A[6] = tr; A[7] = tg; A[8] = tb; A[9] = canopy * (1 - rock);
    }
    return h;
  }

  _padded(x, z, A) {
    let h = this._base(x, z, A);
    for (const p of this.pads) {
      const dx = x - p.x, dz = z - p.z;
      if (dx > p.reach || dx < -p.reach || dz > p.reach || dz < -p.reach) continue;
      const u = (dx * p.c + dz * p.s) / p.stretch, v = -dx * p.s + dz * p.c, d = Math.sqrt(u * u + v * v);
      const t = d <= p.r ? 1 : 1 - smooth((d - p.r) / p.blend);
      if (t > 0) { h += (p.target - h) * t; if (A && p.dirt) A[4] += p.dirt * (1 - smooth((d - p.r * 0.7) / (p.r * 0.5))); }
    }
    return h;
  }

  /** Height in metres at (x, z); fills A (9 floats: material weights and tint) if given. */
  eval(x, z, A = null) {
    let h = this._padded(x, z, A);
    const q = this.riverAt(x, z);
    if (q) {
      const bank = q.level + q.free;
      if (q.d < q.hw) {
        const f = 1 - (q.d / q.hw) * (q.d / q.hw);
        h = bank - (q.free + q.wdepth) * Math.pow(f, 0.8);
      } else {
        const B = Math.min(1200, Math.max(q.B, (h - bank) * 2.6));
        if (q.d < q.hw + B) h = bank + (h - bank) * smooth((q.d - q.hw) / B);
      }
      if (A && q.d < q.hw + 40 && h < q.level + 2.5) { A[2] = Math.max(A[2], 0.85 * (1 - smooth((q.d - q.hw - 10) / 30))); A[5] *= 0.5; }
    }
    if (A) {
      const rd = this.roadDist(x, z);
      if (rd < 9) { A[4] = Math.max(A[4], 1.4 * (1 - smooth((rd - 2.4) / 3.2))); A[9] *= smooth((rd - 3) / 5); }
    }
    return h;
  }
  height(x, z) { return this.eval(x, z, null); }
  normal(x, z, e = 2, out = [0, 1, 0]) {
    const hx = this.height(x + e, z) - this.height(x - e, z), hz = this.height(x, z + e) - this.height(x, z - e);
    const l = Math.hypot(hx, 2 * e, hz); out[0] = -hx / l; out[1] = 2 * e / l; out[2] = -hz / l; return out;
  }

  // ---- places: world positions, gate directions, ground pads ----
  _places() {
    const out = [];
    for (const L of LANDMARKS) {
      const def = PLACES_3D[L.place] || null;
      const [x, z] = wpt(def && def.at ? def.at : L.at);
      let yaw = 0;
      if (def && def.face) { const [fx, fz] = wpt(def.face); yaw = Math.atan2(-(fz - z), fx - x); }
      out.push({ id: L.place, x, z, yaw, def, sky: !!L.sky });
    }
    return out;
  }
  _pads() {
    const pads = [];
    for (const p of this.places) {
      const pd = p.def && p.def.pad; if (!pd) continue;
      let target;
      if (pd.alt != null) target = pd.alt;
      else {   // average of the ground around the pad, plus a raise
        let s = 0, n = 0;
        for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; s += this._base(p.x + Math.cos(a) * pd.r, p.z + Math.sin(a) * pd.r); n++; }
        target = s / n + (pd.raise || 0);
      }
      const stretch = pd.stretch || 1;
      pads.push({ id: p.id, x: p.x, z: p.z, r: pd.r, blend: pd.blend, target, stretch, c: Math.cos(-p.yaw), s: Math.sin(-p.yaw), reach: (pd.r + pd.blend) * stretch, dirt: p.def.kind === 'castle' || p.def.kind === 'camp' ? 0.5 : 0 });
      p.ground = target;
    }
    return pads;
  }

  // ---- roads ----
  _roads() {
    const grid = new IndexGrid(25), roads = [];
    ROADS.forEach((r, ri) => {
      const smp = resample(smoothCurve(r.pts.map(wpt), false, 10), 8);
      roads.push(smp);
      for (let i = 0; i < smp.x.length; i++) grid.splat(smp.x[i], smp.z[i], 40, (ri << 16) | i);
    });
    this.roadGrid = grid;
    return roads;
  }
  roadDist(x, z) {
    const k = this.roadGrid.get(x, z); if (k < 0) return 1e9;
    const r = this.roads[k >>> 16], si = k & 0xffff, n = r.x.length;
    let best = 1e18;
    for (let a = Math.max(0, si - 6); a < Math.min(n - 1, si + 6); a++) {
      const ax = r.x[a], az = r.z[a], dx = r.x[a + 1] - ax, dz = r.z[a + 1] - az, L2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - ax - t * dx, ez = z - az - t * dz, d = ex * ex + ez * ez; if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  // ---- rivers: channels 8-14 m deep, water levels that only fall downstream ----
  _inWall(x, z, m) { return this.westFoot.at(z) - x > -m || x - this.eastFoot.at(z) > -m || this.northFoot.at(x) - z > -m; }
  _rivers() {
    const rivers = [];
    for (const def of RIVERS) {
      let smp = resample(smoothCurve(def.pts.map(wpt), false, 12), 20);
      // rivers spring from the foot of the walls: drop the part inside them
      let first = 0; while (first < smp.x.length - 2 && this._inWall(smp.x[first], smp.z[first], 250)) first++;
      if (first) { const s0 = smp.s[first]; smp = { x: smp.x.slice(first), z: smp.z.slice(first), s: smp.s.slice(first).map(v => v - s0) }; }
      const n = smp.x.length;
      const R = { name: def.name, def, n, x: Float32Array.from(smp.x), z: Float32Array.from(smp.z), s: Float32Array.from(smp.s),
        hw: new Float32Array(n), level: new Float32Array(n), free: new Float32Array(n), wdepth: new Float32Array(n), B: new Float32Array(n), cross: [] };
      R.length = R.s[n - 1];
      const hw0 = def.w * 6 / 2;
      for (let i = 0; i < n; i++) {
        const d = lerp(def.depth[0], def.depth[1], 0.5 + 0.5 * N2.noise(i * 0.013 + rivers.length * 9, 0.7));
        R.hw[i] = hw0; R.free[i] = 1.5; R.wdepth[i] = d - 1.5; R.B[i] = Math.max(60, 0.35 * hw0);
      }
      rivers.push(R);
    }
    // nearest-sample grid (the valley sides of a glen reach up to 1.2 km past the bank)
    const grid = new IndexGrid(100);
    rivers.forEach((R, ri) => { for (let i = 0; i < R.n; i++) grid.splat(R.x[i], R.z[i], R.hw[i] + 1300, (ri << 16) | i); });
    this.riverGrid = grid;
    this.rivers = rivers;
    // where roads cross: the Metas narrows into a gorge under the bridge; elsewhere a shallow ford
    const [bx, bz] = wpt(LANDMARKS.find(l => l.place === 'bridge').at);
    for (const road of this.roads) {
      for (let i = 0; i < road.x.length; i += 2) {
        const q = this._nearestSample(road.x[i], road.z[i]);
        if (!q || q.d > 12) continue;
        const R = q.R;
        if (R.cross.some(c => Math.abs(c.s - q.s) < 600)) continue;
        const kind = Math.hypot(road.x[i] - bx, road.z[i] - bz) < 900 ? 'bridge' : 'ford';
        R.cross.push({ s: q.s, kind, x: R.x[q.i], z: R.z[q.i], i: q.i });
      }
    }
    for (const R of rivers) for (const c of R.cross) for (let i = 0; i < R.n; i++) {
      const t = 1 - smooth((Math.abs(R.s[i] - c.s) - 120) / 700);
      if (t <= 0) continue;
      if (c.kind === 'bridge') { R.hw[i] = lerp(R.hw[i], 30, t); R.free[i] = lerp(R.free[i], 16, t); R.wdepth[i] = lerp(R.wdepth[i], 8, t); R.B[i] = lerp(R.B[i], 320, t); }
      else { R.hw[i] = lerp(R.hw[i], 55, t); R.free[i] = lerp(R.free[i], 0.7, t); R.wdepth[i] = lerp(R.wdepth[i], 0.55, t); R.B[i] = lerp(R.B[i], 140, t); }
    }
    // water levels: the ground along the river, smoothed, then never rising downstream
    const levelOf = R => {
      const raw = new Float32Array(R.n), sm = new Float32Array(R.n);
      for (let i = 0; i < R.n; i++) raw[i] = this._padded(R.x[i], R.z[i]);
      for (let i = 0; i < R.n; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - 8); k <= Math.min(R.n - 1, i + 8); k++) { s += raw[k]; c++; } sm[i] = s / c; }
      let m = 1e9;
      for (let i = 0; i < R.n; i++) { m = Math.min(m, sm[i]); R.level[i] = Math.max(-6, m - 1.5); }
    };
    const main = rivers.find(R => R.def.main);
    levelOf(main);
    for (const R of rivers) {
      if (R === main) continue;
      levelOf(R);
      // meet the Argos at its level where they join
      const ex = R.x[R.n - 1], ez = R.z[R.n - 1];
      let bi = 0, bd = 1e18; for (let i = 0; i < main.n; i++) { const d = (main.x[i] - ex) ** 2 + (main.z[i] - ez) ** 2; if (d < bd) { bd = d; bi = i; } }
      const target = main.level[bi];
      for (let i = 0; i < R.n; i++) {
        R.level[i] = Math.max(R.level[i], target);
        R.level[i] = lerp(R.level[i], target, smooth((R.s[i] - (R.length - 1500)) / 1500));
      }
    }
    return rivers;
  }
  _nearestSample(x, z) {
    const k = this.riverGrid.get(x, z); if (k < 0) return null;
    const R = this.rivers[k >>> 16], si = k & 0xffff;
    let best = 1e18, bi = si, bt = 0;
    for (let a = Math.max(0, si - 12); a < Math.min(R.n - 1, si + 12); a++) {
      const ax = R.x[a], az = R.z[a], dx = R.x[a + 1] - ax, dz = R.z[a + 1] - az, L2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - ax - t * dx, ez = z - az - t * dz, d = ex * ex + ez * ez;
      if (d < best) { best = d; bi = a; bt = t; }
    }
    return { R, i: bi, t: bt, d: Math.sqrt(best), s: R.s[bi] + (R.s[Math.min(R.n - 1, bi + 1)] - R.s[bi]) * bt };
  }
  /** The nearest river at (x, z): distance from its centre line and its channel there, or null. */
  riverAt(x, z) {
    const q = this._nearestSample(x, z); if (!q) return null;
    const R = q.R, i = q.i, j = Math.min(R.n - 1, i + 1), t = q.t;
    const hw = R.hw[i] + (R.hw[j] - R.hw[i]) * t;
    const B = R.B[i] + (R.B[j] - R.B[i]) * t;
    if (q.d > hw + 1250) return null;
    return { R, d: q.d, s: q.s, hw, B, level: R.level[i] + (R.level[j] - R.level[i]) * t, free: R.free[i] + (R.free[j] - R.free[i]) * t, wdepth: R.wdepth[i] + (R.wdepth[j] - R.wdepth[i]) * t };
  }
  _bridgeSpot() {
    for (const R of this.rivers) for (const c of R.cross) if (c.kind === 'bridge') {
      const i = c.i, j = Math.min(R.n - 1, i + 1), tx = R.x[j] - R.x[i], tz = R.z[j] - R.z[i];
      // the bridge's long axis (model +X) runs across the river
      return { x: c.x, z: c.z, yaw: Math.atan2(-tx, -tz), deck: R.level[i] + R.free[i], level: R.level[i], river: R };
    }
    return null;
  }

  /** Water surface at (x, z) (rivers, the marsh pools, the sea), or -Infinity. */
  waterLevel(x, z) {
    let w = -Infinity;
    const q = this.riverAt(x, z);
    if (q && q.d < q.hw) w = q.level;
    if (z > this.seaEdge.at(x) - 2500) w = Math.max(w, -6);
    if (this.sd.marsh.sample(x, z) > -400) w = Math.max(w, 0);
    return w;
  }

  /** Zone id at (x, z), as the 2D game names them (plus the walls and the sea). */
  zone(x, z) {
    const px = x / 360 + 50, py = z / 456 + 50;
    if (this.westFoot.at(z) - x > 250) return 'westwall';
    if (x - this.eastFoot.at(z) > 250) return 'eastwall';
    if (this.northFoot.at(x) - z > 250) return 'northwall';
    if (z > this.seaEdge.at(x) + 150) return 'sea';
    if (z < this.northBand.at(x)) return 'north';
    if (this.sd.highlands.sample(x, z) > 0) return 'highlands';
    if (this.sd.foothills.sample(x, z) > 0) return 'foothills';
    if (this.sd.autumn.sample(x, z) > 0) return 'autumn';
    if (this.sd.greatwoods.sample(x, z) > 0) return 'greatwoods';
    if (this.sd.marsh.sample(x, z) > 0) return 'marsh';
    if (px > 66 && py > 24 && py < 46) return 'hills';
    return py > 86 ? 'south' : 'plains';
  }
  /** How much of each forest kind grows here (0..1), for scattering trees. */
  flora(x, z) {
    const zone = this.zone(x, z);
    const woods = smooth((this.sd.greatwoods.sample(x, z) + 100) / 500);
    const north = smooth(((this.northBand.at(x) - z) + 300) / 900);
    return { zone, woods, north };
  }
  /** Walkable bounds: the player is kept a little inside these. */
  bounds() { return { x0: -17000, x1: 17200, z0: -22600, z1: 22000 }; }
}
export { ATTRS };
