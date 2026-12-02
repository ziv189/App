// Renderer with a comic-book finish: toon-lit 3D, ink outlines from depth and normals,
// halftone dots in the shadows, a slight magenta/cyan misprint on edges, and paper grain.
import * as THREE from 'three';

const POST_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const POST_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tColor, tDepth, tNormal, tGrain;
uniform vec2 res;
uniform float near, far, time, inkStrength, halftone, misprint, grain, fade;
uniform vec3 inkColor, fadeColor;
uniform float heat;           // 0..1 heat shimmer
uniform float blurEdge;       // sweat blur at screen edges (0..1)
varying vec2 vUv;

float linDepth(vec2 uv) {
  float z = texture2D(tDepth, uv).x * 2.0 - 1.0;
  return (2.0 * near * far) / (far + near - z * (far - near));
}
vec3 nrm(vec2 uv) { return texture2D(tNormal, uv).xyz * 2.0 - 1.0; }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec2 uv = vUv;
  if (heat > 0.0) {
    float w = sin(uv.y * 90.0 + time * 7.0) * 0.5 + sin(uv.y * 37.0 - time * 5.3) * 0.5;
    uv.x += w * 0.0025 * heat;
  }
  vec2 px = 1.0 / res;
  float d = linDepth(uv);
  // depth edges: compare with neighbours, relative to distance so far edges don't vanish
  float dl = linDepth(uv - vec2(px.x, 0.0)), dr = linDepth(uv + vec2(px.x, 0.0));
  float du = linDepth(uv + vec2(0.0, px.y)), dd = linDepth(uv - vec2(0.0, px.y));
  float dEdge = (abs(dl - d) + abs(dr - d) + abs(du - d) + abs(dd - d)) / max(d, 0.001);
  dEdge = smoothstep(0.035, 0.09, dEdge);
  vec3 n = nrm(uv);
  vec3 nl = nrm(uv - vec2(px.x, 0.0)), nr = nrm(uv + vec2(px.x, 0.0)), nu = nrm(uv + vec2(0.0, px.y)), nd = nrm(uv - vec2(0.0, px.y));
  float nEdge = (distance(n, nl) + distance(n, nr) + distance(n, nu) + distance(n, nd));
  float hasN = step(0.01, length(texture2D(tNormal, uv).xyz));
  nEdge = smoothstep(0.55, 1.1, nEdge) * hasN;
  float edge = clamp(max(dEdge, nEdge), 0.0, 1.0) * inkStrength;
  edge *= 1.0 - smoothstep(far * 0.35, far * 0.9, d);   // thin out ink in the far distance

  // misprint: shift red and blue a touch where there are edges
  vec2 off = vec2(px.x * 1.6, px.y * 0.8) * misprint;
  vec3 col = texture2D(tColor, uv).rgb;
  float r = texture2D(tColor, uv + off).r, b = texture2D(tColor, uv - off).b;
  col = mix(col, vec3(r, col.g, b), clamp(edge * 1.5 + 0.15, 0.0, 1.0) * step(0.001, misprint));

  // halftone dots in the darker areas (screen-space, rotated grid)
  if (halftone > 0.0) {
    float L = luma(col);
    float s = 0.7071;
    vec2 p = mat2(s, -s, s, s) * (gl_FragCoord.xy / 4.5);
    vec2 cell = fract(p) - 0.5;
    float dark = smoothstep(0.55, 0.08, L);
    float rad = 0.5 * sqrt(dark);
    float dotv = 1.0 - smoothstep(rad - 0.08, rad + 0.08, length(cell));
    col *= 1.0 - dotv * 0.32 * halftone * dark;
  }

  // sweat blur at the screen edges (frysuit faceplate)
  if (blurEdge > 0.0) {
    float e = smoothstep(0.25, 0.75, length(vUv - 0.5) * 1.4) * blurEdge;
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      acc += texture2D(tColor, uv + vec2(cos(a), sin(a)) * px * 6.0 * e).rgb;
    }
    col = mix(col, acc / 8.0, e);
  }

  col = mix(col, inkColor, edge);
  // paper grain
  float g = texture2D(tGrain, gl_FragCoord.xy / 256.0).r - 0.5;
  col += g * grain;
  col = mix(col, fadeColor, fade);
  gl_FragColor = vec4(col, 1.0);
}`;

export const LAYER_SPRITES = 1;   // drawn into colour and depth, kept out of the normal pass

function makeGrain() {
  const s = 256, data = new Uint8Array(s * s * 4);
  for (let i = 0; i < s * s; i++) { const v = 110 + Math.random() * 36; data.set([v, v, v, 255], i * 4); }
  const t = new THREE.DataTexture(data, s, s); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

export function toonGradient(steps = 3) {
  const data = new Uint8Array(steps * 4);
  for (let i = 0; i < steps; i++) { const v = Math.round(255 * (0.35 + 0.65 * i / (steps - 1))); data.set([v, v, v, 255], i * 4); }
  const t = new THREE.DataTexture(data, steps, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}

export class ComicRenderer {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.pixelRatio = this.r.getPixelRatio();
    this.normalMat = new THREE.MeshNormalMaterial();
    this.post = new THREE.ShaderMaterial({
      vertexShader: POST_VERT, fragmentShader: POST_FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, tNormal: { value: null }, tGrain: { value: makeGrain() },
        res: { value: new THREE.Vector2(1, 1) }, near: { value: 0.1 }, far: { value: 1000 }, time: { value: 0 },
        inkStrength: { value: 1 }, halftone: { value: 1 }, misprint: { value: 1 }, grain: { value: 0.045 },
        inkColor: { value: new THREE.Color(0x15110e) }, fade: { value: 0 }, fadeColor: { value: new THREE.Color(0x000000) },
        heat: { value: 0 }, blurEdge: { value: 0 },
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post);
    this.quad.frustumCulled = false;
    this.postScene = new THREE.Scene(); this.postScene.add(this.quad);
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.size = new THREE.Vector2();
    this.resize();
  }
  get fx() { return this.post.uniforms; }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.r.setSize(w, h, false);
    this.r.domElement.style.width = w + 'px'; this.r.domElement.style.height = h + 'px';
    const pw = Math.floor(w * this.pixelRatio), ph = Math.floor(h * this.pixelRatio);
    this.size.set(pw, ph);
    this.rtColor?.dispose(); this.rtNormal?.dispose();
    const depth = new THREE.DepthTexture(pw, ph); depth.type = THREE.UnsignedIntType;
    this.rtColor = new THREE.WebGLRenderTarget(pw, ph, { depthTexture: depth, samples: 0, type: THREE.HalfFloatType });
    this.rtColor.texture.colorSpace = THREE.LinearSRGBColorSpace;
    this.rtNormal = new THREE.WebGLRenderTarget(pw, ph, { samples: 0 });
    this.fx.res.value.set(pw, ph);
  }
  render(scene, camera, t) {
    const r = this.r;
    // normals (environment only)
    const prevLayers = camera.layers.mask;
    camera.layers.set(0);
    const bg = scene.background, fog = scene.fog;
    scene.background = null; scene.fog = null; scene.overrideMaterial = this.normalMat;
    r.setRenderTarget(this.rtNormal); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, camera);
    scene.overrideMaterial = null; scene.background = bg; scene.fog = fog;
    camera.layers.mask = prevLayers; camera.layers.enable(LAYER_SPRITES);
    // colour + depth
    r.setRenderTarget(this.rtColor); r.setClearColor(0x000000, 1); r.clear(); r.render(scene, camera);
    // composite
    const u = this.fx;
    u.tColor.value = this.rtColor.texture; u.tDepth.value = this.rtColor.depthTexture; u.tNormal.value = this.rtNormal.texture;
    u.near.value = camera.near; u.far.value = camera.far; u.time.value = t;
    r.setRenderTarget(null); r.render(this.postScene, this.postCam);
  }
}

// Turn the materials of a loaded model into toon materials so it matches the hand-drawn art.
const GRAD = toonGradient(3);
export function toonify(root, { tint = null, emissive = null } = {}) {
  root.traverse(o => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const next = mats.map(m => {
      const t = new THREE.MeshToonMaterial({ map: m.map || null, color: m.color ? m.color.clone() : new THREE.Color(1, 1, 1), gradientMap: GRAD, transparent: m.transparent, alphaTest: m.alphaTest || 0, side: m.side });
      if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
      if (tint) t.color.multiply(new THREE.Color(tint));
      if (emissive) { t.emissive = new THREE.Color(emissive); }
      return t;
    });
    o.material = Array.isArray(o.material) ? next : next[0];
    o.castShadow = o.receiveShadow = false;
  });
  return root;
}
