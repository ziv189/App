// A real lens for what is drawn inside the body: sharp at one distance only, large soft spots for what is nearer, streaks for what rushes
// by, and light that spills over where it is very bright.
//
// The shot is drawn into the picture that the mountain is drawn in otherwise. Its color is light, and its fourth number is one divided by
// the distance, because that is what blur grows with. Then three small pictures, always of the same size: everything half as fine, what lies
// in front of the sharp distance, and what lies behind it. The last step to the screen puts them over each other.

import * as THREE from 'three/webgpu';
import {
  cos, float, Fn, If, int, interleavedGradientNoise, length, Loop, max, min, mix, screenCoordinate, screenUV, sin,
  smoothstep, sqrt, texture, uniform, vec2, vec3, vec4,
} from 'three/tsl';

const WIDE = 768;
const HIGH = 432;
const FRONT = 44; // looks around every spot, for what is in front
const BACK = 28; // and for what is behind
const GLOW = 14;
const SPILLS = 0.5; // how much light spills over
const MOST = 0.085; // how large a spot may get, in heights of the picture
const LONGEST = 0.13; // and a streak
const GOLDEN = 2.39996;

/** `room` is the picture to work in: { target, used }. */
export function makeLens(renderer, room) {
  const set = {
    focus: uniform(1 / 3), // one divided by the sharp distance
    wide: uniform(0.03), // how far the lens is open
    rush: uniform(0), // how far we get while the shutter is open
    aspect: uniform(1.6),
  };
  const small = (w, h) => {
    const t = new THREE.RenderTarget(w, h, { depthBuffer: false, type: THREE.HalfFloatType, format: THREE.RGBAFormat });
    t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
    t.texture.generateMipmaps = false;
    return t;
  };
  const half = small(WIDE, HIGH);
  const front = small(WIDE / 2, HIGH / 2);
  const calm = small(WIDE / 2, HIGH / 2);
  const back = small(WIDE, HIGH);

  const quad = (fragment) => {
    const m = new THREE.NodeMaterial();
    m.fragmentNode = fragment;
    m.depthTest = m.depthWrite = false;
    return new THREE.QuadMesh(m);
  };
  /** From heights of the picture to parts of it. */
  const part = (v) => vec2(v.x.div(set.aspect), v.y);
  const spot = () => screenUV.sub(0.5).mul(vec2(set.aspect, 1));
  /** How large a spot gets, in heights of the picture. Above zero: it lies in front. */
  const blur = (near) => near.sub(set.focus).mul(set.wide);

  /** Sixteen neighbors, sixteen different turns, and every square of four by four has all of them. So their mean is smooth. */
  const turned = Fn(() => {
    const x = screenCoordinate.x.floor().toVar();
    const y = screenCoordinate.y.floor().toVar();
    const bit = (v, n) => v.div(n).floor().mod(2);
    const a = bit(x, 1).add(bit(y, 1)).mod(2).mul(8).add(bit(y, 1).mul(4)).add(bit(x, 2).add(bit(y, 2)).mod(2).mul(2)).add(bit(y, 2));
    return a.add(0.5).div(16);
  });
  const halve = quad(Fn(() => {
    const d = vec2(1 / WIDE, 1 / HIGH).mul(0.25);
    const sum = vec3(0).toVar();
    const near = float(0).toVar();
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const c = texture(room.target.texture, screenUV.add(d.mul(vec2(x, y)))).level(0).toVar();
      sum.addAssign(min(c.rgb, 12));
      near.assign(max(near, c.a));
    }
    return vec4(sum.mul(0.25), near);
  })());

  // Everything in front spreads over what is beside it. So every spot asks around who reaches it.
  const spread = quad(Fn(() => {
    const p = spot().toVar();
    const far = length(p).toVar();
    const out = p.div(max(far, 1e-4)).toVar();
    const side = vec2(out.y.negate(), out.x).toVar();
    const reach = min(far.mul(set.rush).mul(3), LONGEST).toVar(); // the longest streak there can be here
    const turn = turned().mul(6.2832).toVar();
    const sum = vec4(0).toVar();
    Loop({ start: int(0), end: int(FRONT), type: 'int', condition: '<' }, ({ i }) => {
      const r = sqrt(float(i).add(0.5).div(FRONT)).toVar();
      const a = turn.add(float(i).mul(GOLDEN)).toVar();
      const along = cos(a).mul(r).mul(reach.add(MOST)).toVar();
      const across = sin(a).mul(r).mul(MOST).toVar();
      const c = texture(half.texture, screenUV.add(part(out.mul(along).add(side.mul(across))))).level(0).toVar();
      const size = min(blur(c.a), MOST).toVar();
      If(size.greaterThan(0.004), () => {
        const long = min(far.mul(set.rush).mul(c.a), LONGEST).add(size).toVar();
        const e = along.div(long).pow(2).add(across.div(size).pow(2));
        sum.addAssign(vec4(c.rgb, 1).mul(smoothstep(1.25, 0.75, e).mul(smoothstep(0.004, 0.009, size)).div(size.mul(long))));
      });
    });
    sum.mulAssign(reach.add(MOST).mul(MOST / FRONT));
    return sum.div(max(sum.a, 1));
  })());

  const calmed = quad(Fn(() => {
    const sum = vec4(0).toVar();
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) sum.addAssign(texture(front.texture, screenUV.add(vec2((2 * x + 1) / WIDE, (2 * y + 1) / HIGH))).level(0));
    return sum.mul(0.25);
  })());

  // Behind: every spot is as soft as it is far from the sharp distance, and nothing of what stands in front gets in.
  const soften = quad(Fn(() => {
    const p = spot().toVar();
    const here = texture(half.texture, screenUV).level(0).toVar();
    const hides = smoothstep(0.006, 0.012, blur(here.a)).toVar(); // something in front is here: then whatever can be seen beside it will do
    const size = min(blur(here.a).abs(), MOST).toVar();
    const streak = p.mul(min(set.rush.mul(min(here.a, set.focus.mul(2))), 0.25)).toVar();
    If(hides.greaterThan(0), () => { // as far as the one in front may spread
      size.assign(mix(size, MOST, hides));
      streak.assign(mix(streak, p.div(max(length(p), 1e-4)).mul(min(length(p).mul(set.rush).mul(here.a), LONGEST)).mul(2), hides));
    });
    const turn = turned().toVar();
    const sum = vec4(here.rgb, 1).mul(hides.oneMinus().mul(0.999).add(0.001)).toVar();
    Loop({ start: int(0), end: int(BACK), type: 'int', condition: '<' }, ({ i }) => {
      const a = turn.mul(6.2832).add(float(i).mul(GOLDEN)).toVar();
      const r = size.mul(sqrt(float(i).add(0.5).div(BACK))).toVar();
      const at = vec2(cos(a), sin(a)).mul(r).add(streak.mul(turn.add(float(i).mul(0.618034)).fract().sub(0.5))).toVar();
      const c = texture(half.texture, screenUV.add(part(at))).level(0).toVar();
      const its = blur(c.a).toVar();
      sum.addAssign(vec4(c.rgb, 1).mul(smoothstep(0.012, 0.006, its).mul(max(smoothstep(-0.006, 0.003, its.abs().sub(r)), hides)).add(0.002)));
    });
    return vec4(sum.rgb.div(sum.a), 1);
  })());

  /** What the lens makes of it at this spot of the screen, still as light. */
  const seen = Fn(() => {
    const here = texture(room.target.texture, screenUV).level(0).toVar();
    const p = spot().toVar();
    const soft = max(blur(here.a).abs(), length(p).mul(set.rush).mul(here.a).mul(0.5));
    // The looks of neighbors are turned differently. Sixteen of them together are smooth.
    const over = vec4(0).toVar();
    const behind = vec3(0).toVar();
    const d = vec2(1 / WIDE, 1 / HIGH);
    const wide = smoothstep(0.002, 0.009, soft).mul(0.9).add(0.1);
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      over.addAssign(texture(calm.texture, screenUV.add(d.mul(vec2(x - 1, y - 1)))).level(0).mul(0.25));
      behind.addAssign(texture(back.texture, screenUV.add(d.mul(vec2(x, y)).mul(wide))).level(0).rgb.mul(0.25));
    }
    const c = mix(here.rgb, behind, smoothstep(0.0012, 0.004, soft)).toVar();
    c.assign(c.mul(over.a.oneMinus()).add(over.rgb));
    const turn = interleavedGradientNoise(screenCoordinate.xy.add(3)).mul(6.2832).toVar();
    const glow = vec3(0).toVar();
    Loop({ start: int(0), end: int(GLOW), type: 'int', condition: '<' }, ({ i }) => {
      const k = float(i).add(0.5).div(GLOW).toVar();
      const a = turn.add(float(i).mul(GOLDEN)).toVar();
      const g = texture(half.texture, screenUV.add(part(vec2(cos(a), sin(a)).mul(k.mul(0.085))))).level(0).rgb;
      glow.addAssign(max(g.sub(0.5), 0).mul(k.oneMinus().pow(1.5)));
    });
    return c.add(glow.mul(SPILLS / (GLOW * 0.4)));
  });

  const steps = [[half, halve], [front, spread], [calm, calmed], [back, soften]];
  const nothing = new THREE.Color(0, 0, 0);
  const was = new THREE.Color();
  return {
    set, seen,

    /** The shot into the picture of the mountain, and from there into the four small ones. `plain`: only the first. */
    expose(scene, camera, plain = false) {
      const { autoClear } = renderer;
      const alpha = renderer.getClearAlpha();
      const target = renderer.getRenderTarget();
      renderer.getClearColor(was);
      renderer.setClearColor(nothing, 0);
      renderer.autoClear = true;
      renderer.setRenderTarget(room.target);
      room.used = true;
      set.aspect.value = camera.aspect;
      renderer.render(scene, camera);
      for (const [to, how] of plain ? [] : steps) {
        renderer.setRenderTarget(to);
        how.render(renderer);
      }
      renderer.setRenderTarget(target);
      renderer.setClearColor(was, alpha);
      renderer.autoClear = autoClear;
    },
  };
}
