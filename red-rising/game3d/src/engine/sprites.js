// Hand-drawn characters standing in the 3D world. Every sprite is a screen-aligned quad anchored at
// the feet, so it is never cut by the ground behind it. Sprites live on their own render layer and
// skip the normal pass; the ink outline around them comes from the depth edge.
import * as THREE from 'three';
import { spriteTexture, texture, url } from './assets.js';
import { LAYER_SPRITES } from './renderer.js';

const blobTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t;
})();

export function blobShadow(radius = 0.45) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1; m.layers.set(LAYER_SPRITES);
  return m;
}

/**
 * A character made of separate pose images.
 * poses: { name: 'assets/chars/xyz.webp', ... }  height: metres from feet to the top of the head.
 */
export class SpriteActor {
  constructor({ poses = {}, height = 1.75, shadow = true, tint = null } = {}) {
    this.group = new THREE.Group();
    this.height = height; this.posePaths = poses; this.tex = {}; this.pose = null;
    this.mat = new THREE.SpriteMaterial({ map: null, alphaTest: 0.45, transparent: false, depthWrite: true, color: tint || 0xffffff, fog: true });
    this.sprite = new THREE.Sprite(this.mat); this.sprite.center.set(0.5, 0); this.sprite.layers.set(LAYER_SPRITES);
    this.group.add(this.sprite);
    if (shadow) { this.shadow = blobShadow(height * 0.24); this.shadow.position.y = 0.03; this.group.add(this.shadow); }
    this.flip = false; this.bob = 0; this.scaleMul = 1; this.lean = 0;
    this.walk = null;   // {frames: [pose, pose], rate}
    this.t = 0;
  }
  async load() {
    await Promise.all(Object.entries(this.posePaths).map(async ([k, p]) => { this.tex[k] = await spriteTexture(p); }));
    const first = Object.keys(this.tex)[0]; if (first) this.setPose(first);
    return this;
  }
  get position() { return this.group.position; }
  setPose(name) {
    const t = this.tex[name]; if (!t || this.pose === name) return;
    this.pose = name; this.mat.map = t; this.mat.needsUpdate = true; this._size();
  }
  _size() {
    const t = this.mat.map; if (!t || !t.image) return;
    const a = t.image.width / t.image.height, h = this.height * this.scaleMul;
    this.sprite.scale.set(a * h * (this.flip ? -1 : 1), h, 1);
  }
  setFlip(f) { if (f !== this.flip) { this.flip = f; this._size(); } }
  setHeight(h) { this.height = h; this._size(); }
  setVisible(v) { this.group.visible = v; }
  // a simple walk: alternate two poses and bob
  startWalk(frames, rate = 4) { this.walk = { frames, rate }; }
  stopWalk(pose) { this.walk = null; if (pose) this.setPose(pose); this.sprite.position.y = 0; }
  update(dt) {
    this.t += dt;
    if (this.walk) {
      const f = this.walk.frames[Math.floor(this.t * this.walk.rate) % this.walk.frames.length];
      this.setPose(f);
      this.sprite.position.y = Math.abs(Math.sin(this.t * this.walk.rate * Math.PI)) * 0.04 * this.height;
    }
    this.sprite.material.rotation = this.lean;
  }
  dispose() { this.mat.dispose(); }
}

/**
 * The player from the 2D game: an atlas of 3/4-view frames (player.webp, 6 columns of 280x230 cells,
 * feet at 140,214), drawn for the same high camera the valley uses.
 */
