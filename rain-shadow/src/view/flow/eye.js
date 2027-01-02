// The eye behind the goggles: a few hundred fine threads around a pupil, and light that crawls through them in jagged lines.
//
// The threads stand still, whatever the pupil does: it only covers and uncovers them. So they are drawn once, behind the
// opening photo, on a picture that is laid out like a fan: the angle goes across, and the distance from the middle goes down. Then
// the eye, the way out of it and the edge of the picture in flow (frame.js) are one look each.

import * as THREE from 'three/webgpu';
import { Fn, If, Loop, abs, atan, cos, exp, float, floor, fract, int, length, mix, round, saturate, sin, smoothstep, step, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { chance, hills, ring } from './dots.js';

export const COLD = vec3(0.05, 0.3, 1); // the first color of flow
export const EDGE = vec3(0.35, 0.85, 1); // where it is brightest
export const EMBER = vec3(1, 0.42, 0.07); // and the second, from the third level on
/** Every color of the fourth, one after the other and back to the first, `k` from 0 to 1. None is much lighter than another. */
export const rainbow = (k) => cos(vec3(0, 0.36, 0.67).add(k).mul(Math.PI * 2)).mul(vec3(0.5, 0.42, 0.55)).add(0.55);
export const BLACK = 0.0008;
const TURN = Math.PI * 2;

const WIDE = 4096;
const HIGH = 512;
/** How many threads go around in each layer, how wide they are, how bright, and how much they wander. */
const LAYERS = [[71, 0.13, 1, 3.6], [97, 0.12, 0.95, 4.4], [139, 0.13, 0.8, 5.6], [57, 0.075, 1, 3.2], [191, 0.14, 0.6, 6.4], [113, 0.07, 0.9, 4.8]];
/** Jagged light: where on the circle its middle is, how far from the pupil, how long it gets, and when it starts. */
const ARCS = [[0.02, 0.5, 0.17, 0], [0.6, 0.43, 0.13, 0.12], [0.27, 0.36, 0.1, 0.3], [0.86, 0.57, 0.1, 0.42], [0.45, 0.33, 0.06, 0.5]];
const KNOTS = 150;

const drawn = Fn(() => {
  const a = uv().x.toVar();
  const r = uv().y.toVar();
  const around = vec2(cos(a.mul(TURN)), sin(a.mul(TURN))).toVar();
  const best = float(0).toVar();
  const cover = float(0).toVar();
  // Threads grow in tufts, and no two sides of an eye get the same light.
  const tuft = ring(a.mul(11), r.mul(4), 11).x.mul(0.65).add(ring(a.mul(29), r.mul(3).add(9), 29).y.mul(0.35)).toVar();
  LAYERS.forEach(([n, wide, strong, wanders], L) => {
    const slow = ring(a.mul(5 + L), r.mul(5).add(40 * L), 5 + L).x.sub(0.5).mul(wanders);
    const fast = ring(a.mul(17 + 2 * L), r.mul(13).add(90 * L), 17 + 2 * L).y.sub(0.5).mul(wanders * 0.27);
    const fine = ring(a.mul(41), r.mul(30).add(33 * L), 41).z.sub(0.5).mul(wanders * 0.07);
    const u = a.mul(n).add(slow.add(fast).add(fine).mul(r.mul(1.5).add(0.25))).toVar();
    const i = floor(u).mod(n).toVar();
    const mine = chance(i.add(50 * L)).toVar();
    const far = abs(fract(u).sub(0.5));
    const soft = smoothstep(0.4, 0.75, r).mul(1.6).add(1); // further out they lie a little out of focus
    const w = r.mul(0.9).add(0.55).mul(wide).mul(mine.w.mul(0.7).add(0.6)).mul(soft).toVar();
    const along = ring(a.mul(61), r.mul(26).add(17 * L), 61).w.mul(0.75).add(0.45); // thicker here, thinner there
    const ends = mine.z.mul(0.3).add(0.42).toVar();
    const thread = smoothstep(w, w.mul(0.2), far).mul(strong).mul(mine.x.mul(0.7).add(0.3)).mul(along).mul(smoothstep(ends, ends.sub(0.14), r)).div(soft.mul(0.5).add(0.5)).toVar();
    If(thread.greaterThan(best), () => {
      best.assign(thread);
      cover.assign(mine.y.mul(mine.y));
    });
  });
  best.mulAssign(tuft.mul(1.3).add(0.25));

  // Straight pieces between the knots, not smooth ones. That is what makes it lightning.
  const light = float(0).toVar();
  const order = float(1).toVar();
  ARCS.forEach(([middle, r0, , ], k) => {
    const u = a.mul(KNOTS).add(hills(around.mul(6).add(13 * k)).x.mul(3)).toVar();
    const z = mix(chance(floor(u).add(31 * k)).x, chance(floor(u).add(1 + 31 * k)).x, fract(u)).sub(0.5);
    const at = z.mul(0.062).add(hills(around.mul(2.5).add(5 * k)).y.sub(0.5).mul(0.075)).add(hills(around.mul(9).add(3 * k)).z.sub(0.5).mul(0.03)).add(r0);
    const bead = chance(round(u).add(9 + k)).y.pow(3).mul(1.3).add(0.5);
    const line = exp(r.sub(at).div(bead.mul(0.0032)).pow(2).negate()).add(exp(r.sub(at).div(0.018).pow(2).negate()).mul(0.2));
    const away = abs(fract(a.sub(middle).add(0.5)).sub(0.5)).toVar(); // from its middle, as a share of the circle
    const seen = line.mul(step(away, ARCS[k][2])).toVar();
    If(seen.greaterThan(light), () => {
      light.assign(seen);
      order.assign(away.div(ARCS[k][2]).mul(1 - ARCS[k][3]).add(ARCS[k][3]));
    });
  });
  return vec4(saturate(best), cover, saturate(light), order);
});

/** The fan. `draw()` fills it, once. */
export function makeFan(renderer) {
  const target = new THREE.RenderTarget(WIDE, HIGH, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat });
  const t = target.texture;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.generateMipmaps = false;
  const material = new THREE.NodeMaterial();
  material.fragmentNode = drawn();
  const quad = new THREE.QuadMesh(material);
  return {
    texture: t,
    draw() {
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      quad.render(renderer);
      renderer.setRenderTarget(was);
      material.dispose();
    },
  };
}

