// Two shadow maps for one sun. The first belongs to the skier alone and is fine enough for the edge of a ski: 4 mm. The
// second holds what stands around: trees, poles, the edge of the kicker, 2 cm. Everything further away than about 25 m
// toward the sun was worked out in Blender (light.js), and the two never count the same shadow twice.
//
// The sun is half a degree wide. So a shadow is sharp where it starts and gets softer the further it falls.

import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, cos, dot, float, interleavedGradientNoise, ivec2, max, mix, screenCoordinate, shadow, sin, smoothstep, textureLoad, texture,
  uniform, vec2, vec3,
} from 'three/tsl';
import { TO_SUN } from './light.js';

const WIDTH = 0.0047 * 1.5; // how fast an edge gets softer. The air at this hour makes the sun a little wider than it is
const SKIER = { wide: 2.6, high: 2.6, pixels: 1024, before: 4, behind: 120, layer: 1 };
const AROUND = { wide: 24, high: 14, pixels: 2048, before: 62, behind: 46, layer: 2 };
const LOOKS = 7;
const CLOSE = 25; // meters: what stands closer than that is left out of the baked light (art/light.py)

const toSun = TO_SUN.clone().normalize();
const right = new THREE.Vector3(0, 1, 0).cross(toSun).normalize();
const upright = new THREE.Vector3().copy(toSun).cross(right);

/** Only the places of a light and its target are needed to draw a shadow map. */
class Spot extends THREE.Object3D {
  constructor({ wide, high, pixels, before, behind, layer }) {
    super();
    this.target = new THREE.Object3D();
    this.castShadow = true;
    const s = (this.shadow = new THREE.DirectionalLight().shadow);
    s.mapSize.set(pixels, Math.round((pixels * high) / wide));
    Object.assign(s.camera, { left: -wide, right: wide, bottom: -high, top: high, near: 0, far: before + behind });
    s.camera.updateProjectionMatrix();
    s.camera.layers.set(layer);
    this.before = before;
    this.texel = (2 * wide) / pixels;
    s.bias = (-0.5 * this.texel) / (before + behind);
    s.normalBias = this.texel;
  }

  /** Move with the skier, a whole texel at a time so edges don't crawl. */
  follow(p) {
    const a = Math.round(p.dot(right) / this.texel) * this.texel;
    const b = Math.round(p.dot(upright) / this.texel) * this.texel;
    const c = Math.round(p.dot(toSun));
    this.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(upright, b).addScaledVector(toSun, c);
    this.position.copy(this.target.position).addScaledVector(toSun, this.before);
    this.updateMatrixWorld();
    this.target.updateMatrixWorld();
  }
}

/** `n` spots spread evenly over a disc, turned differently at every pixel, so that few looks don't show as steps. */
const spread = (n, shift = 0) => {
  const a = interleavedGradientNoise(screenCoordinate.xy.add(shift)).mul(Math.PI * 2).toVar();
  const c = cos(a).toVar();
  const s = sin(a).toVar();
  return Array.from({ length: n }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / n);
    const x = Math.cos(i * 2.39996) * r;
    const y = Math.sin(i * 2.39996) * r;
    return vec2(c.mul(x).sub(s.mul(y)), s.mul(x).add(c.mul(y)));
  });
};
/** Reads a shadow map with an edge that is `radius` (in parts of the map) soft. */
const read = (depthTexture, coord, radius) =>
  spread(LOOKS).reduce((sum, o) => sum.add(texture(depthTexture, coord.xy.add(o.mul(radius))).compare(coord.z)), float(0)).div(LOOKS);
const inside = (coord, from) => {
  const e = abs(coord.xy.sub(0.5));
  return smoothstep(0.5, from, max(e.x, e.y));
};

export class Shadows extends THREE.ShadowBaseNode {
  static get type() {
    return 'Shadows';
  }

