// Light spills in every lens. A phone has a small one with finger grease on it, so the spill is wide and soft, and the sun
// lays a veil over everything near it. Nothing is cut off and nothing is added: a small part of all the light lands
// somewhere else. So a tree in front of the sun eats the veil away, and a skier in front of it gets red edges.
//
// The picture is made smaller five times and then put together again: nine small steps, the first with 1/16 of the pixels,
// instead of one large one. The first small picture also serves the blur of long ways (film.js): it leaves out the skier,
// and its fourth number says how much of every spot is not skier.

import { HalfFloatType, Node, NodeMaterial, NodeUpdateType, QuadMesh, RenderTarget, RendererUtils, Vector2 } from 'three/webgpu';
import { Fn, min, passTexture, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { isSkier } from './skiermark.js';

const SIZES = [4, 8, 16, 32, 64]; // how much smaller each picture is
/** How much of the light lands this far away: near (half a degree), then wider and wider. */
const SPILL = [0.34, 0.2, 0.17, 0.15, 0.14];
const MOST = 400; // the sun is the brightest thing there is

const quad = /*@__PURE__*/ new QuadMesh();
const size = /*@__PURE__*/ new Vector2();
let state;

class Glow extends Node {
  static get type() {
    return 'Glow';
  }

  constructor(light) {
    super('vec4');
    this.light = light;
    const target = (name) => {
      const t = new RenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType });
      t.texture.name = `Glow ${name}`;
      t.texture.generateMipmaps = false;
      return t;
    };
    this.down = SIZES.map((n) => target(`down ${n}`));
    this.up = SIZES.slice(0, -1).map((n) => target(`up ${n}`));
    this.steps = null;
    /** A quarter as wide and high, without the skier. */
    this.small = texture(this.down[0].texture);
    this.result = passTexture(this, this.up[0].texture);
    this.updateBeforeType = NodeUpdateType.FRAME;
  }

  updateBefore({ renderer }) {
    renderer.getDrawingBufferSize(size);
    const fit = (t, n) => t.setSize(Math.max(1, Math.ceil(size.width / n)), Math.max(1, Math.ceil(size.height / n)));
    SIZES.forEach((n, i) => {
      fit(this.down[i], n);
      if (this.up[i]) fit(this.up[i], n);
    });
    state = RendererUtils.resetRendererState(renderer, state);
    for (let i = 0; i < this.steps.length; i++) {
      const { to, material, texel, of } = this.steps[i];
      texel.value.set(1 / (of?.width ?? size.width), 1 / (of?.height ?? size.height));
      quad.material = material;
      quad.name = to.texture.name;
      renderer.setRenderTarget(to);
      quad.render(renderer);
    }
    RendererUtils.restoreRendererState(renderer, state);
  }

  setup() {
    if (this.steps) return this.result;
    const step = (to, of, make) => {
      const texel = uniform(new Vector2(1, 1));
      const material = new NodeMaterial();
      material.fragmentNode = Fn(() => make(texel))();
      material.name = to.texture.name;
      return { to, of, material, texel };
    };
    const at = uv();
    /** The middle of 4 by 4 pixels, read in four looks. */
    const box = (t, d, k) => t.sample(at.add(d.mul(vec2(-k, -k)))).rgb.add(t.sample(at.add(d.mul(vec2(k, -k)))).rgb)
      .add(t.sample(at.add(d.mul(vec2(-k, k)))).rgb).add(t.sample(at.add(d.mul(vec2(k, k)))).rgb).mul(0.25);
    /** A little wider than a pixel, so that the squares of the small picture don't show. */
    const tent = (t, d) => t.sample(at).rgb.mul(4)
      .add(box(t, d, 1).mul(4)).add(t.sample(at.add(d.mul(vec2(1, 0)))).rgb.mul(2)).add(t.sample(at.sub(d.mul(vec2(1, 0)))).rgb.mul(2))
      .add(t.sample(at.add(d.mul(vec2(0, 1)))).rgb.mul(2)).add(t.sample(at.sub(d.mul(vec2(0, 1)))).rgb.mul(2)).div(16);

    /** Without the skier, and how much of it that is. */
    const clear = (x, y, d) => {
      const c = this.light.sample(at.add(d.mul(vec2(x, y)))).toVar();
      const k = isSkier(c.a).select(0, 1);
      return vec4(min(c.rgb, vec3(MOST)).mul(k), k);
    };

    const steps = [];
    steps.push(step(this.down[0], null, (d) => clear(-1, -1, d).add(clear(1, -1, d)).add(clear(-1, 1, d)).add(clear(1, 1, d)).mul(0.25)));
    for (let i = 1; i < this.down.length; i++) {
      const t = texture(this.down[i - 1].texture);
      steps.push(step(this.down[i], this.down[i - 1], (d) => vec4(box(t, d, 1).add(box(t, d, 0.5)).mul(0.5), 1)));
    }
    for (let i = this.up.length - 1; i >= 0; i--) {
      const wide = i === this.up.length - 1 ? this.down[i + 1] : this.up[i + 1];
      const own = texture(this.down[i].texture);
      const k = i === this.up.length - 1 ? SPILL[i + 1] : 1;
      steps.push(step(this.up[i], wide, (d) => vec4(tent(texture(wide.texture), d).mul(k).add(own.sample(at).rgb.mul(SPILL[i])), 1)));
    }
    this.steps = steps;
    return this.result;
  }

  dispose() {
    super.dispose();
    for (const t of [...this.down, ...this.up]) t.dispose();
    for (const s of this.steps ?? []) s.material.dispose();
  }
}

/** All the light that lands beside its place, as a small soft picture: { result, small }. */
export const spill = (light) => new Glow(light);
