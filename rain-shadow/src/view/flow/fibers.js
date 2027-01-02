// The last dive: in through the crown of the helmet, and there are the fibers of your brain, four thousand threads that grow
// out of the stem in every color there is. Then through the middle, under the bridge between the halves. There they bend into a
// tunnel, and at its end an eye opens in all of these colors, with the mountain in it.
//
// The threads were grown through the brain of a real body (art/fibers.py). The color of a thread says which way it runs, as on
// the pictures of the scanners that find such fibers: red from side to side, green from front to back, blue up and down, and
// everything between. Nothing else in here has a color, not even the eye at the end.
//
// The threads are drawn into the picture the mountain is drawn in otherwise, which has nothing to do meanwhile (stage.room). One
// step at the end turns their light into what the screen shows and puts the eye in front.

import * as THREE from 'three/webgpu';
import {
  Discard, Fn, If, Loop, abs, atan, attribute, cameraFar, cameraNear, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, dot, exp, float, fract,
  instanceIndex, int, ivec2, length, max, min, mix, normalize, pow, screenCoordinate, screenSize, screenUV, sin, smoothstep, sqrt, texture,
  textureLoad, uniform, varying, vec2, vec3, vec4, viewZToReversedPerspectiveDepth,
} from 'three/tsl';
import { json } from '../real/files.js';
import { list } from '../real/loose.js';
import { hills } from './dots.js';
import { BLACK, look } from './eye.js';

/** Seconds at which each shot begins. `iris` is when it covers the picture, `dive` when we fall in, `bend` when the tunnel is there, `eye` when its end comes near. */
export const LONG = { iris: 0.4, dive: 0.92, bend: 1.3, eye: 1.74, out: 2.05, end: 2.4, free: 2.7 };
export const SHORT = { iris: 0.22, dive: 0.38, bend: 0.53, eye: 0.68, out: 0.85, end: 1.15, free: 1.45 };

const ROW = 64; // threads beside each other in the picture that holds their points
const GLOW = 0.25; // this share of them also glows
const WIDE = 0.0034; // half a thread, in tenths of a meter
const THIN = 0.00085; // but never thinner than this, in heights of the picture,
const THICK = 0.0023; // nor thicker, or it would be a hose
const DEEP = 6.2; // how long the tunnel is, and how wide
const ROUND = 0.5;
const FIRST = 0.75; // where it begins
const LAST = FIRST - DEEP; // and where the eye is
const ALL = 2.95; // the longest way from the end of the stem to the end of a thread

