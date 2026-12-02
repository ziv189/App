// Things standing in the valley: the castles and landmarks (Tripo models with procedural stand-ins),
// Olympus floating overhead, and the trees and rocks scattered by region. Models get a cheap
// vertex-coloured copy for distance (vertex clustering), trees a third, painted billboard level, and
// buildings a collider made from their own triangles (walk up ramps, stand on walls, pass under arches).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonGradient, LAYER_SPRITES } from '../engine/renderer.js';
import { Cylinder } from '../engine/physics.js';
import { col } from './terrain.js';
import { mulberry32, hash2, fbm } from './world.js';
import { FLORA, PLACE_NAMES } from '../data/valley-data.js';

const GRAD = toonGradient(3);
export const toon = (hex, o = {}) => new THREE.MeshToonMaterial({ color: col(hex), gradientMap: GRAD, ...o });

/** Show a loaded model's textures with their painted colours (the post pass shows raw values). */
export function rawColours(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) if (m.map && m.map.colorSpace !== THREE.NoColorSpace) { m.map.colorSpace = THREE.NoColorSpace; m.map.needsUpdate = true; }
  });
  return root;
}

// ---- simplification: vertex clustering with colours baked from the texture --------------------------
function pixels(tex, size = 256) {
  const img = tex && tex.image; if (!img || !img.width) return null;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, size, size);
  return { d: g.getImageData(0, 0, size, size).data, s: size, flipY: tex.flipY };
}
/** All triangles of a model in its root's space, with a colour per corner. */
export function bakeTriangles(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  const pos = [], cols = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    const g = o.geometry, P = g.attributes.position, UV = g.attributes.uv, I = g.index, C = g.attributes.color;
    const mat = [].concat(o.material)[0], px = pixels(mat.map), base = mat.color || new THREE.Color(1, 1, 1);
    const n = I ? I.count : P.count;
    for (let t = 0; t < n; t++) {
      const i = I ? I.getX(t) : t;
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      let r = base.r, gg = base.g, b = base.b;
      if (C) { r *= C.getX(i); gg *= C.getY(i); b *= C.getZ(i); }
      if (px && UV) {
        let u = UV.getX(i), w = UV.getY(i); u -= Math.floor(u); w -= Math.floor(w); if (px.flipY) w = 1 - w;
        const k = ((Math.min(px.s - 1, w * px.s | 0)) * px.s + Math.min(px.s - 1, u * px.s | 0)) * 4;
        r *= px.d[k] / 255; gg *= px.d[k + 1] / 255; b *= px.d[k + 2] / 255;
      }
      cols.push(r, gg, b);
    }
  });
  return { pos: new Float32Array(pos), col: new Float32Array(cols) };
}
/** Merge vertices on a grid (`grid` cells along the largest side): a low-poly, vertex-coloured copy. */
export function cluster(soup, grid) {
  const P = soup.pos, C = soup.col, nv = P.length / 3;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < nv; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const cs = Math.max(x1 - x0, y1 - y0, z1 - z0) / grid || 1;
  const gy = Math.floor((y1 - y0) / cs) + 2, gz = Math.floor((z1 - z0) / cs) + 2;
  const map = new Map(), acc = [], cid = new Int32Array(nv);
  for (let i = 0; i < nv; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const key = (Math.floor((x - x0) / cs) * gy + Math.floor((y - y0) / cs)) * gz + Math.floor((z - z0) / cs);
    let id = map.get(key);
    if (id === undefined) { id = acc.length / 7; map.set(key, id); acc.push(0, 0, 0, 0, 0, 0, 0); }
    const o = id * 7; acc[o] += x; acc[o + 1] += y; acc[o + 2] += z; acc[o + 3] += C[i * 3]; acc[o + 4] += C[i * 3 + 1]; acc[o + 5] += C[i * 3 + 2]; acc[o + 6]++;
    cid[i] = id;
  }
  const seen = new Set(), idx = [];
  for (let t = 0; t < nv; t += 3) {
    const a = cid[t], b = cid[t + 1], c = cid[t + 2];
    if (a === b || b === c || a === c) continue;
    const s0 = Math.min(a, b, c), s2 = Math.max(a, b, c), s1 = a + b + c - s0 - s2, key = (s0 * 65536 + s1) * 65536 + s2;
    if (seen.has(key)) continue; seen.add(key); idx.push(a, b, c);
  }
  const nc = acc.length / 7, pos = new Float32Array(nc * 3), colr = new Float32Array(nc * 3);
  for (let i = 0; i < nc; i++) { const o = i * 7, n = acc[o + 6]; for (let c = 0; c < 3; c++) { pos[i * 3 + c] = acc[o + c] / n; colr[i * 3 + c] = acc[o + 3 + c] / n; } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

// ---- colliders from a model's own triangles -------------------------------------------------------------
// Per cell: the heights of floors (upward faces) and the spans of walls (steep faces). A body is
// blocked where a wall span or a floor lies between its knees and its head; it stands on the highest
// floor within a step of its feet. Bodies slide along walls axis by axis.
const UP = new THREE.Vector3(0, 1, 0);
export class ModelCollider {
  constructor(root, { cell = 1, step = 0.5 } = {}) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    this.x0 = box.min.x - cell; this.z0 = box.min.z - cell; this.y0 = box.min.y; this.y1 = box.max.y;
    this.cell = cell; this.step = step; this.kind = 'solid';
    const nx = this.nx = Math.ceil((box.max.x - this.x0) / cell) + 2, nz = this.nz = Math.ceil((box.max.z - this.z0) / cell) + 2;
    this.x1 = this.x0 + nx * cell; this.z1 = this.z0 + nz * cell;
    this.KF = 6; this.KS = 4;
    this.F = new Float32Array(nx * nz * this.KF); this.nF = new Uint8Array(nx * nz);
    this.S = new Float32Array(nx * nz * this.KS * 2); this.nS = new Uint8Array(nx * nz);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
    root.traverse(o => {
      if (!o.isMesh || o.userData.noCollide) return;
      const P = o.geometry.attributes.position, I = o.geometry.index, cnt = I ? I.count : P.count, m = o.matrixWorld;
      for (let t = 0; t < cnt; t += 3) {
        const ia = I ? I.getX(t) : t, ib = I ? I.getX(t + 1) : t + 1, ic = I ? I.getX(t + 2) : t + 2;
        a.fromBufferAttribute(P, ia).applyMatrix4(m); b.fromBufferAttribute(P, ib).applyMatrix4(m); c.fromBufferAttribute(P, ic).applyMatrix4(m);
        n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); const L = n.length(); if (L < 1e-9) continue;
        const ny = n.y / L;
        if (ny > 0.2) this._floorTri(a, b, c);
        else if (ny > -0.35) this._wallTri(a, b, c);
      }
    });
    this.prev = new THREE.Vector3(); this.prevOk = false;
  }
  _cellOf(x, z) { const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell); return (i < 0 || j < 0 || i >= this.nx || j >= this.nz) ? -1 : j * this.nx + i; }
  _addFloor(k, y) {
    if (k < 0) return;
    const K = this.KF, o = k * K, n = this.nF[k], F = this.F;
    for (let i = 0; i < n; i++) if (Math.abs(F[o + i] - y) < 0.3) { if (y > F[o + i]) F[o + i] = y; return; }
    if (n < K) { F[o + n] = y; this.nF[k] = n + 1; return; }
    let bi = 0, bd = Infinity; for (let i = 0; i < n; i++) { const d = Math.abs(F[o + i] - y); if (d < bd) { bd = d; bi = i; } }
    F[o + bi] = Math.max(F[o + bi], y);
  }
  _addSpan(k, lo, hi) {
    if (k < 0) return;
    const K = this.KS, o = k * K * 2, S = this.S; let n = this.nS[k];
    for (let i = 0; i < n; i++) {
      const a = S[o + i * 2], b = S[o + i * 2 + 1];
      if (lo <= b + 0.6 && hi >= a - 0.6) { S[o + i * 2] = Math.min(a, lo); S[o + i * 2 + 1] = Math.max(b, hi); return; }
    }
    if (n < K) { S[o + n * 2] = lo; S[o + n * 2 + 1] = hi; this.nS[k] = n + 1; return; }
    S[o] = Math.min(S[o], lo); S[o + 1] = Math.max(S[o + 1], hi);
  }
  _floorTri(a, b, c) {
    const cs = this.cell;
    const i0 = Math.floor((Math.min(a.x, b.x, c.x) - this.x0) / cs), i1 = Math.floor((Math.max(a.x, b.x, c.x) - this.x0) / cs);
    const j0 = Math.floor((Math.min(a.z, b.z, c.z) - this.z0) / cs), j1 = Math.floor((Math.max(a.z, b.z, c.z) - this.z0) / cs);
    const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    let hit = false;
    if (Math.abs(d) > 1e-9) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = this.x0 + (i + 0.5) * cs, z = this.z0 + (j + 0.5) * cs;
      const l1 = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d, l2 = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d, l3 = 1 - l1 - l2;
      if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
      this._addFloor(this._cellOf(x, z), l1 * a.y + l2 * b.y + l3 * c.y); hit = true;
    }
    if (!hit) this._addFloor(this._cellOf((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3), Math.max(a.y, b.y, c.y));
  }
  _wallTri(a, b, c) {
    const lo = Math.min(a.y, b.y, c.y), hi = Math.max(a.y, b.y, c.y), cs = this.cell * 0.5;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const L = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.ceil(L / cs));
      for (let s = 0; s <= n; s++) { const f = s / n; this._addSpan(this._cellOf(p.x + (q.x - p.x) * f, p.z + (q.z - p.z) * f), lo, hi); }
    }
  }
  // is a body with feet at y blocked at (x, z)?
  _blockedAt(x, z, y, H) {
    const k = this._cellOf(x, z); if (k < 0) return false;
    const lo = y + this.step, hi = y + H;
    const o = k * this.KS * 2; for (let i = 0; i < this.nS[k]; i++) if (this.S[o + i * 2 + 1] > lo && this.S[o + i * 2] < hi) return true;
    const f = k * this.KF; for (let i = 0; i < this.nF[k]; i++) { const v = this.F[f + i]; if (v > lo && v < hi) return true; }
    return false;
  }
  _blocked(x, z, y, b) {
    const r = b.radius * 0.8, H = b.height;
    return this._blockedAt(x, z, y, H) || this._blockedAt(x + r, z, y, H) || this._blockedAt(x - r, z, y, H) || this._blockedAt(x, z + r, y, H) || this._blockedAt(x, z - r, y, H);
  }
  floorAt(x, z, y) {   // highest floor within a step of y, or -Infinity
    const k = this._cellOf(x, z); if (k < 0) return -Infinity;
    let best = -Infinity; const f = k * this.KF;
    for (let i = 0; i < this.nF[k]; i++) { const v = this.F[f + i]; if (v <= y + this.step && v > best) best = v; }
    return best;
  }
  collide(b) {
    const x = b.p.x, z = b.p.z, y = b.p.y;
    if (x < this.x0 || x > this.x1 || z < this.z0 || z > this.z1 || y > this.y1 + 1 || y + b.height < this.y0) { this.prev.copy(b.p); this.prevOk = true; return null; }
    if (this._blocked(x, z, y, b)) {
      if (!this.prevOk) return null;
      const px = this.prev.x, pz = this.prev.z;
      if (!this._blocked(x, pz, y, b)) { b.p.z = pz; return new THREE.Vector3(0, 0, Math.sign(pz - z) || 1); }
      if (!this._blocked(px, z, y, b)) { b.p.x = px; return new THREE.Vector3(Math.sign(px - x) || 1, 0, 0); }
      b.p.x = px; b.p.z = pz;
      const nn = new THREE.Vector3(px - x, 0, pz - z); return nn.lengthSq() > 1e-12 ? nn.normalize() : null;
    }
    const f = this.floorAt(x, z, y);
    this.prev.copy(b.p); this.prevOk = true;
    if (f > y) { b.p.y = f; this.prev.y = f; return UP.clone(); }
    return null;
  }
}

