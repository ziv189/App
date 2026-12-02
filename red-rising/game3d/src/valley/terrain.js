// The valley's terrain on screen: a static far mesh over the whole world (tiled for culling), a
// middle ring and a fine near ring that re-centre on the player on snapped grids. Each ring's outer
// band bends exactly onto the coarser surface, and the coarser mesh cuts a hole under the finer one,
// so they never fight. Toon-lit, coloured by region and slope from the painted textures. Terrain and
// water are kept out of the renderer's normal pass (the depth edges still ink their silhouettes).
import * as THREE from 'three';
import { toonGradient, LAYER_SPRITES } from '../engine/renderer.js';
import { url } from '../engine/assets.js';
import { ATTRS, smooth } from './world.js';

// colours given as they should appear on screen (the post pass shows working-space values directly)
export const col = hex => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);
const GRAD = toonGradient(3);

// ---- textures --------------------------------------------------------------------------------------
const FALLBACK = { grass: 0x6a7a34, forest_floor: 0x6a4a2c, sand: 0xcdb68e, snow: 0xe8eef4, dirt_path: 0x94714f, cliff_rock: 0x8a5a40 };
/** Load a tiling texture at `size` px (raw colours, mipmapped); a flat colour if the file is missing. */
export function loadTexture(name, size = 1024, aniso = 8) {
  return new Promise(res => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(img, 0, 0, size, size);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = aniso; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.userData.ok = true; res(t);
    };
    img.onerror = () => {
      const cc = new THREE.Color().setHex(FALLBACK[name] || 0x888888, THREE.LinearSRGBColorSpace);
      const t = new THREE.DataTexture(new Uint8Array([cc.r * 255, cc.g * 255, cc.b * 255, 255]), 1, 1);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; t.userData.ok = false; res(t);
    };
    img.src = url('assets/tex/' + name + '.webp');
  });
}
export async function loadTerrainTextures(aniso) {
  const names = ['grass', 'forest_floor', 'sand', 'snow', 'dirt_path', 'cliff_rock'];
  const list = await Promise.all(names.map(n => loadTexture(n, 1024, aniso)));
  const o = {}; names.forEach((n, i) => o[n] = list[i]); return o;
}