export class AtlasActor {
  constructor({ path, meta, height = 1.85 } = {}) {
    this.group = new THREE.Group(); this.meta = meta; this.path = path; this.height = height;
    this.mat = new THREE.SpriteMaterial({ map: null, alphaTest: 0.45, transparent: false, fog: true });
    this.sprite = new THREE.Sprite(this.mat); this.sprite.layers.set(LAYER_SPRITES); this.group.add(this.sprite);
    this.shadow = blobShadow(0.5); this.shadow.position.y = 0.04; this.group.add(this.shadow);
    this.anim = 'idle_down'; this.frame = 0; this.t = 0; this.flip = false; this.speed = 1;
  }
  async load() {
    const t = await texture(this.path, { wrap: false });
    if (!t) return this;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(1, 1);
    this.tex = t; this.mat.map = t;
    const [cw, ch] = this.meta.cell, cols = this.meta.cols;
    this.W = t.image.width; this.H = t.image.height; this.cw = cw; this.ch = ch; this.cols = cols;
    t.repeat.set(cw / this.W, ch / this.H);
    // the figure's height inside a cell is about 200 px of 230; scale so the body is `height` metres
    const pxPerM = 200 / this.height;
    this.sprite.scale.set(cw / pxPerM, ch / pxPerM, 1);
    this.sprite.center.set(this.meta.foot[0] / cw, 1 - this.meta.foot[1] / ch);
    this.setFrame(this.meta.anims.idle_down[0]);
    return this;
  }
  get position() { return this.group.position; }
  setFrame(i) {
    if (!this.tex) return;
    const col = i % this.cols, row = Math.floor(i / this.cols);
    this.tex.offset.set(col * this.cw / this.W, 1 - (row + 1) * this.ch / this.H);
  }
  play(anim, rate = 10) { if (this.anim !== anim) { this.anim = anim; this.t = 0; } this.rate = rate; }
  setFlip(f) { if (f !== this.flip) { this.flip = f; this.sprite.scale.x = Math.abs(this.sprite.scale.x) * (f ? -1 : 1); this.sprite.center.x = f ? 1 - this.meta.foot[0] / this.cw : this.meta.foot[0] / this.cw; } }
  update(dt) {
    this.t += dt * (this.rate || 10);
    const frames = this.meta.anims[this.anim] || this.meta.anims.idle_down;
    this.setFrame(frames[Math.floor(this.t) % frames.length]);
  }
}

/**
 * Many standing figures in one draw call: an instanced, screen-aligned quad per person, each picking
 * one image from an atlas. Used for the 1,200 students and the crowd at the gallows.
 */
export class Crowd {
  constructor(atlas, count) {
    this.atlas = atlas; this.count = count;
    const geo = new THREE.PlaneGeometry(1, 1);
    this.frame = new Float32Array(count); this.tint = new Float32Array(count * 3).fill(1);
    geo.setAttribute('aFrame', new THREE.InstancedBufferAttribute(this.frame, 1));
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(this.tint, 3));
    const rects = atlas.rects.slice(0, 16); while (rects.length < 16) rects.push(new THREE.Vector4());
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: atlas.texture }, rects: { value: rects }, time: { value: 0 }, sway: { value: 0.015 } }]),
      vertexShader: /* glsl */`
        attribute float aFrame; attribute vec3 aTint;
        uniform vec4 rects[16]; uniform float time, sway;
        varying vec2 vUv; varying vec3 vTint;
        #include <fog_pars_vertex>
        void main() {
          vec4 r = rects[int(aFrame + 0.5)];
          vUv = mix(r.xy, r.zw, uv);
          vTint = aTint;
          vec3 anchor = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
          vec4 mvPosition = modelViewMatrix * vec4(anchor, 1.0);
          float ph = anchor.x * 1.7 + anchor.z * 2.3;
          float s = sin(time * 1.3 + ph) * sway * (position.y + 0.5);
          mvPosition.xy += vec2((position.x + s) * sx, (position.y + 0.5) * sy);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D map; varying vec2 vUv; varying vec3 vTint;
        #include <fog_pars_fragment>
        void main() {
          vec4 c = texture2D(map, vUv);
          if (c.a < 0.45) discard;
          gl_FragColor = vec4(c.rgb * vTint, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
      fog: true,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, count);
    this.mesh.layers.set(LAYER_SPRITES); this.mesh.frustumCulled = false;
    this.m4 = new THREE.Matrix4();
  }
  // set person i: position (feet), height in metres, atlas frame, tint
  set(i, pos, height, frame, tint = 1) {
    const a = this.atlas.aspects[frame] || 0.35;
    this.m4.makeScale(height * a, height, 1); this.m4.setPosition(pos);
    this.mesh.setMatrixAt(i, this.m4);
    this.frame[i] = frame; this.tint[i * 3] = this.tint[i * 3 + 1] = this.tint[i * 3 + 2] = tint;
  }
  commit() { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.geometry.attributes.aFrame.needsUpdate = true; this.mesh.geometry.attributes.aTint.needsUpdate = true; }
  update(t) { this.mat.uniforms.time.value = t; }
}