// Remove the triangles above the deck within `depth` metres of either end of a bridge model (along x).
function openEnds(root, deckY, depth) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), box = new THREE.Box3().setFromObject(root);
  const cx = (box.min.x + box.max.x) / 2, half = (box.max.x - box.min.x) / 2, m = new THREE.Matrix4(), v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || !o.geometry.index) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    const g = o.geometry.clone(), P = g.attributes.position, I = g.index, keep = [];
    for (let t = 0; t < I.count; t += 3) {
      let x = 0, y = 0;
      for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, I.getX(t + k)).applyMatrix4(m); x += v.x / 3; y += v.y / 3; }
      if (Math.abs(x - cx) > half - depth && y > deckY + 0.15) continue;
      keep.push(I.getX(t), I.getX(t + 1), I.getX(t + 2));
    }
    g.setIndex(keep); o.geometry = g;
  });
}

// ---- procedural stand-ins ---------------------------------------------------------------------------------
function box(w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); return m; }
function towerMesh(r, h, mat, roof, x, z, y = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, h, 12), mat); body.position.y = h / 2; g.add(body);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 1.25, r * 2.2, 12), roof); cap.position.y = h + r * 1.1; g.add(cap);
  return g;
}
export function fallbackPlace(def, size) {
  const g = new THREE.Group(), stone = toon(def.color || 0x8a8a8a), dark = toon(0x3a3633), flag = toon(def.banner || 0x8a1f1a);
  const k = def.kind;
  if (k === 'castle' || k === 'ruin' || k === 'treefort') {
    const W = size * 0.66, D = size * 0.52, wh = Math.max(10, size * 0.085), t = 4.5, gate = 14;
    const side = (D - gate) / 2;
    g.add(box(t, wh, side, stone, W / 2, 0, -(gate / 2 + side / 2)), box(t, wh, side, stone, W / 2, 0, gate / 2 + side / 2));   // front, gate gap in the middle (+X)
    g.add(box(t, wh, D, stone, -W / 2, 0, 0), box(W, wh, t, stone, 0, 0, D / 2), box(W, wh, t, stone, 0, 0, -D / 2));
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.add(towerMesh(7, wh * 1.7, stone, dark, sx * W / 2, sz * D / 2));
    g.add(towerMesh(6, wh * 1.3, stone, dark, W / 2 + 2, gate / 2 + 6), towerMesh(6, wh * 1.3, stone, dark, W / 2 + 2, -gate / 2 - 6));
    const keepH = wh * (k === 'ruin' ? 1.4 : 2.6);
    g.add(box(W * 0.3, keepH, D * 0.42, stone, -W * 0.22, 0, 0));
    if (k !== 'ruin') { g.add(towerMesh(8, keepH * 1.35, stone, dark, -W * 0.3, -D * 0.12)); g.add(box(1, 12, 7, flag, -W * 0.3, keepH * 1.35 + 2, -D * 0.12 + 5)); }
  } else if (k === 'tower') {
    g.add(towerMesh(size * 0.2, size * 0.9, stone, dark, 0, 0));
    const ring = 10; for (let i = 0; i < ring; i++) { const a = i / ring * Math.PI * 2; g.add(box(1.6, 2, 1.6, stone, Math.cos(a) * size * 0.2, size * 0.9, Math.sin(a) * size * 0.2)); }
  } else if (k === 'fort') {
    const R = size * 0.45, n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.25) continue;   // gate toward +X
      const m = box(R * 2 * Math.sin(Math.PI / n) + 2, 7, 3.5, stone, Math.cos(a) * R, 0, Math.sin(a) * R); m.rotation.y = -a + Math.PI / 2; g.add(m);
    }
    g.add(towerMesh(5, 14, stone, dark, -R * 0.3, 0));
  } else if (k === 'camp') {
    const canvas = toon(0xb9a27a);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, r = size * 0.3; const t = new THREE.Mesh(new THREE.ConeGeometry(4.5, 5, 6), canvas); t.position.set(Math.cos(a) * r, 2.5, Math.sin(a) * r); g.add(t); }
    g.add(box(2.5, 1, 2.5, toon(0xd8662a), 0, 0, 0));
  } else if (k === 'bridge') {
    g.add(box(size, 2.2, 9, stone, 0, 15, 0), box(size, 1.2, 0.8, stone, 0, 17.2, 4.1), box(size, 1.2, 0.8, stone, 0, 17.2, -4.1));
    for (const x of [-size * 0.25, 0, size * 0.25]) g.add(box(5, 15, 9, stone, x, 0, 0));
  } else if (k === 'cairn') {
    const r = mulberry32(5);
    for (let i = 0; i < 14; i++) { const s = 0.5 + r() * 0.6, m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), stone); const a = r() * 6.28, d = r() * (2 - i * 0.12); m.position.set(Math.cos(a) * d, s * 0.6 + i * 0.16, Math.sin(a) * d); m.rotation.set(r() * 3, r() * 3, 0); g.add(m); }
  }
  return g;
}
export function fallbackOlympus(size) {
  const g = new THREE.Group(), rock = toon(0x6b5a50), white = toon(0xf2efe8), gold = toon(0xe0b040);
  const cone = new THREE.ConeGeometry(size * 0.36, size * 0.72, 11, 6); cone.rotateX(Math.PI);
  const p = cone.attributes.position, r = mulberry32(9);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (Math.abs(y) < size * 0.35) { p.setX(i, p.getX(i) * (0.85 + r() * 0.3)); p.setZ(i, p.getZ(i) * (0.85 + r() * 0.3)); } }
  cone.computeVertexNormals();
  const m = new THREE.Mesh(cone, rock); m.position.y = size * 0.36; g.add(m);
  const top = size * 0.72;
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(size * 0.37, size * 0.36, 30, 11), white).translateY(top));
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, d = size * (0.12 + 0.1 * (i % 3)); g.add(box(60 + 40 * (i % 2), 50 + 30 * (i % 3), 60, white, Math.cos(a) * d, top, Math.sin(a) * d)); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3, s = new THREE.Mesh(new THREE.ConeGeometry(10, 160, 8), white); s.position.set(Math.cos(a) * size * 0.27, top + 80, Math.sin(a) * size * 0.27); g.add(s); }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(70, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), gold); dome.position.y = top + 60; g.add(dome);
  g.add(box(140, 60, 140, white, 0, top, 0));
  return g;
}