// ---- material --------------------------------------------------------------------------------------
const VERT_HEAD = /* glsl */`
attribute vec4 aW; attribute vec3 aX; attribute vec3 aT;
varying vec4 vW; varying vec3 vX; varying vec3 vT; varying vec3 vWPos; varying vec3 vWN;`;
const VERT_BODY = /* glsl */`
vW = aW; vX = aX; vT = aT;
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWN = normalize(mat3(modelMatrix) * objectNormal);`;
const FRAG_HEAD = /* glsl */`
uniform sampler2D tGrass, tForest, tSand, tSnow, tDirt, tRock;
uniform vec4 uHole; uniform float uSnowLine;
varying vec4 vW; varying vec3 vX; varying vec3 vT; varying vec3 vWPos; varying vec3 vWN;
float vhash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(vhash(i), vhash(i + vec2(1, 0)), f.x), mix(vhash(i + vec2(0, 1)), vhash(i + vec2(1, 1)), f.x), f.y); }
// a texture at two scales so the tiling doesn't show; far away only the big one
vec3 tex2(sampler2D t, vec2 p, float s, float far) {
  vec3 big = texture2D(t, p / (s * 5.3) + 0.37).rgb;
  return mix(mix(texture2D(t, p / s).rgb, big, 0.3), big, far);
}
vec3 triplanar(sampler2D t, vec3 p, vec3 n, float s) {
  vec3 b = pow(abs(n), vec3(4.0)); b /= (b.x + b.y + b.z);
  return texture2D(t, p.zy / s).rgb * b.x + texture2D(t, p.xz / s).rgb * b.y + texture2D(t, p.xy / s).rgb * b.z;
}
// rock strata: bands by height, gently warped, red-brown, grey and ochre layers
vec3 strata(vec3 p) {
  float k = p.y / 150.0 + 1.3 * sin(p.x * 0.00061) + 1.1 * sin(p.z * 0.00047 + 1.7);
  float h = vhash(vec2(floor(k), 3.7));
  vec3 c = mix(vec3(1.0, 0.86, 0.78), vec3(0.86, 0.86, 0.9), smoothstep(0.35, 0.65, h));
  c = mix(c, vec3(1.08, 0.94, 0.7), step(0.84, h));
  return c * (0.92 + 0.12 * smoothstep(0.0, 0.18, fract(k)));
}`;
const FRAG_BODY = /* glsl */`
if (uHole.w > 0.5 && abs(vWPos.x - uHole.x) < uHole.z && abs(vWPos.z - uHole.y) < uHole.z) discard;
vec3 nW = normalize(vWN);
float dist = length(vWPos - cameraPosition);
float far = smoothstep(250.0, 2500.0, dist);
vec2 p = vWPos.xz;
float var = vnoise(p * 0.004) * 0.6 + vnoise(p * 0.027) * 0.4;
vec3 cG = tex2(tGrass, p, 7.0, far), cF = tex2(tForest, p, 6.0, far), cS = tex2(tSand, p, 6.5, far);
vec3 cN = tex2(tSnow, p, 9.0, far), cD = tex2(tDirt, p, 6.0, far);
vec4 w = vW; float wd = vX.x;
w.x *= max(0.0, 1.0 - w.y - w.z - w.w - wd);
float sum = w.x + w.y + w.z + w.w + wd + 1e-4;
// region tints colour the grass, forest floor and dirt; sand and snow keep their own colour
vec3 cT = (cG * w.x + cF * w.y + cD * wd) / (w.x + w.y + wd + 1e-4) * vT;
vec3 cU = (cS * w.z + cN * w.w) / (w.z + w.w + 1e-4);
vec3 c = mix(cT, cU, (w.z + w.w) / sum) * (0.9 + 0.2 * var);
// cliffs: by slope, and wherever the canyon walls rise
float slope = 1.0 - nW.y;
float rk = clamp(smoothstep(0.26, 0.42, slope + (var - 0.5) * 0.12) + vX.y * smoothstep(0.08, 0.22, slope), 0.0, 1.0);
vec3 rFine = triplanar(tRock, vWPos, nW, 22.0), rBig = triplanar(tRock, vWPos, nW, 460.0);
vec3 rockc = mix(mix(rFine, rBig, 0.35), rBig, smoothstep(400.0, 4000.0, dist)) * strata(vWPos);
c = mix(c, rockc, rk);
// snow on the high ledges and the tops of the walls
float sn = smoothstep(uSnowLine, uSnowLine + 900.0, vWPos.y + (var - 0.5) * 500.0) * (1.0 - smoothstep(0.42, 0.68, slope));
c = mix(c, cN * vec3(0.98, 1.0, 1.04), sn);
// forests seen from afar (the trees themselves stop at 2.5 km): the colour of the canopy
float autumn = clamp(vX.z - 1.0, 0.0, 1.0), dens = min(vX.z, 1.0);
float canF = dens * smoothstep(1600.0, 2600.0, dist) * (1.0 - rk);
vec3 canopyC = mix(vec3(0.19, 0.31, 0.14), vec3(0.55, 0.36, 0.14), autumn) * (0.7 + 0.6 * vnoise(p * 0.011)) * mix(vec3(1.0), vec3(1.25, 1.3, 1.35), vW.w);
c = mix(c, canopyC, canF);
diffuseColor.rgb *= c;`;

export function makeTerrainMaterial(tex) {
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: GRAD });
  const u = {
    tGrass: { value: tex.grass }, tForest: { value: tex.forest_floor }, tSand: { value: tex.sand }, tSnow: { value: tex.snow },
    tDirt: { value: tex.dirt_path }, tRock: { value: tex.cliff_rock }, uHole: { value: new THREE.Vector4() }, uSnowLine: { value: 4500 },
  };
  m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD).replace('#include <map_fragment>', FRAG_BODY);
  };
  m.customProgramCacheKey = () => 'valley-terrain-v2';
  return m;
}