/** One look at the fan. `p` is a place in the picture, whose height is 1. */
export const look = (fan, p) => {
  const a = fract(atan(p.y, p.x).div(TURN));
  return texture(fan, vec2(a, length(p))).level(0);
};

/**
 * The eye. `pupil` is its radius, `awake` how far the light has crawled, 0 to 1, `zoom` how far we have fallen in, and `blur` how much
 * that smears everything away from the middle. Answers the light, and how much of it covers what lies behind: the pupil is a hole.
 */
export const eye = (fan, at, { pupil, awake, zoom, blur }) => Fn(() => {
  const p = at.toVar();
  const sum = vec3(0).toVar();
  const LOOKS = 8;
  const many = blur.greaterThan(0.001).select(float(LOOKS), float(1)).toVar();
  const spread = blur.mul(chance(p.x.mul(911).add(p.y.mul(3571)).abs().mul(10)).x.mul(0.5).add(0.5)).toVar();
  Loop({ start: int(0), end: int(many), type: 'int', condition: '<' }, ({ i }) => {
    const q = p.div(zoom.mul(float(i).div(LOOKS).mul(spread).add(1))).toVar();
    const r = length(q).toVar();
    const t = look(fan, q).toVar();
    const from = pupil.sub(0.02).add(t.y.mul(0.1)).toVar();
    const thread = t.x.mul(smoothstep(from, from.add(0.05), r));
    const body = smoothstep(0.78, 0.25, r).mul(0.085);
    sum.addAssign(vec3(0.93, 0.97, 1.05).mul(thread.mul(0.85).add(body)));
    const lit = t.z.mul(step(t.w, awake)).mul(smoothstep(t.w, t.w.add(0.05), awake)).mul(smoothstep(0.02, 0.04, awake));
    sum.addAssign(EDGE.mul(0.55).add(0.45).mul(lit).mul(1.1));
  });
  const r = length(p.div(zoom)).toVar();
  // The shadow of the lid comes from the upper left, and two dull lamps are mirrored in the wet eye.
  const lid = saturate(p.y.mul(0.8).sub(p.x.mul(0.35)).mul(-0.9).add(0.55)).mul(0.6).add(0.4);
  const lamp = exp(p.x.sub(0.42).pow(2).div(0.022).add(p.y.sub(0.1).pow(2).div(0.09)).negate()).mul(0.06)
    .add(exp(p.x.add(0.5).mul(0.8).add(p.y.add(0.28).mul(0.6)).pow(2).div(0.004).add(p.x.add(0.5).mul(0.6).sub(p.y.add(0.28).mul(0.8)).pow(2).div(0.05)).negate()).mul(0.04));
  const hole = smoothstep(pupil.sub(0.012), pupil.add(0.012), r).toVar();
  const c = sum.div(many).mul(lid).mul(hole).add(lamp.div(zoom));
  return vec4(c.add(BLACK), hole);
})();