// ---- places -----------------------------------------------------------------------------------------------
export class Places {
  constructor(game, world, scene) { this.game = game; this.world = world; this.scene = scene; this.list = []; this.colliders = new Map(); this.stats = { models: [], fallbacks: [] }; }
  async init() {
    const { world } = this;
    const jobs = world.places.map(async p => {
      const def = p.def, entry = { id: p.id, name: PLACE_NAMES[p.id] || p.id, x: p.x, z: p.z, def, group: null, full: null, lod: null, collider: null, radius: 60, sky: !!p.sky };
      this.list.push(entry);
      if (!def) { entry.y = world.height(p.x, p.z); return; }   // a named spot with no building
      const g = new THREE.Group(); g.name = 'place:' + p.id;
      let y, x = p.x, z = p.z, yaw = p.yaw;
      if (def.kind === 'bridge' && world.bridge) { x = world.bridge.x; z = world.bridge.z; yaw = world.bridge.yaw; entry.x = x; entry.z = z; }
      let obj = def.model ? await this.game.assets.model(def.model, { size: def.size }) : null;
      if (obj) { rawColours(obj); this.stats.models.push(def.model); }
      else { obj = def.kind === 'sky' ? fallbackOlympus(def.size) : fallbackPlace(def, def.size || 60); if (def.model) this.stats.fallbacks.push(def.model); }
      obj.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(obj), size = bb.getSize(new THREE.Vector3());
      entry.radius = Math.max(size.x, size.z) * 0.6; entry.height = size.y;
      if (def.kind === 'sky') y = def.alt;
      else if (def.kind === 'bridge' && world.bridge) {
        // put the deck (the highest floor at the middle of the model) at the level of the gorge's banks,
        // and open the parapets that close its two ends so the road runs on
        const probe = new ModelCollider(obj, { cell: 1.5 });
        let deck = probe.floorAt(0, 0, 1e5); if (!isFinite(deck)) deck = size.y * 0.8;
        if (this.stats.models.includes(def.model)) openEnds(obj, deck, 3.5);
        y = world.bridge.deck + 0.25 - deck;
      } else y = (p.ground != null ? p.ground : world.height(x, z)) - (def.sink || 0);
      g.position.set(x, y, z); g.rotation.y = yaw;
      g.add(obj); entry.full = obj; entry.group = g; entry.y = y; entry.base = y + (def.sink || 0);
      // a cheap copy for distance (not for small things)
      if (def.kind !== 'cairn' && def.kind !== 'sky') {
        const lod = new THREE.Mesh(cluster(bakeTriangles(obj), def.size > 150 ? 40 : 30), new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD, side: THREE.DoubleSide }));
        lod.visible = false; lod.layers.set(LAYER_SPRITES); g.add(lod); entry.lod = lod;
      }
      this.scene.add(g);
      g.updateMatrixWorld(true);
    });
    await Promise.all(jobs);
    this.list.sort((a, b) => a.id < b.id ? -1 : 1);
    this.olympus = this.list.find(e => e.def && e.def.kind === 'sky') || null;
  }
  /** LOD by camera distance; colliders built for buildings near the player. */
  update(px, py, pz, cam, t) {
    for (const e of this.list) {
      if (!e.group) continue;
      if (e.lod) {
        const d = Math.hypot(cam.x - e.x, cam.y - e.y, cam.z - e.z), far = d > (e.def.size > 150 ? 4200 : 2500);
        if (e.full.visible === far) { e.full.visible = !far; e.lod.visible = far; }
      }
      if (e.sky) { e.group.position.y = e.y + Math.sin(t * 0.05) * 6; e.group.rotation.y += 0.0004 * (this.game.dt || 0.016); continue; }
      const near = Math.hypot(px - e.x, pz - e.z) < e.radius + 150;
      if (near && !e.collider) {
        e.collider = new ModelCollider(e.full, { cell: e.def.size > 100 ? 1 : 0.5 });
        this.game.physics.add(e.collider);
      } else if (!near && e.collider && Math.hypot(px - e.x, pz - e.z) > e.radius + 300) {
        this.game.physics.remove(e.collider); e.collider = null;
      }
    }
  }
  /** The nearest named place: {name, d, e}. */
  nearest(x, z) {
    let best = null, bd = Infinity;
    for (const e of this.list) { const d = Math.hypot(x - e.x, z - e.z) - (e.sky ? 0 : 0); if (d < bd) { bd = d; best = e; } }
    return best ? { name: best.name, d: bd, e: best } : null;
  }
  dispose() {
    for (const e of this.list) {
      if (e.collider) this.game.physics.remove(e.collider);
      if (e.lod) { e.lod.geometry.dispose(); e.lod.material.dispose(); }
      if (e.group) this.scene.remove(e.group);
    }
  }
}

