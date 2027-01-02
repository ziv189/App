// A chest on a doctor's best scanner, and the heart in it. Both come from the scan of a real body (art/chest.py, art/heart.py,
// art/SOURCES.md).
//
// Bones are nothing but light: what lies behind each other adds up. So they aren't drawn in colors but as amounts, into the picture
// the mountain is drawn in otherwise, which has nothing to do meanwhile. One step at the end turns the amounts into what the screen shows:
//
//   r  the heart: 1 where it is, and how much light falls on it
//   g  electric blue, in its arteries and in the bones
//   b  bone in front
//   a  bone further back, which is dimmer and a little out of focus

import * as THREE from 'three/webgpu';
import {
  abs, attribute, cameraPosition, clamp, cos, dot, exp, float, Fn, frontFacing, interleavedGradientNoise, length, max,
  min, mix, normalize, normalView, normalWorld, positionViewDirection, positionWorld, pow, saturate, screenCoordinate,
  screenSize, screenUV, sin, smoothstep, step, texture, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { json, picture } from '../real/files.js';
import { hills } from './dots.js';
import { BLACK, COLD, EDGE } from './eye.js';
import { unpack } from './scan.js';

const LENS = 24; // degrees
const SOFT = 8; // looks around every pixel, for what is out of focus
const GLOW = 20; // and for the light beside an artery

/**
 * `beat` is how far the chambers are drawn together, `early` the same for the auricles, which come first. `since` are the seconds
 * since the last thump, `ago` those since the one before it. `hole` is the radius of a pupil that opens in front of it all.
 * `room` is the picture to work in, and `shown` makes light into what the screen shows.
 */
export function makeChest({ beat, early, since, ago, hole, shown, room }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(LENS, 1.6, 0.01, 4);

  /** How strong the light is that left the heart so many seconds ago, for a spot that it takes `t` seconds to get to. */
  const passes = (s, t, rise, fall) => { const d = s.sub(t).toVar(); return smoothstep(-rise, 0, d).mul(exp(max(d, 0).mul(-fall))); };
  const sent = (t, rise, fall) => max(passes(since, t, rise, fall), passes(ago, t, rise, fall));

  // ------------------------------------------------------------------------------------------------------- bones

  const FRONT = 0.045; // meters before the heart from which a bone counts as all in front, and behind it as all behind
  const BACK = 0.12;
  const BONE = 97; // light for every meter of it
  const GRISTLE = 16;
  const distance = uniform(0).onRenderUpdate(() => camera.position.length()); // from the camera to the heart

  /** 0 on the way to the heart, 1 past it. The same for all that lies behind each other, or the ways through it would not add up. */
  const clears = (p) => {
    const way = normalize(p.sub(cameraPosition)).toVar();
    const past = (at, size) => { // how far from the middle of an egg the sight goes by
      const o = cameraPosition.sub(at).div(size).toVar();
      const w = way.div(size).toVar();
      return length(o.sub(w.mul(dot(o, w).div(dot(w, w)))));
    };
    const close = min(past(vec3(0.002, 0, 0), vec3(0.064, 0.058, 0.06)), past(vec3(-0.004, 0.055, 0), vec3(0.045, 0.046, 0.05)));
    return mix(0.02, 1, smoothstep(0.96, 1.32, close));
  };

  /**
   * Two nets are in the list: the outside of every bone, and its marrow, where `shell` is below zero. Every back of the outside adds
   * its distance, every front takes its own away, and with the marrow it is the other way round. What is left of all of them
   * is how much hard bone the sight goes through: a lot along the shell, little through the middle.
   */
  const bone = (shell) => Fn(() => {
    const kind = varying(attribute('kind', 'vec4'), 'chestKind').toVar();
    const p = positionWorld.toVar();
    const c = abs(dot(normalize(normalView), positionViewDirection)).toVar();
    const inside = shell.lessThan(0).select(1, 0).toVar();
    const clear = clears(p).toVar();
    const d = length(p.sub(cameraPosition)).sub(distance).toVar();
    const near = saturate(float(BACK).sub(d).div(FRONT + BACK)).toVar();
    const between = clamp(d, -FRONT, BACK).toVar();
    const front = between.mul(BACK).sub(between.mul(between).mul(0.5)).div(FRONT + BACK).add(min(d.add(FRONT), 0)).toVar(); // as much of `d` as counts as in front
    const side = frontFacing.select(-1, 1).mul(mix(1, -1, inside)).mul(mix(GRISTLE, BONE, kind.x)).toVar();
    // A fine line around everything, also around gristle, and grain in the sponge, most of it near the joints.
    const grains = hills(vec2(p.x.add(p.z.mul(0.7)), p.y.sub(p.z.mul(0.6))).mul(760)).toVar();
    const grain = grains.x.mul(grains.y).mul(2.4).toVar();
    const more = mix(smoothstep(0, 0.18, c).mul(smoothstep(0.75, 0.25, c)).mul(0.25), c.mul(grain).mul(mix(0.03, 0.1, kind.y)), inside).toVar();
    // What the beat sends runs in the marrow.
    const wave = sent(length(p.sub(vec3(0, 0.02, 0))).mul(0.95).add(grains.z.mul(0.02)).add(0.02), 0.045, 15);
    const blue = wave.mul(inside).mul(c).mul(grain.mul(0.75).add(0.3)).mul(clear).mul(mix(0.35, 1, near)).mul(0.34);
    return vec4(0, blue, front.mul(side).add(more.mul(near)).mul(clear), d.sub(front).mul(side).add(more.mul(near.oneMinus())).mul(mix(0.5, 1, clear)));
  })();
  const light = new THREE.NodeMaterial();
  light.side = THREE.DoubleSide;
  light.forceSinglePass = true; // nothing hides anything, so the order doesn't matter
  light.transparent = true;
  light.depthWrite = false;
  light.blending = THREE.CustomBlending;
  light.blendSrc = light.blendDst = light.blendSrcAlpha = light.blendDstAlpha = THREE.OneFactor;

  // ------------------------------------------------------------------------------------------------------- the heart

  /**
   * `still` is where a spot is before the heart moves, so that everything on it moves along, and `fat` how much of it is fat. `sheet` is
   * what is too fine for the net, seen from the front in a square (`[left, low, side]`): in red and green how the surface
   * leans there, and in blue the last small vessels.
   */
  const flesh = (still, fat, sheet, [left, low, wide]) => Fn(() => {
    const kind = varying(attribute('kind', 'vec4'), 'chestKind').toVar();
    const p = still.toVar();
    const n = normalize(normalWorld).toVar();
    const v = normalize(cameraPosition.sub(positionWorld)).toVar();
    const artery = smoothstep(0.75, 0.9, kind.y).toVar();
    const vessel = smoothstep(0.3, 0.45, kind.y).mul(artery.oneMinus()).toVar();
    // Where a large vessel would be cut off it dissolves in the noise of the scan instead.
    const ends = kind.y.greaterThan(0.49).and(kind.y.lessThan(0.6)).select(kind.x, 0).toVar();
    const whole = smoothstep(0.9, 0.32, ends).toVar();
    whole.addAssign(interleavedGradientNoise(screenCoordinate.xy).sub(0.5).mul(0.25).mul(step(0.001, ends)).mul(step(ends, 0.999)));

    const fine = texture(sheet, vec2(p.x.sub(left), float(low + wide).sub(p.y)).div(wide)).toVar();
    const seen = smoothstep(0.1, 0.4, n.z).toVar(); // the sheet lies on the front only
    const grain = hills(vec2(p.x.mul(0.8).add(p.y.mul(0.6)).mul(260), p.y.mul(0.8).sub(p.x.mul(0.6)).add(p.z.mul(0.55)).mul(2300))).toVar(); // fiber for when you are very near
    n.addAssign(vec3(fine.rg.sub(0.5).mul(2).mul(seen).mul(1.25), 0));
    n.addAssign(grain.xyz.sub(0.5).mul(0.16).mul(artery.oneMinus()).mul(vessel.mul(-0.7).add(1)));
    n.assign(normalize(n));
    const c = saturate(dot(n, v)).toVar();
    const hidden = kind.w.pow(1.6).toVar();
    // A large soft lamp from the upper left, hardly anything from elsewhere, and a hard one from behind on the right.
    const key = normalize(vec3(-0.68, 0.62, 0.4)).toVar();
    const lit = saturate(dot(n, key).mul(0.72).add(0.28)).pow(2.6).mul(hidden.mul(0.85).add(0.15)).toVar();
    const behind = normalize(vec3(0.9, 0.35, -0.2));
    const shine = saturate(dot(n, normalize(key.add(v)))).toVar();
    const wet = pow(shine, 60).mul(0.42).add(pow(shine, 12).mul(0.05)).mul(hidden).toVar();
    const edge = pow(c.oneMinus(), 2.6).mul(smoothstep(-0.25, 0.8, dot(n, behind)).mul(0.95).add(0.1)).mul(hidden.mul(0.6).add(0.4));
    const gray = lit.mul(0.1).add(hidden.mul(0.003)).mul(fat.mul(0.55).add(1)).mul(fine.b.mul(seen).mul(-0.5).add(1)).mul(grain.w.mul(0.3).add(0.85)).add(wet).add(edge).toVar();
    gray.assign(mix(gray, c.mul(0.02).add(lit.mul(0.09)).add(wet.mul(0.8)), artery));
    // The light that the beat sends into them. It is there first where they leave the aorta. The muscle knows when it passes by.
    const way = kind.x.mul(0.2).toVar();
    const front = sent(way, 0.03, 26).toVar();
    const stays = sent(way, 0.03, 5).toVar();
    const core = c.mul(c).mul(0.9).add(0.25);
    const blue = front.mul(1.9).add(stays.mul(0.85)).add(0.07).mul(mix(fine.b.mul(seen).mul(0.5), core, artery)).mul(vessel.oneMinus()).toVar();
    return vec4(gray.add(1), blue, 0, whole); // the fourth decides how many of the four samples of a pixel it covers, and is taken out again below
  })();
  const muscle = new THREE.NodeMaterial();
  muscle.alphaToCoverage = true;

  // ------------------------------------------------------------------------------------------- amounts into light

  const inPicture = screenUV.sub(0.5).mul(vec2(screenSize.x.div(screenSize.y), -1));
  const open = smoothstep(hole.sub(0.006), hole.add(0.006), length(inPicture)).toVar('chestOpen');
  const develop = Fn(() => {
    /** The amounts beside this spot. `far` in heights of the picture. */
    const at = (x, y, far = 1) => texture(room.target.texture, screenUV.add(vec2(x, y).mul(vec2(screenSize.y.div(screenSize.x), 1)).mul(far))).level(0);
    const here = at(0, 0).toVar();
    /** What lies in front and what lies behind. More than white is as good as white. */
    const both = (t) => clamp(vec2(t.b, t.a.sub(min(t.r, 1))), 0, 2.2);
    const near = vec2(0).toVar();
    const wide = vec2(0).toVar();
    const most = vec2(0).toVar();
    const glow = float(0).toVar();
    // A few looks around, turned differently in every pixel, so that no edge comes back as its own ghost.
    const turn = interleavedGradientNoise(screenCoordinate.xy).mul(2 * Math.PI).toVar();
    for (let i = 0; i < SOFT; i++) {
      const a = turn.add(i * 2.39996);
      const w = both(at(cos(a), sin(a), 0.0038 * Math.sqrt((i + 0.5) / SOFT))).toVar();
      most.assign(max(most, w));
      (i < SOFT / 2 ? near : wide).addAssign(w);
    }
    // Where two nets don't close perfectly a single pixel can light up. Nothing in a scan is brighter than all that is around it.
    const own = min(both(here), most.mul(1.2).add(0.1)).toVar();
    const sharp = own.x.add(near.x.div(SOFT / 2)).div(2);
    const soft = own.y.add(near.y).add(wide.y).div(SOFT + 1);
    let all = 0;
    for (let i = 0; i < GLOW; i++) {
      const a = turn.add(i * 2.39996 + 1);
      const k = (i + 0.5) / GLOW;
      const strong = (1 - k) ** 1.5;
      glow.addAssign(at(cos(a), sin(a), 0.04 * k).g.mul(strong));
      all += strong;
    }
    glow.divAssign(all);
    const gray = max(here.r.sub(1), 0);
    // Thin bone is darker and thick bone brighter than it would be by the numbers alone, and nothing is ever burnt out.
    const bones = pow(sharp, 1.75).add(pow(soft, 1.75).mul(0.6)).negate().exp().oneMinus().mul(1.15);
    const c = vec3(0.94, 0.97, 1.04).mul(bones.add(gray)).toVar();
    const blue = here.g.add(glow.mul(0.9)).toVar();
    c.addAssign(COLD.mul(blue).mul(1.1).add(EDGE.mul(smoothstep(0.25, 1.1, blue)).mul(0.55)).add(smoothstep(0.9, 2, blue).mul(0.5)));
    return vec4(shown(c.add(BLACK)).mul(open), open);
  });
  const screen = new THREE.NodeMaterial();
  screen.fragmentNode = develop();
  screen.depthTest = screen.depthWrite = false;
  screen.transparent = true;
  screen.premultipliedAlpha = true;
  screen.blending = THREE.CustomBlending;
  screen.blendSrc = THREE.OneFactor;
  screen.blendDst = THREE.OneMinusSrcAlphaFactor;
  const quad = new THREE.QuadMesh(screen);

  const nothing = new THREE.Color(0, 0, 0);
  const was = new THREE.Color();
  return {
    scene, camera,

    async load() {
      const [made, bones, sheet] = await Promise.all([json('heart'), json('chest'), picture('heart_relief', { seen: false, repeat: false })]);
      const [heart, chest] = [made, bones].map((d) => unpack(d.parts[0]));
      light.positionNode = chest.meters('position');
      light.fragmentNode = bone(varying(chest.fourth, 'chestShell'));
      muscle.fragmentNode = flesh(varying(heart.meters('position'), 'chestStill'), varying(heart.fourth.div(127), 'chestFat'), sheet, made.extra.sheet);
      muscle.positionNode = Fn(() => {
        const kind = attribute('kind', 'vec4');
        const q = mix(heart.meters('position'), heart.meters('squeezed'), beat).toVar();
        // The auricles are first. They draw together toward the middle of the two.
        const mid = vec3(...made.extra.ears);
        return mix(q, mid.add(q.sub(mid).mul(0.93)), smoothstep(0.52, 1, kind.z).mul(early));
      })();
      const inside = new THREE.Mesh(heart.geometry, muscle);
      const cage = new THREE.Mesh(chest.geometry, light);
      inside.renderOrder = 0;
      cage.renderOrder = 1;
      for (const m of [inside, cage]) {
        m.frustumCulled = false;
        scene.add(m);
      }
    },

    /** `k` is how far into it we are, 0 to 1. Beyond 1 we fall into the heart. */
    look(k, aspect) {
      const on = Math.min(1, k);
      const into = Math.max(0, k - 1);
      const far = (0.72 - 0.135 * on) * Math.exp(-into * 3.2);
      const turn = 0.15 - 0.26 * on;
      const up = 0.03 * (1 - on);
      const high = 0.016 * (1 - on * on * (3 - 2 * on));
      camera.aspect = aspect;
      camera.position.set(Math.sin(turn) * far, high + up * far, Math.cos(turn) * far);
      camera.lookAt(0, high, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },

    /** Amounts first, then light. */
    render(renderer) {
      const { autoClear } = renderer;
      const alpha = renderer.getClearAlpha();
      const target = renderer.getRenderTarget();
      renderer.getClearColor(was);
      renderer.setClearColor(nothing, 0);
      renderer.autoClear = true;
      renderer.setRenderTarget(room.target);
      room.used = true;
      renderer.render(scene, camera);
      renderer.setRenderTarget(target);
      renderer.setClearColor(was, alpha);
      renderer.autoClear = autoClear;
      quad.render(renderer);
    },
  };
}