// ---- grid geometry ----------------------------------------------------------------------------------
function gridIndex(nx, nz) {   // (nx+1) x (nz+1) vertices, diagonal from (a,b) to (a+1,b+1)
  const V = nx + 1, idx = new Uint32Array(nx * nz * 6); let o = 0;
  for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
    const v00 = b * V + a, v10 = v00 + 1, v01 = v00 + V, v11 = v01 + 1;
    idx[o++] = v00; idx[o++] = v01; idx[o++] = v11; idx[o++] = v00; idx[o++] = v11; idx[o++] = v10;
  }
  return idx;
}
function makeGeometry(nVerts, index) {
  const g = new THREE.BufferGeometry();
  const mk = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
  g.setAttribute('position', mk(nVerts, 3)); g.setAttribute('normal', mk(nVerts, 3));
  g.setAttribute('aW', mk(nVerts, 4)); g.setAttribute('aX', mk(nVerts, 3)); g.setAttribute('aT', mk(nVerts, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}
function writeAttrs(g, v, A, k) {   // A: attribute array, k: offset
  const w = g.attributes.aW.array, x = g.attributes.aX.array, t = g.attributes.aT.array;
  w[v * 4] = A[k]; w[v * 4 + 1] = A[k + 1]; w[v * 4 + 2] = A[k + 2]; w[v * 4 + 3] = A[k + 3];
  x[v * 3] = A[k + 4]; x[v * 3 + 1] = A[k + 5]; x[v * 3 + 2] = A[k + 9];
  t[v * 3] = A[k + 6]; t[v * 3 + 1] = A[k + 7]; t[v * 3 + 2] = A[k + 8];
}
function flag(g) { for (const k of ['position', 'normal', 'aW', 'aX', 'aT']) g.attributes[k].needsUpdate = true; }

// ---- the far mesh ------------------------------------------------------------------------------------
export class FarTerrain {
  constructor(world, material, { step = 120, ux = 18240, uz = 24240, ox = 32000, oz = 38000, tile = 32 } = {}) {
    this.world = world; this.step = step;
    const lines = (u, o) => { const out = []; for (let v = -u; v <= u + 1e-6; v += step) out.push(v);
      let x = u, s = step; const hi = []; while (x < o) { s *= 1.18; x += s; hi.push(x); }
      return [...hi.map(v => -v).reverse(), ...out, ...hi]; };
    this.xs = lines(ux, ox); this.zs = lines(uz, oz);
    const nx = this.nx = this.xs.length, nz = this.nz = this.zs.length;
    this.ui0 = this.xs.indexOf(-ux); this.uj0 = this.zs.indexOf(-uz); this.ux = ux; this.uz = uz;
    this.H = new Float32Array(nx * nz); this.A = new Float32Array(nx * nz * ATTRS); this.Nm = new Float32Array(nx * nz * 3);
    const tmp = new Float32Array(ATTRS);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; this.H[k] = world.eval(this.xs[i], this.zs[j], tmp); this.A.set(tmp, k * ATTRS);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const il = Math.max(0, i - 1), ir = Math.min(nx - 1, i + 1), jd = Math.max(0, j - 1), ju = Math.min(nz - 1, j + 1);
      const gx = (this.H[j * nx + ir] - this.H[j * nx + il]) / (this.xs[ir] - this.xs[il]);
      const gz = (this.H[ju * nx + i] - this.H[jd * nx + i]) / (this.zs[ju] - this.zs[jd]);
      const l = Math.hypot(gx, 1, gz), k = (j * nx + i) * 3; this.Nm[k] = -gx / l; this.Nm[k + 1] = 1 / l; this.Nm[k + 2] = -gz / l;
    }
    this.group = new THREE.Group(); this.group.name = 'farTerrain';
    for (let tj = 0; tj < nz - 1; tj += tile) for (let ti = 0; ti < nx - 1; ti += tile) {
      const qx = Math.min(tile, nx - 1 - ti), qz = Math.min(tile, nz - 1 - tj);
      const g = makeGeometry((qx + 1) * (qz + 1), gridIndex(qx, qz));
      const P = g.attributes.position.array, Nn = g.attributes.normal.array;
      for (let b = 0; b <= qz; b++) for (let a = 0; a <= qx; a++) {
        const i = ti + a, j = tj + b, k = j * nx + i, v = b * (qx + 1) + a;
        P[v * 3] = this.xs[i]; P[v * 3 + 1] = this.H[k]; P[v * 3 + 2] = this.zs[j];
        Nn[v * 3] = this.Nm[k * 3]; Nn[v * 3 + 1] = this.Nm[k * 3 + 1]; Nn[v * 3 + 2] = this.Nm[k * 3 + 2];
        writeAttrs(g, v, this.A, k * ATTRS);
      }
      g.computeBoundingSphere(); g.computeBoundingBox();
      const mesh = new THREE.Mesh(g, material); mesh.layers.set(LAYER_SPRITES); mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
    }
    this.triangles = (nx - 1) * (nz - 1) * 2;
  }
  // the far surface (uniform part) at (x, z): height, normal and attributes, as the mesh draws it
  interp(x, z, out) {
    const s = this.step, u = (x + this.ux) / s, v = (z + this.uz) / s;
    let i = Math.floor(u), j = Math.floor(v); const fu = u - i, fv = v - j;
    i += this.ui0; j += this.uj0;
    const nx = this.nx, k00 = j * nx + i, k10 = k00 + 1, k01 = k00 + nx, k11 = k01 + 1;
    return triInterp(fu, fv, k00, k10, k01, k11, this.H, this.Nm, this.A, out);
  }
  height(x, z) { const o = this._o || (this._o = { n: [0, 0, 0], a: new Float32Array(ATTRS) }); return this.interp(x, z, o).h; }
  dispose() { this.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
}
function triInterp(fu, fv, k00, k10, k01, k11, H, Nm, A, out) {
  let ka, kb, wa, wb, w0;
  if (fu >= fv) { ka = k10; kb = k11; w0 = 1 - fu; wa = fu - fv; wb = fv; } else { ka = k01; kb = k11; w0 = 1 - fv; wa = fv - fu; wb = fu; }
  out.h = H[k00] * w0 + H[ka] * wa + H[kb] * wb;
  if (out.n) for (let c = 0; c < 3; c++) out.n[c] = Nm[k00 * 3 + c] * w0 + Nm[ka * 3 + c] * wa + Nm[kb * 3 + c] * wb;
  if (out.a) for (let c = 0; c < ATTRS; c++) out.a[c] = A[k00 * ATTRS + c] * w0 + A[ka * ATTRS + c] * wa + A[kb * ATTRS + c] * wb;
  return out;
}

// ---- a ring that follows the player -------------------------------------------------------------------
export class ClipLevel {
  constructor(world, material, { s, N, parent = null, parentS = 0 }) {
    this.world = world; this.s = s; this.N = N; this.parent = parent; this.parentS = parentS;
    this.half = N * s / 2;
    const V = this.V = N + 1, C = this.C = N + 3, C2 = C * C;
    this.cH = new Float32Array(C2); this.cA = new Float32Array(C2 * ATTRS); this.cN = new Float32Array(C2 * 3);
    this.cI = new Int32Array(C2).fill(-0x7fffffff); this.cJ = new Int32Array(C2); this.cNok = new Uint8Array(C2);
    this.tmp = new Float32Array(ATTRS);
    this.geo = makeGeometry(V * V, gridIndex(N, N));
    this.H = new Float32Array(V * V);
    this.mesh = new THREE.Mesh(this.geo, material); this.mesh.frustumCulled = false; this.mesh.layers.set(LAYER_SPRITES); this.mesh.matrixAutoUpdate = false;
    this.i0 = this.j0 = null; this.cx = this.cz = 0;
    this.P = { h: 0, n: [0, 0, 0], a: new Float32Array(ATTRS) };
    this.evals = 0;
  }
  _slot(i, j) { const C = this.C; return (((i % C) + C) % C) * C + (((j % C) + C) % C); }
  _ensure(i, j) {
    const k = this._slot(i, j);
    if (this.cI[k] !== i || this.cJ[k] !== j) {
      this.cI[k] = i; this.cJ[k] = j; this.cNok[k] = 0;
      this.cH[k] = this.world.eval(i * this.s, j * this.s, this.tmp); this.cA.set(this.tmp, k * ATTRS); this.evals++;
    }
    return k;
  }
  _normal(i, j, k) {
    if (!this.cNok[k]) {
      const s = this.s, H = this.cH;
      const hl = H[this._ensure(i - 1, j)], hr = H[this._ensure(i + 1, j)], hd = H[this._ensure(i, j - 1)], hu = H[this._ensure(i, j + 1)];
      const nx = hl - hr, ny = 2 * s, nz = hd - hu, l = Math.hypot(nx, ny, nz);
      this.cN[k * 3] = nx / l; this.cN[k * 3 + 1] = ny / l; this.cN[k * 3 + 2] = nz / l; this.cNok[k] = 1;
    }
    return k;
  }
  /** Re-centre on (x, z) snapped to the parent's spacing; returns true if the mesh moved. */
  recenter(x, z, force = false) {
    const s = this.s, N = this.N, step = this.parentS || s * 8;
    const sx = Math.round(x / step) * step, sz = Math.round(z / step) * step;
    const i0 = Math.round(sx / s) - N / 2, j0 = Math.round(sz / s) - N / 2;
    if (!force && i0 === this.i0 && j0 === this.j0) return false;
    this.i0 = i0; this.j0 = j0; this.cx = sx; this.cz = sz;
    const V = this.V, g = this.geo, P = g.attributes.position.array, Nn = g.attributes.normal.array;
    const W = g.attributes.aW.array, X = g.attributes.aX.array, T = g.attributes.aT.array;
    const par = this.parent, ps = this.parentS, Pp = this.P;
    for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) {
      const gi = i0 + a, gj = j0 + b, k = this._normal(gi, gj, this._ensure(gi, gj)), v = b * V + a;
      const wx = gi * s, wz = gj * s;
      let h = this.cH[k], n0 = this.cN[k * 3], n1 = this.cN[k * 3 + 1], n2 = this.cN[k * 3 + 2];
      const A = this.cA, ka = k * ATTRS;
      let t = 1;
      if (par) { const e = Math.min(a, N - a, b, N - b) * s; t = smooth((e - ps) / ps); }
      if (t < 1) {
        par.interp(wx, wz, Pp);
        h = Pp.h + (h - Pp.h) * t;
        n0 = Pp.n[0] + (n0 - Pp.n[0]) * t; n1 = Pp.n[1] + (n1 - Pp.n[1]) * t; n2 = Pp.n[2] + (n2 - Pp.n[2]) * t;
        const l = Math.hypot(n0, n1, n2); n0 /= l; n1 /= l; n2 /= l;
        const pa = Pp.a;
        W[v * 4] = pa[0] + (A[ka] - pa[0]) * t; W[v * 4 + 1] = pa[1] + (A[ka + 1] - pa[1]) * t; W[v * 4 + 2] = pa[2] + (A[ka + 2] - pa[2]) * t; W[v * 4 + 3] = pa[3] + (A[ka + 3] - pa[3]) * t;
        X[v * 3] = pa[4] + (A[ka + 4] - pa[4]) * t; X[v * 3 + 1] = pa[5] + (A[ka + 5] - pa[5]) * t; X[v * 3 + 2] = pa[9] + (A[ka + 9] - pa[9]) * t;
        T[v * 3] = pa[6] + (A[ka + 6] - pa[6]) * t; T[v * 3 + 1] = pa[7] + (A[ka + 7] - pa[7]) * t; T[v * 3 + 2] = pa[8] + (A[ka + 8] - pa[8]) * t;
      } else {
        W[v * 4] = A[ka]; W[v * 4 + 1] = A[ka + 1]; W[v * 4 + 2] = A[ka + 2]; W[v * 4 + 3] = A[ka + 3];
        X[v * 3] = A[ka + 4]; X[v * 3 + 1] = A[ka + 5]; X[v * 3 + 2] = A[ka + 9]; T[v * 3] = A[ka + 6]; T[v * 3 + 1] = A[ka + 7]; T[v * 3 + 2] = A[ka + 8];
      }
      P[v * 3] = wx; P[v * 3 + 1] = h; P[v * 3 + 2] = wz; this.H[v] = h;
      Nn[v * 3] = n0; Nn[v * 3 + 1] = n1; Nn[v * 3 + 2] = n2;
    }
    flag(g);
    return true;
  }
  /** This ring's own surface (unbent) at (x, z), for the next finer ring to bend onto. */
  interp(x, z, out) {
    const s = this.s, u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const k00 = this._normal(i, j, this._ensure(i, j)), k10 = this._normal(i + 1, j, this._ensure(i + 1, j));
    const k01 = this._normal(i, j + 1, this._ensure(i, j + 1)), k11 = this._normal(i + 1, j + 1, this._ensure(i + 1, j + 1));
    return triInterp(fu, fv, k00, k10, k01, k11, this.cH, this.cN, this.cA, out);
  }
  contains(x, z, margin = 0) { return this.i0 !== null && Math.abs(x - this.cx) < this.half - margin && Math.abs(z - this.cz) < this.half - margin; }
  /** Height of the drawn mesh at (x, z) (exactly what the triangles show), or NaN outside. */
  heightAt(x, z) {
    if (this.i0 === null) return NaN;
    const u = x / this.s - this.i0, v = z / this.s - this.j0;
    if (u < 0 || v < 0 || u >= this.N || v >= this.N) return NaN;
    const a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b, V = this.V, H = this.H;
    const h00 = H[b * V + a], h10 = H[b * V + a + 1], h01 = H[(b + 1) * V + a], h11 = H[(b + 1) * V + a + 1];
    return fu >= fv ? h00 + fu * (h10 - h00) + fv * (h11 - h10) : h00 + fv * (h01 - h00) + fu * (h11 - h01);
  }
  dispose() { this.geo.dispose(); }
}

/** All the terrain: far tiles, a 4.8 km middle ring at 20 m and a 640 m near ring at 2.5 m. */
export class Terrain {
  constructor(world, tex) {
    this.world = world;
    this.matFar = makeTerrainMaterial(tex); this.matMid = makeTerrainMaterial(tex); this.matNear = makeTerrainMaterial(tex);
    this.far = new FarTerrain(world, this.matFar);
    this.mid = new ClipLevel(world, this.matMid, { s: 20, N: 240, parent: this.far, parentS: 120 });
    this.near = new ClipLevel(world, this.matNear, { s: 2.5, N: 256, parent: this.mid, parentS: 20 });
    this.group = new THREE.Group(); this.group.name = 'terrain';
    this.group.add(this.far.group, this.mid.mesh, this.near.mesh);
    this.pending = null;
  }
  /** Keep the rings on the player. Moves at most one ring per call (each costs a few ms). */
  update(x, z, force = false) {
    let moved = false;
    if (force || !this.mid.contains(x, z, this.mid.half - 2 * 120)) {   // the mid ring follows within one far step
      const dx = Math.abs(x - this.mid.cx), dz = Math.abs(z - this.mid.cz);
      if (force || this.mid.i0 === null || dx > 120 || dz > 120) moved = this.mid.recenter(x, z, force) || moved;
    } else {
      const dx = Math.abs(x - this.mid.cx), dz = Math.abs(z - this.mid.cz);
      if (dx > 120 || dz > 120) moved = this.mid.recenter(x, z) || moved;
    }
    if (moved || force || Math.abs(x - this.near.cx) > 20 || Math.abs(z - this.near.cz) > 20 || this.near.i0 === null) {
      if (this.near.recenter(x, z, moved || force)) moved = true;
    }
    if (moved) {
      this.matFar.userData.u.uHole.value.set(this.mid.cx, this.mid.cz, this.mid.half - 1.0, 1);
      this.matMid.userData.u.uHole.value.set(this.near.cx, this.near.cz, this.near.half - 0.5, 1);
    }
    return moved;
  }
  /** Ground height as drawn: the near ring where it reaches, else the coarser surfaces. */
  heightAt(x, z) {
    let h = this.near.heightAt(x, z); if (h === h) return h;
    if (this.mid.contains(x, z)) { h = this.mid.heightAt(x, z); if (h === h) return h; }
    return this.far.height(x, z);
  }
  get triangles() { return this.far.triangles + this.mid.N * this.mid.N * 2 + this.near.N * this.near.N * 2; }
  dispose() { this.far.dispose(); this.mid.dispose(); this.near.dispose(); for (const m of [this.matFar, this.matMid, this.matNear]) m.dispose(); }
}

// ---- water -----------------------------------------------------------------------------------------------
const WATER_VERT = /* glsl */`
varying vec2 vUv; varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz;
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATER_FRAG = /* glsl */`
uniform float time, flow, river; uniform vec3 deep, shallow, foam;
varying vec2 vUv; varying vec3 vW;
#include <fog_pars_fragment>
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float across = river > 0.5 ? abs(vUv.x) : 0.0;
  // rivers: thin streaks drawn out along the current; flat water: slow ripples
  vec2 q = river > 0.5 ? vec2(vUv.x * 45.0, vUv.y * 0.018 - time * 0.22 * flow) : vec2(vW.x * 0.05 + time * 0.08, vW.z * 0.02 + time * 0.03);
  float n = vn(q) * 0.65 + vn(q * 2.3 + 3.1) * 0.35;
  float m = vn(vW.xz * 0.004 + time * 0.01);
  vec3 c = mix(deep, shallow, smoothstep(0.35, 1.0, across) * 0.7 + m * 0.3);
  float streak = smoothstep(0.69, 0.73, n) * (1.0 - smoothstep(0.73, 0.79, n));
  c = mix(c, foam, streak * 0.5);
  c = mix(c, foam, smoothstep(0.86, 0.97, across) * 0.55);
  gl_FragColor = vec4(c, 1.0);
  #include <fog_fragment>
}`;
export function makeWaterMaterial({ flow = 1, river = true } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, flow: { value: flow }, river: { value: river ? 1 : 0 },
      deep: { value: col(0x2f6f8c) }, shallow: { value: col(0x5aa3b4) }, foam: { value: col(0xe6f0ea) },
    }]),
    vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, fog: true,
  });
}
/** Flat water along each river, at its level; plus the sea and the marsh pools. */
export function buildWater(world) {
  const group = new THREE.Group(); group.name = 'water';
  const riverMat = makeWaterMaterial({ flow: 1, river: true }), flatMat = makeWaterMaterial({ river: false });
  for (const R of world.rivers) {
    const n = R.n, pos = new Float32Array(n * 2 * 3), uv = new Float32Array(n * 2 * 2), idx = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      let tx = R.x[b] - R.x[a], tz = R.z[b] - R.z[a]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const w = R.hw[i] * 1.01, y = R.level[i];
      pos.set([R.x[i] - tz * w, y, R.z[i] + tx * w, R.x[i] + tz * w, y, R.z[i] - tx * w], i * 6);
      uv.set([-1, R.s[i], 1, R.s[i]], i * 4);
      if (i < n - 1) { const v = i * 2; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, riverMat); m.layers.set(LAYER_SPRITES); group.add(m);
  }
  const plane = (x0, x1, z0, z1, y) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const m = new THREE.Mesh(g, flatMat); m.layers.set(LAYER_SPRITES); group.add(m); return m;
  };
  plane(-40000, 40000, 17000, 70000, -6);                 // the sea, out past the end of the valley
  plane(-8300, 7300, 12500, 16400, 0);                    // the marsh pools
  group.userData.mats = [riverMat, flatMat];
  return group;
}