// ---- trees and rocks ------------------------------------------------------------------------------------------
// Up close the Tripo model itself; in the middle distance a lathe fitted to the model's outline and
// coloured from its texture; far away a billboard painted from the model (no depth, so no ink specks).
const CELL = 200, R0 = 60, R1 = 700, R2 = 2500;
// expected count per 200 m cell, by zone
const DENSITY = {
  greatwoods: { giant: 32, boulder: 1 }, autumn: { giant: 32, boulder: 1 },
  north: { pine: 24, boulder: 2 }, highlands: { pine: 3, boulder: 3 }, foothills: { pine: 6, boulder: 5 },
  hills: { olive: 9, boulder: 0.8 }, plains: { giant: 0.5, olive: 0.4, pine: 0.3, boulder: 0.4 },
  marsh: { giant: 0.8 }, south: { olive: 1.2, giant: 0.4, boulder: 0.3 },
};
const MAXD = { giant: 32, pine: 24, olive: 9, boulder: 5 };
const CLUMP = { pine: 0.0025, olive: 0.003, giant: 0.0015 };
const CAP = { 0: 14, 1: 9000, 2: 26000 };

function fallbackFlora(kind, detail) {
  const parts = [];
  const add = (geo, hex, x, y, z, sx = 1, sy = 1, sz = 1) => {
    geo = geo.index ? geo.toNonIndexed() : geo; geo.scale(sx, sy, sz); geo.translate(x, y, z);
    const c = col(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); parts.push(geo);
  };
  const seg = detail ? 9 : 6;
  if (kind === 'pine') {
    add(new THREE.CylinderGeometry(0.018, 0.03, 0.3, seg), 0x5a3d26, 0, 0.15, 0);
    add(new THREE.ConeGeometry(0.17, 0.42, seg), 0x2f5a2e, 0, 0.38, 0); add(new THREE.ConeGeometry(0.13, 0.36, seg), 0x33652f, 0, 0.6, 0);
    add(new THREE.ConeGeometry(0.08, 0.26, seg), 0x3a7034, 0, 0.84, 0);
  } else if (kind === 'broadleaf') {
    add(new THREE.CylinderGeometry(0.03, 0.06, 0.55, seg), 0x5b4029, 0, 0.27, 0);
    add(new THREE.IcosahedronGeometry(0.3, detail ? 1 : 0), 0x3f7a35, 0, 0.7, 0, 1.1, 0.72, 1.1);
    if (detail) {
      add(new THREE.IcosahedronGeometry(0.19, 1), 0x4a8a3a, 0.24, 0.6, 0.08); add(new THREE.IcosahedronGeometry(0.18, 1), 0x3a7232, -0.22, 0.62, -0.12);
      add(new THREE.IcosahedronGeometry(0.17, 1), 0x427d36, 0.02, 0.62, 0.26); add(new THREE.IcosahedronGeometry(0.15, 1), 0x4d8f3d, -0.05, 0.86, -0.04);
      add(new THREE.CylinderGeometry(0.012, 0.022, 0.32, 5), 0x5b4029, 0.12, 0.5, 0, 1, 1, 1);
    }
  } else if (kind === 'olive') {
    add(new THREE.CylinderGeometry(0.05, 0.085, 0.45, seg), 0x6b5a46, 0, 0.22, 0);
    add(new THREE.IcosahedronGeometry(0.34, detail ? 1 : 0), 0x7f9468, 0, 0.66, 0, 1.25, 0.7, 1.25);
  } else {
    const g = new THREE.DodecahedronGeometry(0.5, detail ? 1 : 0), p = g.attributes.position, r = mulberry32(3);
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.85 + r() * 0.3), p.getY(i) * (0.85 + r() * 0.3), p.getZ(i) * (0.85 + r() * 0.3));
    add(g, 0x8a8478, 0, 0.18, 0, 1, 0.55, 0.8);
  }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}