  constructor(light) {
    super(light);
    this.skier = new Spot(SKIER);
    this.around = new Spot(AROUND);
    this.middle = uniform(new THREE.Vector3());
    this.every = 1; // the second map is drawn anew in every picture, every second one, and so on
    this.old = 0; // how many pictures old it is

    // You stand at the same depth of your own map all the time, so how far your shadow has fallen is known.
    const own = vec2(1 / (2 * SKIER.wide), 1 / (2 * SKIER.high));
    this.skier.shadow.filterNode = Fn(({ depthTexture, shadowCoord }) => {
      const fallen = shadowCoord.z.oneMinus().mul(SKIER.before + SKIER.behind).sub(SKIER.before);
      return mix(float(1), read(depthTexture, shadowCoord, own.mul(max(fallen, 0).mul(WIDTH).add(0.003))), inside(shadowCoord, 0.46));
    });
    const wide = vec2(1 / (2 * AROUND.wide), 1 / (2 * AROUND.high));
    const depth = AROUND.before + AROUND.behind;
    const { x: across, y: down } = this.around.shadow.mapSize;
    this.around.shadow.filterNode = Fn(({ depthTexture, shadowCoord }) => {
      // First a few looks at what stands in the way, and how far off it is.
      const far = float(0).toVar();
      const hits = float(0).toVar();
      for (const o of spread(4, 17.3)) {
        const at = shadowCoord.xy.add(o.mul(wide.mul(0.14)));
        const z = textureLoad(depthTexture, ivec2(at.mul(vec2(across, down)).clamp(vec2(0), vec2(across - 1, down - 1)))).x;
        const hit = z.greaterThan(shadowCoord.z).select(1, 0);
        far.addAssign(z.sub(shadowCoord.z).mul(hit));
        hits.addAssign(hit);
      }
      const lit = float(1).toVar();
      If(hits.greaterThan(0), () => {
        lit.assign(read(depthTexture, shadowCoord, wide.mul(far.div(hits).mul(depth * WIDTH).add(0.014))));
      });
      return mix(float(1), lit, inside(shadowCoord, 0.4));
    });
    this.maps = [shadow(this.skier, this.skier.shadow), shadow(this.around, this.around.shadow)];
    // Whoever stops the shadow of the sun (the speed test does) stops both maps.
    const both = [this.skier.shadow, this.around.shadow];
    Object.defineProperty(light.shadow, 'autoUpdate', { get: () => both[0].autoUpdate, set: (on) => both.forEach((s) => (s.autoUpdate = on)) });
  }

  /**
   * How much a place relies on the second map: 1 near the skier, 0 where only the baked light knows. Toward the sun it ends
   * early, because whatever throws a shadow there stands still further ahead and has to be in the map as well.
   */
  counts(p) {
    const o = p.sub(this.middle);
    const e = max(abs(dot(o, vec3(right))).div(2 * AROUND.wide), abs(dot(o, vec3(upright))).div(2 * AROUND.high));
    const ahead = dot(o, vec3(toSun));
    const front = smoothstep(AROUND.before - CLOSE, AROUND.before - CLOSE - 8, ahead);
    return smoothstep(0.5, 0.4, e).mul(front).mul(smoothstep(-AROUND.behind, 6 - AROUND.behind, ahead));
  }

  /** `p` is where the skier is. */
  follow(p) {
    this.skier.follow(p);
    // What stands around hardly moves. Its map can be a picture or two old without anybody seeing it.
    this.old = (this.old + 1) % this.every;
    this.around.shadow.autoUpdate = this.old === 0;
    if (this.old > 0) return;
    this.around.follow(p);
    this.middle.value.copy(this.around.target.position);
  }

  /** Who throws a shadow into which map: everything below `own` into the first, all others into the second. */
  sort(scene, own) {
    scene.traverse((o) => o.castShadow && o.isMesh && o.layers.enable(AROUND.layer));
    own.traverse((o) => {
      o.layers.disable(AROUND.layer);
      o.layers.enable(SKIER.layer);
    });
  }

  setup(builder) {
    return Fn(() => {
      this.setupShadowPosition(builder);
      return this.maps[0].mul(this.maps[1]);
    })();
  }
}
