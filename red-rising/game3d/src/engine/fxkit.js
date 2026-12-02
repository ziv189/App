// Small visual helpers shared by scenes: glow sprites, sparks and procedural fallback shapes.
import * as THREE from 'three';
import { toonGradient } from './renderer.js';

const GRAD = toonGradient(3);
let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); glowTex = new THREE.CanvasTexture(c); return glowTex;
}
// an additive glow billboard (not depth-writing, so it never hides things)
export function glow(color = 0xffcc66, size = 2, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const s = new THREE.Sprite(m); s.scale.setScalar(size); s.layers.set(1); return s;
}
export function toonMat(color, opts = {}) { return new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...opts }); }

// a burst of sparks that falls under gravity and fades (pooled)
export class Sparks {
  constructor(scene, n = 300, color = 0xffd27a) {
    this.n = n; this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.life = new Float32Array(n);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({ color, size: 0.18, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false; this.points.layers.set(1);
    scene.add(this.points); this.i = 0; this.g = 3.71;
    for (let k = 0; k < n; k++) this.pos[k * 3 + 1] = -9999;
  }
  burst(p, count = 20, speed = 4, up = 2) {
    for (let k = 0; k < count; k++) {
      const i = this.i = (this.i + 1) % this.n;
      this.pos.set([p.x, p.y, p.z], i * 3);
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
      this.vel.set([Math.cos(a) * s, up + Math.random() * speed, Math.sin(a) * s], i * 3);
      this.life[i] = 0.6 + Math.random() * 0.8;
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= this.g * dt;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
      if (this.life[i] <= 0) this.pos[i * 3 + 1] = -9999;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

// deterministic random
export function rng(seed = 1) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// cheap 2D/3D value noise for displacement
export function noise3(x, y, z) {
  const f = Math.floor, X = f(x), Y = f(y), Z = f(z), u = x - X, v = y - Y, w = z - Z;
  const h = (a, b, c) => { let n = a * 374761393 + b * 668265263 + c * 1274126177; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const s = t => t * t * (3 - 2 * t), su = s(u), sv = s(v), sw = s(w);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(X, Y, Z), h(X + 1, Y, Z), su), l(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), su), sv),
           l(l(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), su), l(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), su), sv), sw);
}