// plain float copies of a mesh's attributes (Tripo GLBs store quantised integers), baked into root space
function floatGeometry(o, rootInv) {
  const src = o.geometry, g = new THREE.BufferGeometry(), m = new THREE.Matrix4().multiplyMatrices(rootInv, o.matrixWorld);
  for (const name of ['position', 'normal', 'uv']) {
    const a = src.attributes[name]; if (!a) continue;
    const n = a.count, k = a.itemSize, arr = new Float32Array(n * k);
    for (let i = 0; i < n; i++) { arr[i * k] = a.getX(i); if (k > 1) arr[i * k + 1] = a.getY(i); if (k > 2) arr[i * k + 2] = a.getZ(i); }
    g.setAttribute(name, new THREE.BufferAttribute(arr, k));
  }
  if (src.index) g.setIndex(Array.from(src.index.array));
  g.applyMatrix4(m);
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}
// a lathe that follows the model's outline slice by slice, with the colours of each slice
function latheImpostor(soup, slices = 11, sides = 7) {
  const P = soup.pos, C = soup.col, nv = P.length / 3;
  let y1 = 0; for (let i = 0; i < nv; i++) y1 = Math.max(y1, P[i * 3 + 1]);
  const rs = Array.from({ length: slices }, () => []), cs = Array.from({ length: slices }, () => [0, 0, 0, 0]);
  for (let i = 0; i < nv; i++) {
    const y = P[i * 3 + 1], k = Math.min(slices - 1, Math.max(0, Math.floor(y / y1 * slices)));
    rs[k].push(Math.hypot(P[i * 3], P[i * 3 + 2])); const c = cs[k]; c[0] += C[i * 3]; c[1] += C[i * 3 + 1]; c[2] += C[i * 3 + 2]; c[3]++;
  }
  const rad = rs.map(a => { if (!a.length) return 0.01; a.sort((p, q) => p - q); return Math.max(0.008, a[Math.floor(a.length * 0.82)]); });
  const cols = cs.map(c => c[3] ? [Math.min(1, c[0] / c[3] * 1.3), Math.min(1, c[1] / c[3] * 1.3), Math.min(1, c[2] / c[3] * 1.3)] : [0.3, 0.3, 0.25]);
  const pts = [new THREE.Vector2(0.001, 0)];
  for (let k = 0; k < slices; k++) pts.push(new THREE.Vector2(rad[k], (k + 0.5) / slices * y1));
  pts.push(new THREE.Vector2(0.001, y1));
  const g = new THREE.LatheGeometry(pts, sides);
  const p = g.attributes.position, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const u = clamp01(p.getY(i) / y1) * slices - 0.5, k = Math.max(0, Math.min(slices - 1, Math.floor(u))), k2 = Math.min(slices - 1, k + 1), f = Math.max(0, Math.min(1, u - k));
    for (let c = 0; c < 3; c++) a[i * 3 + c] = cols[k][c] + (cols[k2][c] - cols[k][c]) * f;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); g.computeVertexNormals();
  return g;
}
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
// centre on x/z, base at y = 0, height 1 (trees) or largest side 1 (rocks)
function normalise(g, byHeight) {
  g.computeBoundingBox(); const b = g.boundingBox, s = byHeight ? b.max.y - b.min.y : Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(1 / s, 1 / s, 1 / s); g.computeBoundingSphere(); return g;
}

