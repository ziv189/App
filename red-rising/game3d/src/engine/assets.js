// Loading: JSON manifests, textures, Tripo environment models (meshopt GLB) and sprites.
// Every loader fails soft: a missing file returns null so scenes can fall back to simple shapes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { toonify } from './renderer.js';

const BASE = new URL('../../', import.meta.url);          // the game3d folder
export const url = p => new URL(p, BASE).href;

const gltfLoader = new GLTFLoader(); gltfLoader.setMeshoptDecoder(MeshoptDecoder);
const texLoader = new THREE.TextureLoader();
const cache = new Map();
let maxAniso = 4;
export function setAnisotropy(n) { maxAniso = n; }

export async function json(p, fallback = null) {
  try { const r = await fetch(url(p)); if (!r.ok) throw new Error(r.status); return await r.json(); }
  catch (e) { return fallback; }
}

export function texture(p, { repeat = null, srgb = true, wrap = true, nearest = false } = {}) {
  const key = 'tex:' + p + (repeat ? repeat.join(',') : '');
  if (cache.has(key)) return cache.get(key);
  const pr = new Promise(res => {
    texLoader.load(url(p), t => {
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (repeat) t.repeat.set(repeat[0], repeat[1]);
      t.anisotropy = maxAniso;
      if (nearest) t.minFilter = t.magFilter = THREE.NearestFilter;
      res(t);
    }, undefined, () => res(null));
  });
  cache.set(key, pr); return pr;
}

// ---- environment models -----------------------------------------------------------------------
let modelManifest = null;
export async function models() { if (!modelManifest) modelManifest = await json('assets/models/manifest.json', {}); return modelManifest; }

/**
 * Load a Tripo model by id and return a fresh copy, scaled so its largest dimension is `size`
 * metres (default: the manifest's real_size_m), centred on X/Z with its base at y = 0, and
 * turned to toon materials. `yaw` turns it (Tripo models face +X). Returns null if missing.
 */
export async function model(id, { size = null, yaw = 0, toon = true, tint = null, emissive = null, height = null } = {}) {
  const man = await models();
  const entry = man[id];
  if (!entry || !entry.file) return null;
  const key = 'glb:' + id;
  if (!cache.has(key)) cache.set(key, new Promise(res => gltfLoader.load(url('assets/models/' + entry.file.split('/').pop()), g => res(g), undefined, () => res(null))));
  const g = await cache.get(key);
  if (!g) return null;
  const src = g.scene;
  const obj = src.clone(true);
  if (toon) toonify(obj, { tint, emissive });
  const box = new THREE.Box3().setFromObject(obj);
  const sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const target = height ? height / sz.y : (size || entry.real_size_m || 1) / Math.max(sz.x, sz.y, sz.z);
  const wrap = new THREE.Group();
  obj.position.set(-c.x, -box.min.y, -c.z);
  const inner = new THREE.Group(); inner.add(obj); inner.scale.setScalar(target); inner.rotation.y = yaw;
  wrap.add(inner);
  wrap.userData.size = sz.clone().multiplyScalar(target);
  wrap.userData.id = id;
  return wrap;
}

// ---- sprites ------------------------------------------------------------------------------------
export async function spriteTexture(p) {
  const t = await texture(p, { wrap: false });
  if (t) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; }
  return t;
}

// Draw several sprite images into one atlas texture (for instanced crowds).
export async function atlas(paths, cell = 256) {
  const imgs = await Promise.all(paths.map(p => new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url(p); })));
  const ok = imgs.filter(Boolean);
  if (!ok.length) return null;
  const cols = Math.ceil(Math.sqrt(ok.length)), rows = Math.ceil(ok.length / cols);
  const cw = cell, ch = cell * 2;                                   // tall cells for standing figures
  const cv = document.createElement('canvas'); cv.width = cols * cw; cv.height = rows * ch;
  const g = cv.getContext('2d');
  const rects = [], aspects = [];
  ok.forEach((im, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    const s = Math.min(cw / im.width, ch / im.height);
    const w = im.width * s, h = im.height * s;
    const dx = x + (cw - w) / 2, dy = y + ch - h;                    // feet at the bottom of the cell
    g.drawImage(im, dx, dy, w, h);
    // uv rect (flipY: texture v=0 is the bottom of the canvas)
    rects.push(new THREE.Vector4(dx / cv.width, 1 - (dy + h) / cv.height, (dx + w) / cv.width, 1 - dy / cv.height));
    aspects.push(w / h);
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
  return { texture: tex, rects, aspects, count: ok.length };
}

/**
 * Many copies of one model in one draw call per mesh. `placements` is a list of
 * {x, y, z, yaw, s} (s multiplies the model's normalised size). Returns a Group, or null.
 */
export async function instanced(id, placements, opts = {}) {
  const proto = await model(id, opts);
  if (!proto) return null;
  proto.updateMatrixWorld(true);
  const group = new THREE.Group();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  proto.traverse(o => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);       // bake the normalising transform
    const im = new THREE.InstancedMesh(geo, o.material, placements.length);
    placements.forEach((p, i) => {
      q.setFromAxisAngle(up, p.yaw || 0);
      m4.compose(new THREE.Vector3(p.x, p.y || 0, p.z), q, new THREE.Vector3(p.s || 1, p.s || 1, p.s || 1));
      im.setMatrixAt(i, m4);
    });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
    group.add(im);
  });
  group.userData.size = proto.userData.size;
  return group;
}