const TURN = Math.PI * 2;
const clampTo = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const k = clampTo((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const blend = (a, b, k) => a + (b - a) * k;
/** From `a` to `b` while `k` goes from 0 to 1, with a speed at both ends. */
const way = (a, va, b, vb, k) => { const q = k * k; const c = q * k; return (2 * c - 3 * q + 1) * a + (c - 2 * q + k) * va + (3 * q - 2 * c) * b + (c - q) * vb; };

/** The color of a direction. Deep ones, and never white where many meet. */
const hue = (d) => {
  const w = pow(abs(d).add(1e-4), vec3(1.8)).toVar();
  w.subAssign(min(min(w.x, w.y), w.z).mul(0.8));
  w.divAssign(w.x.add(w.y).add(w.z));
  const c = vec3(1, 0.012, 0.02).mul(w.x).add(vec3(0.03, 0.06, 1).mul(w.y)).add(vec3(0.008, 0.44, 0.06).mul(w.z)).toVar();
  // What is left of the weaker ones is less than it would be: crimson instead of pink, and violet is dark.
  const top = max(max(c.x, c.y), c.z).toVar();
  c.assign(mix(c, c.mul(c).div(top), 0.6));
  return c.mul(w.x.mul(w.y).mul(-1.1).add(1)).div(top.mul(0.4).add(0.6));
};

/** `fan` are the threads of the eye (eye.js), `room` the picture to work in. */
export function makeFibers({ renderer, fan, room }) {
  const u = Object.fromEntries(['front', 'light', 'wave', 'winds', 'run', 'bend', 'beat', 'time', 'near', 'fog', 'disc', 'blur', 'pupil', 'zoom', 'bloom', 'open', 'awake', 'dawn', 'dim'].map((k) => [k, uniform(0)]));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1.6, 0.07, 30);

  // ------------------------------------------------------------------------------------------------------- the threads

  /** Where the middle of the tunnel is. It winds, and at both ends it is straight. */
  const winds = (z) => {
    const k = z.sub(LAST).div(DEEP).toVar();
    const calm = smoothstep(0.12, 0.5, k).mul(smoothstep(1, 0.7, k));
    return vec2(sin(k.mul(7)).mul(0.3), cos(k.mul(8.5)).mul(0.22)).mul(calm).mul(u.winds);
  };

  /**
   * Where a thread is, for the thread and for the light around it. `grows` makes it wider, `least` and `most` are how thin and how
   * thick it may be, in heights of the picture. `few`: in the tunnel not all of them are needed.
   */
  function thread(spots, kinds, points, grows, least, most, few = false) {
    const net = attribute('position', 'vec3');
    const mine = ivec2(int(instanceIndex).mod(ROW).mul(points), int(instanceIndex).div(ROW));
    const kind = textureLoad(kinds, ivec2(int(instanceIndex).mod(ROW), int(instanceIndex).div(ROW)), int(0));
    return Fn(() => {
      const who = kind.toVar();
      const luck = who.w.toVar();
      // Each bends at its own moment, the near ones first.
      const bent = smoothstep(0, 1, u.bend.mul(1.55).sub(who.z.mul(0.35)).sub(luck.mul(0.2))).toVar();
      const moves = bent.mul(bent.oneMinus()).mul(4).toVar(); // on the way a thread is thin and dark, and lights up where it arrives
      const layer = fract(luck.mul(7.31).add(who.z.mul(3))).toVar();
      const behind = layer.greaterThan(0.8).select(-1, 1).toVar(); // a few lie further out and wind the other way
      const spot = (j) => {
        const here = textureLoad(spots, mine.add(ivec2(clamp(j, int(0), int(points - 1)), int(0))), int(0)).toVar();
        const s = float(j).div(points - 1).sub(0.5);
        // In the tunnel: along the wall, round it, and at the end inward, into the eye.
        const along = who.z.mul(DEEP * 1.12).sub(0.2).add(s.mul(layer.mul(1.2).add(1.5))).toVar();
        const over = along.sub(DEEP - 0.25).toVar();
        const inward = sqrt(over.mul(over).add(0.02)).add(over).mul(0.5).toVar();
        const wall = float(ROUND).mul(layer.mul(layer).mul(0.5).add(1)).add(sin(along.mul(3.1).add(who.y.mul(TURN * 3))).mul(0.035)).sub(u.beat.mul(0.02)).toVar();
        const r = max(wall.sub(inward), 0.05).toVar();
        const a = who.y.mul(TURN).add(sin(along.mul(1.35).add(0.4)).mul(1.1).mul(behind)).add(sin(who.y.mul(TURN * 2).add(along.mul(1.9))).mul(0.3)).toVar(); // neighbors stay neighbors
        const z = float(FIRST).sub(along).add(inward).toVar();
        // On the way there it goes round the middle and never across it.
        const from = atan(here.y, here.x.add(1e-5)).toVar();
        const round = from.add(fract(a.sub(from).div(TURN).add(0.5)).sub(0.5).mul(TURN).mul(bent)).toVar();
        const q = vec3(vec2(cos(round), sin(round)).mul(mix(length(here.xy), r, bent)), mix(here.z, z, bent)).toVar();
        q.xy.addAssign(winds(q.z).mul(bent));
        return vec4(q, mix(here.w, along.mul(0.36), bent));
      };
      const j = int(net.x);
      const p = spot(j).toVar();
      const before = spot(j.sub(1)).xyz;
      const after = spot(j.add(1)).xyz;
      const dir = normalize(after.sub(before)).toVar();
      const v = cameraViewMatrix.mul(vec4(p.xyz, 1)).xyz.toVar();
      const d = cameraViewMatrix.mul(vec4(dir, 0)).xyz;
      const out = normalize(vec3(v.y.mul(d.z).sub(v.z.mul(d.y)), v.z.mul(d.x).sub(v.x.mul(d.z)), v.x.mul(d.y).sub(v.y.mul(d.x))).add(1e-6)).toVar(); // across the thread, toward nobody
      const far = max(v.z.negate(), 0.001).toVar();
      const pixel = far.div(cameraProjectionMatrix.element(1).element(1).mul(0.5)).toVar(); // a height of the picture at that distance
      const real = luck.mul(0.7).add(0.65).mul(WIDE).mul(grows).toVar();
      const half = clamp(real, pixel.mul(least), pixel.mul(most)).toVar();
      // Right in front of us they would be nothing but wires. So they vanish there, unless they are the wall of the tunnel.
      v.addAssign(out.mul(half).mul(net.y).mul(max(smoothstep(0.1, 0.5, far), smoothstep(0.7, 1, bent))).mul(moves.mul(-0.5).add(1)).mul(few ? smoothstep(0.5, 0.45, luck.mul(bent)) : 1));
      // In the tunnel all of them run the same way, more or less. Less is what gives them their colors there.
      varying(vec3(0), 'fiberWay').assign(dir.mul(mix(vec3(1), vec3(3.2, 3.2, 1), bent)));
      varying(vec4(0), 'fiberAt').assign(vec4(p.w, far, min(real.div(half), 1), luck));
      varying(vec3(0), 'fiberSide').assign(vec3(net.y, min(net.x, float(points - 1).sub(net.x)), exp(p.z.sub(LAST).mul(-0.9)).mul(bent)));
      varying(vec2(0), 'fiberBent').assign(vec2(bent, behind.equal(-1).select(bent.mul(-0.7).add(1), 1).mul(moves.mul(-0.7).add(1))));
      return cameraProjectionMatrix.mul(vec4(v, 1));
    })();
  }
  const dir = varying(vec3(0), 'fiberWay');
  const at = varying(vec4(0), 'fiberAt');
  const edge = varying(vec3(0), 'fiberSide'); // how far to the side, how many points from its end, and how much light it gets from the eye at the end
  const bent = varying(vec2(0), 'fiberBent'); // how much of it is tunnel, and how much light it gets there

  /** How long ago the growing end came by here, how bright it is there, and the light that runs along a thread, over and over. */
  const lights = () => {
    const age = u.front.sub(at.x).sub(at.w.mul(0.12)).toVar();
    const tip = exp(age.mul(-14)).mul(u.light);
    const q = fract(u.run.sub(at.x.mul(0.85)).add(at.w.mul(mix(0.22, 1, bent.x)))).toVar();
    const runs = exp(q.mul(-8)).mul(smoothstep(0, 0.03, q)).mul(bent.x.mul(0.8).add(1)).mul(bent.y).toVar();
    const wave = exp(at.x.sub(u.wave).div(0.2).pow(2).negate()).mul(bent.x.oneMinus()).toVar(); // once it is whole, light goes through all of it
    return { age, tip, runs, wave };
  };

  const thick = new THREE.NodeMaterial();
  thick.side = THREE.DoubleSide;
  thick.fragmentNode = Fn(() => {
    const { age, tip, runs, wave } = lights();
    Discard(age.lessThan(0));
    const e = abs(edge.x).toVar();
    const t = normalize(dir).toVar();
    const body = smoothstep(0.7, 0, e).toVar();
    // Silk: it shines where a lamp from the upper left is mirrored along it.
    const lamp = normalize(vec3(-0.45, 0.8, 0.5));
    const l = dot(t, lamp).toVar();
    const shine = pow(sqrt(max(l.mul(l).oneMinus(), 0)), 10).mul(smoothstep(0.45, 0, e)).toVar();
    const c = hue(t).toVar();
    const fog = exp(at.y.sub(u.near).max(0).mul(u.fog).negate()).toVar();
    const thin = at.z.mul(0.75).add(0.25);
    const root = smoothstep(0, 0.4, at.x).mul(0.9).add(0.1); // the stem comes out of the dark
    const beside = smoothstep(0.05, 0.9, at.y).mul(0.7).add(0.3).mul(bent.y).mul(bent.x.mul(0.45).add(1)).toVar(); // what we pass is only there to pass
    const lit = body.mul(0.3).add(shine.mul(0.45)).mul(fog).mul(thin).mul(root).mul(beside).toVar();
    const sum = c.mul(lit).toVar();
    sum.addAssign(c.add(0.03).mul(runs.mul(3.6).add(tip.mul(3.4)).add(wave.mul(1.5))).mul(body).mul(fog.mul(0.8).add(0.2)).mul(thin).mul(root));
    sum.addAssign(c.mul(body).mul(edge.z).mul(u.bloom).mul(1.3));
    return vec4(sum.mul(u.dim), 1);
  })();
  // The edge of a thread is black and lies a little further back, so that a bundle stays one piece and whatever runs behind it is cut off from it.
  thick.depthNode = Fn(() => {
    const e = abs(edge.x);
    return viewZToReversedPerspectiveDepth(at.y.negate().sub(e.mul(e).mul(0.03)), cameraNear, cameraFar);
  })();

  const halo = new THREE.NodeMaterial();
  halo.side = THREE.DoubleSide;
  halo.transparent = true;
  halo.depthWrite = false;
  halo.blending = THREE.CustomBlending;
  halo.blendSrc = halo.blendDst = THREE.OneFactor;
  halo.fragmentNode = Fn(() => {
    const { age, tip, runs, wave } = lights();
    Discard(age.lessThan(0));
    const e = abs(edge.x).toVar();
    const soft = exp(e.mul(e).mul(-4.5)).sub(0.011).mul(smoothstep(0, 1.6, edge.y)).toVar();
    const fog = exp(at.y.sub(u.near).max(0).mul(u.fog).negate());
    return vec4(hue(normalize(dir)).mul(soft).mul(runs.mul(0.55).add(tip.mul(0.75)).add(wave.mul(0.35)).add(0.08)).mul(bent.x.mul(-0.3).add(1)).mul(fog).mul(u.dim), 0);
  })();

  // ------------------------------------------------------------------------------------- the eye, and what the screen shows

  const p = screenUV.sub(0.5).mul(vec2(screenSize.x.div(screenSize.y), -1));
  const grain = fract(sin(dot(screenCoordinate.xy.add(u.time.mul(61)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5);
  const LOOKS = 12;

  /** The iris in all colors. Its threads run on from those of the tunnel, so they turn from green at the rim into what runs up, down and to the sides. */
  const flower = Fn(() => {
    const sum = vec3(0).toVar();
    const cover = float(0).toVar();
    const spread = u.blur.mul(grain.add(1)).toVar();
    Loop({ start: int(0), end: int(6), type: 'int', condition: '<' }, ({ i }) => {
      const q = p.div(u.zoom.mul(float(i).div(6).mul(spread).add(1))).toVar();
      const r = length(q).toVar();
      const t = look(fan, q).toVar();
      const a = atan(q.y, q.x).toVar();
      const from = u.pupil.sub(0.02).add(t.y.mul(0.1)).toVar();
      const tufts = hills(vec2(cos(a), sin(a)).mul(3.1).add(r.mul(2.2)).add(20)).toVar();
      // It opens from the pupil outward, in tufts like petals.
      const till = u.bloom.mul(1.05).sub(tufts.y.mul(0.32)).toVar();
      const open = smoothstep(till, till.sub(0.16), r).mul(smoothstep(0, 0.1, u.bloom));
      cover.addAssign(smoothstep(till.add(0.04), till.sub(0.1), r));
      const rim = exp(r.sub(till.sub(0.08)).div(0.05).pow(2).negate()).mul(smoothstep(1, 0.75, u.bloom));
      const lean = tufts.x.sub(0.5).mul(2.4).add(t.y.sub(0.5).mul(0.7)).toVar(); // no thread runs quite straight
      const b = a.add(lean).toVar();
      // Near the pupil and at the rim they lean away from us, and in between they lie flat.
      const ring = r.add(tufts.z.sub(0.5).mul(0.22)).add(t.y.sub(0.5).mul(0.08)).toVar();
      const leans = smoothstep(0.27, 0.13, ring).mul(1.15).add(smoothstep(0.34, 0.62, ring).mul(1.5)).add(0.12);
      const d = vec3(cos(b), sin(b), leans);
      const c = hue(normalize(d)).toVar();
      const line = t.x.mul(smoothstep(from, from.add(0.05), r)).mul(open).toVar();
      const body = smoothstep(0.78, 0.2, r).mul(0.05).mul(open);
      const wave = exp(fract(u.run.mul(0.9).sub(r.mul(1.4)).add(t.y.mul(0.12))).mul(-5)).toVar(); // light goes on running, from the pupil outward
      sum.addAssign(c.mul(line.mul(wave.mul(1.5).add(0.75)).add(body)).add(c.add(0.25).mul(line.mul(line).mul(line)).mul(wave.mul(0.9).add(0.25))).add(c.mul(line).mul(rim).mul(1.5)));
      const lit = t.z.mul(smoothstep(t.w, t.w.add(0.05), u.awake)).mul(open);
      sum.addAssign(c.add(0.3).mul(lit).mul(1.2));
    });
    return vec4(sum, cover).div(6);
  });

  const screen = new THREE.NodeMaterial();
  screen.depthTest = screen.depthWrite = false;
  screen.transparent = true;
  screen.premultipliedAlpha = true;
  screen.blending = THREE.CustomBlending;
  screen.blendSrc = THREE.OneFactor;
  screen.blendDst = THREE.OneMinusSrcAlphaFactor;
  screen.fragmentNode = Fn(() => {
    // Falling smears everything away from the middle.
    const sum = vec3(0).toVar();
    const mid = vec2(0.5);
    const turn = grain.add(0.5).toVar();
    Loop({ start: int(0), end: int(LOOKS), type: 'int', condition: '<' }, ({ i }) => {
      const k = float(i).add(turn).div(LOOKS).mul(u.blur).oneMinus();
      sum.addAssign(texture(room.target.texture, screenUV.sub(mid).mul(k).add(mid)).level(0).rgb);
    });
    const c = sum.div(LOOKS).toVar();
    const r = length(p).toVar();
    const s = r.div(u.zoom).toVar();
    const hole = smoothstep(u.pupil.sub(0.014), u.pupil.add(0.014), s).toVar();
    If(u.open.greaterThan(0), () => {
      const f = flower().toVar();
      c.assign(c.mul(f.w.mul(smoothstep(0.85, 0.5, s)).mul(u.open).oneMinus()).add(f.rgb.mul(u.open)).mul(mix(1, hole, u.open)));
    });
    // Dark places are darker than they would be, which keeps the threads apart.
    c.mulAssign(smoothstep(-0.02, 0.16, max(max(c.x, c.y), c.z)));
    // Never burnt out, and the deep colors stay deep: the brightest of the three sets how much all of them give way.
    const top = max(max(c.x, c.y), c.z).toVar();
    c.mulAssign(float(1).sub(exp(top.mul(-1.1))).mul(0.94).div(max(top, 1e-4)));
    c.assign(mix(c, vec3(max(max(c.x, c.y), c.z)), smoothstep(0.75, 1.0, top.mul(0.3)).mul(0.5)));
    const seen = smoothstep(u.disc, u.disc.sub(0.05), r).mul(mix(1, hole, u.dawn)).toVar();
    return vec4(pow(max(c.add(BLACK), 0), vec3(1 / 2.2)).add(grain.mul(0.022)).mul(seen), seen);
  })();
  const quad = new THREE.QuadMesh(screen);

  const nothing = new THREE.Color(0, 0, 0);
  const was = new THREE.Color();
  const aim = new THREE.Vector3();

  /** Threads first, then the step to the screen. */
  function render() {
    const { autoClear, outputColorSpace } = renderer;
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
    renderer.autoClear = false;
    renderer.outputColorSpace = THREE.ColorManagement.workingColorSpace;
    quad.render(renderer);
    renderer.autoClear = autoClear;
    renderer.outputColorSpace = outputColorSpace;
  }

  /** The middle of the tunnel once more, for the camera. */
  function bendsAt(z, to) {
    const k = (z - LAST) / DEEP;
    const calm = smooth(0.12, 0.5, k) * (1 - smooth(0.7, 1, k)) * u.winds.value;
    return to.set(Math.sin(k * 7) * 0.3 * calm, Math.cos(k * 8.5) * 0.22 * calm, z);
  }

  const dive = {
    into: 'crown', LONG, SHORT,
    scene, camera,
    calm: false, // no rolling and a straight tunnel, for whoever wants a steady horizon

    /** Does it hide the whole mountain at this moment? */
    hides: (t, shots) => t > shots.iris + 0.08 && t <= shots.out,

    /** The threads were grown, and have to come over the net. */
    async load() {
      const made = await json('fibers');
      const { threads: many, points, long, steps } = made.extra;
      const rows = Math.ceil(many / ROW);
      const place = list(made.place, Uint16Array);
      const late = list(made.late, Uint16Array);
      const data = new Float32Array(ROW * points * rows * 4);
      for (let i = 0; i < many * points; i++) {
        for (let k = 0; k < 3; k++) data[i * 4 + k] = (place[i * 3 + k] / steps) * made.size + made.low[k];
        data[i * 4 + 3] = (late[i] / steps) * long;
      }
      const spots = new THREE.DataTexture(data, ROW * points, rows, THREE.RGBAFormat, THREE.FloatType);
      const bytes = new Uint8Array(ROW * rows * 4);
      bytes.set(list(made.kind, Uint8Array));
      const kinds = new THREE.DataTexture(bytes, ROW, rows, THREE.RGBAFormat, THREE.UnsignedByteType);
      spots.needsUpdate = kinds.needsUpdate = true;

      const strip = new THREE.InstancedBufferGeometry();
      const net = new Float32Array(points * 6);
      const index = [];
      for (let j = 0; j < points; j++) {
        net.set([j, -1, 0, j, 1, 0], j * 6);
        if (j) index.push(j * 2 - 2, j * 2 - 1, j * 2, j * 2, j * 2 - 1, j * 2 + 1);
      }
      strip.setAttribute('position', new THREE.BufferAttribute(net, 3));
      strip.setIndex(index);
      const few = strip.clone();
      strip.instanceCount = many;
      few.instanceCount = Math.round(many * GLOW);
      thick.vertexNode = thread(spots, kinds, points, 1.5, THIN * 1.5, THICK);
      halo.vertexNode = thread(spots, kinds, points, 9, THIN * 8, THICK * 6, true);
      const threads = new THREE.Mesh(strip, thick);
      const light = new THREE.Mesh(few, halo);
      light.renderOrder = 1;
      for (const m of [threads, light]) {
        m.frustumCulled = false;
        scene.add(m);
      }
    },

    /** `t` seconds in, by the times in `shots`. `beat` is the heart, 0 to 1, and `since` the seconds since it last thumped. */
    draw(t, shots, beat, since, aspect) {
      const s = t - shots.iris;
      if (s < -0.07) return;
      const long = shots.dive - shots.iris;
      const grown = clampTo((s + 0.07) / (long * 0.9 + 0.07));
      const fall = clampTo((t - shots.dive) / (shots.bend - shots.dive));
      const through = clampTo((t - shots.bend) / (shots.out - shots.bend));
      const out = clampTo((t - shots.out) / (shots.end - shots.out));
      u.time.value = t;
      u.beat.value = beat;
      u.winds.value = dive.calm ? 0.15 : 1;
      u.front.value = grown < 0.2 ? blend(0.45, 0.95, grown / 0.2) : grown < 0.85 ? blend(0.95, 2.1, (grown - 0.2) / 0.65) : blend(2.1, ALL + 0.35, (grown - 0.85) / 0.15); // up the stem quickly, and then it takes its time
      u.light.value = 1 - smooth(0.8, 1, grown);
      u.wave.value = blend(-0.4, 3.6, (t - blend(shots.iris, shots.dive, 0.72)) / (long * 0.62));
      u.run.value = t * 2.1;
      u.bend.value = clampTo((t - blend(shots.dive, shots.bend, 0.66)) / ((shots.bend - shots.dive) * 0.72));
      u.disc.value = blend(0.06, 2.2, smooth(-0.07, 0.09, s));
      u.dim.value = 1 + 0.5 * smooth(0.55, 1, grown) * (1 - smooth(0.3, 0.9, fall)); // once it is whole, all of it is a little brighter

      let z;
      if (t < shots.dive) z = blend(1.6, 2.45, smooth(-0.1, long * 0.9, s)); // it grows, and we give way a little
      else if (t < shots.bend) z = way(2.45, -0.6, 0.35, -3.2, fall);
      else z = way(0.35, -3.2 * ((shots.out - shots.bend) / (shots.bend - shots.dive)), LAST + 0.52, -1.1, through);
      if (out > 0) z = LAST + 0.52 - 0.42 * out;
      const inside = smooth(0.4, 1, fall);
      camera.fov = blend(36, 84, smooth(0.55, 1, fall));
      camera.aspect = aspect;
      // Round it while it grows, and then straight in.
      const on = fall > 0 ? smooth(0, 1, (1.9 - z) / (1.9 - FIRST)) : 0; // 1 as soon as we are in the tunnel
      const turn = (0.55 * (1 - smooth(-0.1, long * 1.1, s)) + 0.5 * (1 - smooth(shots.dive - 0.1, shots.bend, t))) * (1 - on);
      const up = (0.24 * (1 - smooth(-0.1, long * 1.1, s)) + 0.3 * (1 - smooth(shots.dive, shots.bend, t))) * (1 - on);
      bendsAt(z, camera.position);
      if (on < 1) camera.position.set(Math.sin(turn) * Math.cos(up) * z, Math.sin(up) * z, Math.cos(turn) * Math.cos(up) * z);
      bendsAt(z - 1.1, aim);
      aim.x *= on;
      aim.y = aim.y * on - (0.09 + 0.42 * (1 - smooth(-0.1, long * 0.8, s))) * (1 - on);
      aim.z *= on;
      camera.lookAt(aim);
      if (!dive.calm) camera.rotateZ(0.35 * inside * (1 - smooth(0.2, 1, through)) + 0.1 * Math.sin(through * 5) * (1 - through));
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      u.near.value = Math.max(0.15, z - 0.8);
      u.fog.value = blend(1, 0.5, inside);
      u.blur.value = (0.022 * smooth(0.3, 1, fall) + 0.045 * smooth(0.5, 0.9, fall) * (1 - smooth(0, 0.22, through))) * (1 - 0.6 * smooth(0.5, 1, through)) + 0.12 * smooth(0.3, 1, out);

      // The eye at the end of the tunnel. It is as large as the end of it is from here, until we fall through it.
      const size = (ROUND * 0.5) / Math.tan((camera.fov * Math.PI) / 360) / Math.max(0.05, z - LAST);
      const near = clampTo((t - shots.eye) / (shots.out - shots.eye));
      u.open.value = smooth(0, 0.25, near);
      u.bloom.value = near ** 0.8;
      u.awake.value = smooth(0.3, 1, near);
      const wide = 0.03 + 1.5 * out ** 2;
      u.zoom.value = out > 0 ? Math.max(size / 0.5, wide / 0.16) : size / 0.5;
      u.pupil.value = out > 0 ? Math.max(0.1 - 0.04 * beat, wide / u.zoom.value) : 0.1 - 0.04 * beat;
      u.dawn.value = smooth(0, 0.35, out);
      render();
    },

    /** Draw it once, so that nothing has to be prepared later. */
    warmUp() {
      dive.draw(LONG.eye, LONG, 0, 9, 1.6);
    },
  };
  return dive;
}