const BB_VERT = /* glsl */`
uniform float aspect; varying vec2 vUv; varying vec3 vTint;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vTint = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
  vTint = instanceColor;
  #endif
  vec3 anchor = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float s = length(instanceMatrix[1].xyz);
  vec4 mvPosition = modelViewMatrix * vec4(anchor, 1.0);
  mvPosition.xy += vec2(position.x * s * aspect, (position.y + 0.5) * s);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const BB_FRAG = /* glsl */`
uniform sampler2D map; varying vec2 vUv; varying vec3 vTint;
#include <fog_pars_fragment>
void main() { vec4 c = texture2D(map, vUv); if (c.a < 0.5) discard; gl_FragColor = vec4(c.rgb * vTint, 1.0);
  #include <fog_fragment>
}`;

export class Flora {
  constructor(game, world, scene) {
    this.game = game; this.world = world; this.scene = scene; this.cells = new Map(); this.types = {};
    this.group = new THREE.Group(); this.group.name = 'flora'; scene.add(this.group);
    this.last = null; this.colliders = []; this.stats = { models: [], fallbacks: [] };
  }
  async init() {
    const r = this.game.renderer.r;
    await Promise.all(Object.entries(FLORA).map(async ([type, def]) => {
      const tree = type !== 'boulder';
      const T = { type, def, tree, parts: [], geos: [], mats: [] };
      const lodMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD });
      T.mats.push(lodMat);
      const proto = await this.game.assets.model(def.model, { size: 1 });
      let bakeRoot, g1;
      if (proto) {
        rawColours(proto); this.stats.models.push(def.model);
        proto.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(proto), s = 1 / (tree ? box.max.y - box.min.y : Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z));
        const inv = new THREE.Matrix4().copy(proto.matrixWorld).invert(), norm = new THREE.Matrix4().makeScale(s, s, s);
        proto.traverse(o => { if (o.isMesh) { const g = floatGeometry(o, inv).applyMatrix4(norm); g.computeBoundingSphere(); T.parts.push({ geo: g, mat: o.material }); T.geos.push(g); } });
        const soup = bakeTriangles(proto); for (let i = 0; i < soup.pos.length; i++) soup.pos[i] *= s;
        g1 = latheImpostor(soup, tree ? 11 : 6, tree ? 7 : 8);
        bakeRoot = new THREE.Group(); for (const pt of T.parts) bakeRoot.add(new THREE.Mesh(pt.geo, pt.mat));
      } else {
        this.stats.fallbacks.push(def.model);
        const g0 = normalise(fallbackFlora(def.fallback, 1), tree), mat0 = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD });
        T.parts.push({ geo: g0, mat: mat0 }); T.geos.push(g0); T.mats.push(mat0);
        g1 = normalise(fallbackFlora(def.fallback, 0), tree);
        bakeRoot = new THREE.Group(); bakeRoot.add(new THREE.Mesh(g0, mat0));
      }
      T.geos.push(g1);
      const mk = (geo, m, cap, layer) => {
        const im = new THREE.InstancedMesh(geo, m, cap); im.count = 0; im.frustumCulled = false;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.setColorAt(0, new THREE.Color(1, 1, 1)); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
        if (layer) im.layers.set(layer); this.group.add(im); return im;
      };
      T.lod0 = T.parts.map(pt => mk(pt.geo, pt.mat, CAP[0]));
      T.lod1 = mk(g1, lodMat, CAP[1], LAYER_SPRITES);
      T.tris0 = T.parts.reduce((n, pt) => n + (pt.geo.index ? pt.geo.index.count : pt.geo.attributes.position.count) / 3, 0);
      T.tris1 = g1.index ? g1.index.count / 3 : g1.attributes.position.count / 3;
      if (tree) {
        const { tex, aspect } = this._bake(r, bakeRoot);
        T.bbMat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, aspect: { value: aspect } }]), vertexShader: BB_VERT, fragmentShader: BB_FRAG, fog: true, depthWrite: false });
        T.bbMat.uniforms.map.value = tex; T.mats.push(T.bbMat);
        const quad = new THREE.PlaneGeometry(1, 1); T.geos.push(quad);
        T.lod2 = mk(quad, T.bbMat, CAP[2], LAYER_SPRITES);
      }
      this.types[type] = T;
    }));
  }
  // paint a tree from the side (a little above) into a texture, for the far billboards
  _bake(r, root) {
    const box = new THREE.Box3().setFromObject(root), w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 1.08, aspect = Math.min(1.2, w);
    const W = 128, H = 256, rt = new THREE.WebGLRenderTarget(W, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(col(0xcfe0ee), col(0x9a8466), 1.45)); const d = new THREE.DirectionalLight(col(0xfff1dc), 2.35); d.position.set(0.5, 0.8, 0.9); sc.add(d);
    sc.add(root);
    const cam = new THREE.OrthographicCamera(-aspect / 2, aspect / 2, 1.03, -0.03, -10, 10); cam.position.set(0, 0.1, 2); cam.lookAt(0, 0.1, 0);
    const prevT = r.getRenderTarget(), prevC = r.getClearColor(new THREE.Color()), prevA = r.getClearAlpha();
    r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(sc, cam); r.setRenderTarget(prevT); r.setClearColor(prevC, prevA);
    sc.remove(root);
    this._rts = (this._rts || []).concat(rt);
    return { tex: rt.texture, aspect };
  }
  _cell(ci, cj) {
    const key = ci * 4096 + cj;
    let c = this.cells.get(key); if (c) return c;
    const W = this.world, R = mulberry32(hash2(ci, cj, 1234)), items = [];
    const b = W.bounds();
    for (const type of Object.keys(MAXD)) {
      if (!this.types[type]) continue;
      const max = MAXD[type], n = Math.floor(max) + (R() < max % 1 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const x = (ci + R()) * CELL, z = (cj + R()) * CELL, u = R(), v = R(), yaw = R() * Math.PI * 2, tv = R();
        if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
        const dens = DENSITY[W.zone(x, z)]; const d = dens && dens[type]; if (!d) continue;
        let p = d / max;
        if (CLUMP[type]) p *= Math.max(0, Math.min(1.6, 0.55 + 1.6 * fbm(x * CLUMP[type] + type.length * 7.1, z * CLUMP[type], 2)));
        if (u > p) continue;
        const y = this._spot(x, z, type); if (y === null) continue;
        const def = this.types[type].def, h = def.h[0] + (def.h[1] - def.h[0]) * v;
        let tr = 0.9 + tv * 0.2, tg = tr, tb = tr;
        if (type === 'giant' && W.sd.autumn.sample(x, z) > -200) { tr *= 1.12; tg *= 0.98; tb *= 0.78; }
        if (type === 'pine' && W.zone(x, z) === 'north') { tr *= 0.92; tg *= 0.98; tb *= 1.06; }
        items.push({ type, x, y: y - (type === 'boulder' ? h * 0.12 : 0.4), z, yaw, s: h, tr, tg, tb });
      }
    }
    c = { items }; this.cells.set(key, c); return c;
  }
  _spot(x, z, type) {
    const W = this.world, h = W.height(x, z), e = 2.5;
    const sx = W.height(x + e, z) - h, sz = W.height(x, z + e) - h, slope = Math.hypot(sx, sz) / e;
    if (slope > (type === 'boulder' ? 1.0 : 0.6)) return null;
    if (h < W.waterLevel(x, z) + 0.5) return null;
    const q = W.riverAt(x, z); if (q && q.d < q.hw + 8) return null;
    if (W.roadDist(x, z) < 9) return null;
    for (const p of W.pads) { if (Math.hypot(x - p.x, z - p.z) < p.r * p.stretch + 18) return null; }
    if (W.bridge && Math.hypot(x - W.bridge.x, z - W.bridge.z) < 90) return null;
    if (this.keepClear && Math.hypot(x - this.keepClear[0], z - this.keepClear[1]) < 16) return null;
    return h;
  }
  _put(im, i, it, billboard) {
    const a = im.instanceMatrix.array, o = i * 16, s = it.s;
    if (billboard) { a[o] = s; a[o + 1] = 0; a[o + 2] = 0; a[o + 4] = 0; a[o + 5] = s; a[o + 6] = 0; a[o + 8] = 0; a[o + 9] = 0; a[o + 10] = s; }
    else { const c = Math.cos(it.yaw) * s, sn = Math.sin(it.yaw) * s; a[o] = c; a[o + 1] = 0; a[o + 2] = -sn; a[o + 4] = 0; a[o + 5] = s; a[o + 6] = 0; a[o + 8] = sn; a[o + 9] = 0; a[o + 10] = c; }
    a[o + 3] = 0; a[o + 7] = 0; a[o + 11] = 0; a[o + 12] = it.x; a[o + 13] = it.y; a[o + 14] = it.z; a[o + 15] = 1;
    const ca = im.instanceColor.array; ca[i * 3] = it.tr; ca[i * 3 + 1] = it.tg; ca[i * 3 + 2] = it.tb;
  }
  /** Re-populate around (x, z) when the player has moved far enough. Returns true if rebuilt. */
  update(x, z, force = false, skipNear = false) {
    if (!force && this.last && Math.hypot(x - this.last[0], z - this.last[1]) < 25 && this.lastSkip === skipNear) return false;
    this.last = [x, z]; this.lastSkip = skipNear;
    const ci0 = Math.floor((x - R2) / CELL), ci1 = Math.floor((x + R2) / CELL), cj0 = Math.floor((z - R2) / CELL), cj1 = Math.floor((z + R2) / CELL);
    const counts = {};
    for (const t in this.types) counts[t] = [0, 0, 0];
    const near = [];
    for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) {
      const dx = Math.max(0, Math.abs((ci + 0.5) * CELL - x) - CELL / 2), dz = Math.max(0, Math.abs((cj + 0.5) * CELL - z) - CELL / 2);
      if (dx * dx + dz * dz > R2 * R2) continue;
      for (const it of this._cell(ci, cj).items) {
        const T = this.types[it.type], d2 = (it.x - x) ** 2 + (it.z - z) ** 2, cn = counts[it.type];
        if (d2 > R2 * R2) continue;
        if (d2 < 45 * 45) near.push(it);
        if (d2 < R0 * R0 && !skipNear && cn[0] < CAP[0]) { for (const im of T.lod0) this._put(im, cn[0], it, false); cn[0]++; continue; }
        if (d2 < R1 * R1 || !T.lod2) { if (!T.lod2 && d2 > 1200 * 1200) continue; if (cn[1] < CAP[1]) { this._put(T.lod1, cn[1], it, false); cn[1]++; } continue; }
        if (cn[2] < CAP[2]) { this._put(T.lod2, cn[2], it, true); cn[2]++; }
      }
    }
    for (const t in this.types) {
      const T = this.types[t], c = counts[t];
      for (const im of T.lod0) { im.count = c[0]; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
      for (const [im, l] of [[T.lod1, 1], [T.lod2, 2]]) if (im) { im.count = c[l]; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
    }
    this.counts = counts;
    this.near = near;
    // trunks and rocks near the player become solid
    for (const c of this.colliders) this.game.physics.remove(c);
    this.colliders = near.map(it => {
      const T = this.types[it.type], r = Math.max(0.2, T.def.trunk * it.s);
      return this.game.physics.add(it.type === 'boulder' ? new Cylinder(it.x, it.z, r, it.y - 2, it.y + it.s * 0.42) : new Cylinder(it.x, it.z, r, it.y - 2, it.y + it.s * 0.6));
    });
    // forget cells far away
    if (this.cells.size > 2600) for (const k of this.cells.keys()) { const ci = Math.round(k / 4096), cj = k - ci * 4096; if (Math.abs(ci * CELL - x) > R2 * 1.6 || Math.abs(cj * CELL - z) > R2 * 1.6) this.cells.delete(k); }
    return true;
  }
  /** Is point p inside the crown of a tree near the player? */
  inCrown(p) {
    for (const it of this.near || []) {
      if (it.type === 'boulder') { if (Math.hypot(p.x - it.x, p.z - it.z) < it.s * 0.6 && p.y < it.y + it.s * 0.6) return true; continue; }
      const rr = it.type === 'pine' ? 0.2 : 0.42, dy = p.y - it.y;
      if (dy > it.s * 0.15 && dy < it.s * 1.02 && Math.hypot(p.x - it.x, p.z - it.z) < it.s * rr + 0.8) return true;
    }
    return false;
  }
  get triangles() {
    let n = 0; for (const t in this.types) { const T = this.types[t], c = this.counts ? this.counts[t] : [0, 0, 0]; n += c[0] * T.tris0 + c[1] * T.tris1 + c[2] * 2; } return n;
  }
  dispose() {
    for (const c of this.colliders) this.game.physics.remove(c);
    for (const t in this.types) { const T = this.types[t]; for (const g of T.geos) g.dispose(); for (const m of T.mats) m.dispose(); for (const im of [...T.lod0, T.lod1, T.lod2]) if (im) im.dispose(); }
    for (const rt of this._rts || []) rt.dispose();
    this.scene.remove(this.group);
  }
}
