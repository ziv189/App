// "The ground remembers" (p.3, p.20). Every line you ski stays where you left it, for longer than a
// kilometer, so the next run shows you your last one: where you turned, where you popped, where you landed.
//
// "Make a track look like a track. Two grooves about 10 cm wide, a bank pushed up on the outside of the
// turn, and broken lumps on top" (p.20). Close to you the snow is really pressed in (real/snowdig.js). Further
// away, and on sand, a track is a ribbon of short flat pieces laid on the real ground, and its groove and its
// banks are light and shade. Both are made of the same snow (real/snow.js), so one line runs on into the other.
// On sand the wind fills them in (p.13).
//
// The second half of the file is sand that moves by itself: the sheet you ride in a slab ride (p.51), and
// the edge of the dune going down under you (p.50).

import * as THREE from 'three/webgpu';
import {
  abs, attribute, color, cross, dFdx, dFdy, dot, exp, float, length, max, min, mix, mx_noise_float, normalViewGeometry,
  positionView, positionWorld, saturate, sign, smoothstep, step, uniform, vec2, vec4,
} from 'three/tsl';
import { HAND } from '../sim/handplant.js';
import { SURFACE_BY_ID } from '../sim/numbers.js';
import * as V from '../sim/vec.js';
import * as W from '../sim/world.js';
import { TO_SUN } from './real/light.js';
import { makeAgain } from './real/snowagain.js';
import { inside as around, makeDig } from './real/snowdig.js';
import { depthOf, snowOf } from './real/snowdepth.js';
import { makeTouch } from './real/snowtouch.js';
import { snowLook } from './real/snow.js';
import { sinks } from './slump.js';
import { KIND, TOP } from './tones.js';

const PIECES = 12288; // for two skis, a quarter of a meter each: about 1.4 km
const STEP = 0.25;
const WIDE = 16; // numbers for each corner: place, normal, and ten about the track itself
const PIECE = WIDE * 4;
const RIM = 0.1; // meters of ribbon beside the groove, for the banks

const FOOT = 0.15; // half the distance between the skis
const HEEL = 0.045; // the ankle sits this far behind the middle of the boot
const SKI = 0.88; // half the length of a ski

/** Snow, sand and salt keep a track. Tin, concrete, steel, water and the big bag don't. */
const KEEPS = { snow: true, sand: true, salt: true };

// How a track looks on sand, and how long the wind takes to fill it: never on snow.
const SNOW = { banks: 0.3 };
const SAND = { floor: 0x94795c, bank: 0xc4ab8d, saltFloor: 0xa39c92, saltBank: 0xd8d1c6, banks: 0.8, fill: 1 / 32 }; // `banks` is how much a straight line pushes up on both sides

/** `renderer` works out the real grooves around the skier (real/snowdig.js). */
export function makeTracks(scene, renderer) {
  const dig = makeDig(renderer);
  const touch = makeTouch(dig);
  const look = {
    clock: uniform(0),
    oldest: uniform(-100), // the next piece to go was laid at this time
  };

  const data = new Float32Array(PIECES * PIECE); // zeros draw nothing
  const buffer = new THREE.InterleavedBuffer(data, WIDE);
  const index = new Uint32Array(PIECES * 6);
  for (let i = 0; i < PIECES; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0));
  geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(buffer, 3, 3));
  geometry.setAttribute('groove', new THREE.InterleavedBufferAttribute(buffer, 4, 6));
  geometry.setAttribute('laid', new THREE.InterleavedBufferAttribute(buffer, 2, 10));
  geometry.setAttribute('right', new THREE.InterleavedBufferAttribute(buffer, 2, 12));
  geometry.setAttribute('made', new THREE.InterleavedBufferAttribute(buffer, 2, 14));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setDrawRange(0, 6); // never nothing, so the material is ready before the first track
  lay(scene, geometry, trackLook(look), 'tracks');
  const loose = makeLooseSand(scene);

  // Pieces are numbered from the first one ever laid. They go round and round in `data`.
  let laid = 0;
  let sent = 0; // everything before this number is on the graphics chip as it should be
  const ranges = [{ start: 0, count: 0 }, { start: 0, count: 0 }];

  // ---------------------------------------------------------------------------------------- pens

  const corners = () => new Float32Array(WIDE);
  const pen = () => ({ on: false, piece: -1, last: -1, x: 0, z: 0, along: 0, a: corners(), b: corners() });
  const pens = [pen(), pen(), pen(), pen()];
  const [leftSki, rightSki, glove, spare] = pens;
  const left = corners();
  const right = corners();
  const ground = W.makeSample();
  const go = V.vec(); // the way a line runs
  const side = V.vec(); // and to the right of it

  /** Lines run along (x, y, z) from now on, on ground with normal n. */
  function runs(x, y, z, n) {
    const l = Math.hypot(x, y, z) || 1;
    V.set(go, x / l, y / l, z / l);
    V.cross(side, go, n);
  }

  let dent = 0; // how deep the real groove is, in meters
  function corner(out, x, z, across, half, depth, bank, along) {
    out[0] = x;
    out[1] = W.height(x, z) + W.sunk(x, z) + 0.012; // as if nothing had given way: the look below sinks it
    out[2] = z;
    out[3] = ground.nx;
    out[4] = ground.ny;
    out[5] = ground.nz;
    out[6] = across; // meters from the middle of the groove
    out[7] = half; // half its width
    out[8] = depth;
    out[9] = bank; // -1 to 1: all of it on the left, all of it on the right
    out[10] = look.clock.value;
    out[11] = along;
    out[12] = side.x;
    out[13] = side.z;
    out[14] = TOP[ground.surface.id] >>> 24; // what kind of ground it is (tones.js)
    out[15] = dent;
  }

  /**
   * Bring a pen to this point. `skew` slides the right end of the cross line forward, because a ski that
   * slides sideways is not square to the way it goes.
   */
  function drawTo(p, x, z, half, depth, bank, skew) {
    const moved = p.on ? Math.hypot(x - p.x, z - p.z) : 0;
    if (p.on && moved < 0.02) return;
    W.sample(x, z, ground);
    if (KEEPS[ground.surface.kind] !== true) {
      lift(p);
      return;
    }
    const w = half + RIM;
    p.along += p.on ? 0 : 1.7; // so no two lines have the same lumps
    corner(left, x - side.x * w - go.x * skew, z - side.z * w - go.z * skew, -w, half, depth, bank, p.along + moved);
    corner(right, x + side.x * w + go.x * skew, z + side.z * w + go.z * skew, w, half, depth, bank, p.along + moved);
    if (p.on) {
      if (p.piece < 0) p.piece = p.last = laid++;
      sent = Math.min(sent, p.piece);
      const o = (p.piece % PIECES) * PIECE;
      data.set(p.a, o);
      data.set(p.b, o + WIDE);
      data.set(left, o + WIDE * 2);
      data.set(right, o + WIDE * 3);
      // Sand is kept as a groove with a width below zero. All four corners agree, so no piece is half of each.
      if (ground.surface.kind === 'sand') for (let k = 0; k < 4; k++) data[o + WIDE * k + 7] *= -1;
      if (moved < STEP) return; // this piece is still growing
      if (dent > 0) again.add(p.piece, x, z);
      p.piece = -1;
    } else left[8] = right[8] = 0; // a line begins with nothing
    p.on = true;
    p.a.set(left);
    p.b.set(right);
    p.x = x;
    p.z = z;
    p.along += moved;
  }

  function lift(p) {
    if (p.last >= 0) {
      // A line ends as softly as it began.
      const o = (p.last % PIECES) * PIECE + WIDE * 2 + 8;
      data[o] = data[o + WIDE] = 0;
      sent = Math.min(sent, p.last);
    }
    p.on = false;
    p.piece = p.last = -1;
  }

  // ------------------------------------------------------------------------- what leaves a mark

  /** Old lines that come back into the real snow around you. Answers false if this one has to wait for the next turn. */
  const again = makeAgain(PIECES, (n, dig) => {
    const o = (n % PIECES) * PIECE;
    const e = o + WIDE * 2;
    const x0 = (data[o] + data[o + WIDE]) / 2;
    const z0 = (data[o + 2] + data[o + WIDE + 2]) / 2;
    const x1 = (data[e] + data[e + WIDE]) / 2;
    const z1 = (data[e + 2] + data[e + WIDE + 2]) / 2;
    if (!dig.fits((x0 + x1) / 2, (z0 + z1) / 2)) return false;
    const bank = data[e + 9];
    const far = Math.hypot(x1 - x0, z1 - z0);
    // As deep as it was. Most of the crumbs that flew have been blown away since.
    dig.touch((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0, 0, far / 2 + 0.05, Math.abs(data[e + 7]), data[e + 15], -bank * 0.25, 0.3, bank, 0.05, 0.03);
    return true;
  });

  /** `ski` is one of the two as it is drawn (body/feet.js). */
  function drawSki(s, foot, p, hit, { at, ski, tail }) {
    const load = ((foot < 0 ? s.loadL : s.loadR) * s.press) / 4.9; // 1 is standing still
    const back = V.ramp(tail, 0.08, 0.24); // tips in the air: then it is the bent tail that runs on the snow
    if (load < 0.08 || at.y - W.height(at.x, at.z) > 0.12 + 0.2 * back) {
      lift(p); // light on your feet: the snow hardly notices
      return;
    }
    const edge = Math.min(1, Math.abs(foot < 0 ? s.edgeL : s.edgeR));
    const straight = V.dot(ski.a, go);
    const out = V.dot(ski.a, side);
    const wide = Math.abs(out); // how far round the ski has come, as a sine
    const deep = s.surface === 2 ? 0.05 : 0;
    const half = (s.sand ? 0.075 : 0.05 - 0.018 * edge) + deep + SKI * Math.max(0, wide - 0.02) + 0.04 * hit;
    const line = 1 - V.ramp(half, 0.12, 0.5); // 1 a groove, 0 a scraped patch
    const cut = (s.sand ? 0.8 : 0.45 + 0.45 * edge + deep * 10) * Math.min(1, Math.sqrt(load));
    // The bank goes up on the side the ski slides to.
    const bank = V.clamp(-Math.sign(out) * Math.sign(straight) * (edge * 0.6 + wide * 3), -1, 1);
    const skew = SKI * straight * Math.sign(out) * V.ramp(wide, 0.12, 0.5);
    dent = depthOf(s, foot, hit);
    const on = V.mix(HEEL, -0.55, back);
    drawTo(p, at.x + ski.a.x * on, at.z + ski.a.z * on, half, cut * (0.45 + 0.55 * line) + hit, bank, skew);
  }

  /** A thin line under a glove, where you see that glove. */
  function combs(p, fist, drag, soft) {
    dent = soft === 0 ? 0 : 0.01 + 0.07 * soft;
    if (fist.y - W.height(fist.x, fist.z) > 0.2) lift(p); // on its way down, or up again
    else drawTo(p, fist.x, fist.z, 0.02, 0.8 * drag, 0, 0);
  }

  /** One mark as long as a ski, `off` to the right of (x, z), soft at both ends. */
  function mark(s, x, z, off, half, depth) {
    lift(spare);
    const snow = snowOf(s.surface);
    dent = snow === null ? 0 : 0.5 * (snow.flat + snow.hit);
    for (let i = 0; i <= 7; i++) {
      const k = i / 3.5 - 1; // -1 at the tail, 1 at the tip
      const d = depth * (1 - k * k) * (1 - k * k);
      drawTo(spare, x + s.r.x * off + s.f.x * k * 0.95, z + s.r.z * off + s.f.z * k * 0.95, half, d, 0, 0);
    }
    lift(spare);
  }

  /** Two dark dashes, where the skis pushed off the ground or came back to it. */
  function dashes(s, x, z, dig) {
    runs(s.f.x, s.f.y, s.f.z, s.n);
    mark(s, x, z, -FOOT, 0.055 + 0.03 * dig, 1.7 * dig);
    mark(s, x, z, FOOT, 0.055 + 0.03 * dig, 1.7 * dig);
  }

  // ------------------------------------------------------------------------------- every frame

  const was = { cuts: -1, mode: 0, x: 0, y: 0, z: 0 }; // the frame before: its speed is what you land with
  let hit = 0; // how deep the skis still sit after a landing
  let combing = 0; // the hand that draws the line: 0 the left one
  let off = true; // whether the skis were on something that keeps a track when they left it

  /** `pose` is the body as it is drawn: skis and gloves leave their marks where you see them. */
  function update(s, dt, pose) {
    const { v, n, base } = s;
    const { feet, arms } = pose;
    const soft = snowOf(s.surface) === null ? 0 : Math.min(1, snowOf(s.surface).flat / 0.17); // 1 in powder
    look.clock.value += dt;
    if (buffer.updateRanges.length === 0) sent = laid; // three has emptied it, so all of it is up
    if (s.cuts !== was.cuts) {
      for (let i = 0; i < pens.length; i++) lift(pens[i]); // put down somewhere else
    } else if (s.mode === 1 && off && s.airTime < 0.3 && v.y - was.y > 0.3 + dt * 18) {
      // Nothing but legs can speed you up that fast. Mark where the skis were when they left.
      const back = s.airTime + 0.95 / Math.max(3, Math.hypot(v.x, v.z));
      dashes(s, base.x - v.x * back, base.z - v.z * back, 0.8);
    } else if (s.mode === 0 && was.mode === 1) {
      const into = was.x * n.x + was.y * n.y + was.z * n.z;
      const drop = (into * into) / 19.6;
      hit = V.ramp(drop, 0, 2);
      if (drop > 0.12) {
        dashes(s, base.x, base.z, 0.6 + 0.4 * hit);
        mark(s, base.x, base.z, 0, 0.35 + 0.25 * hit, 0.5 + 0.7 * hit); // and the dent around them
      }
    }
    was.cuts = s.cuts;
    was.mode = s.mode;
    if (s.mode === 0) off = KEEPS[SURFACE_BY_ID[s.surface].kind] === true;
    else if (s.mode === 3) off = false;
    V.set(was, v.x, v.y, v.z);
    hit *= 1 - Math.min(1, dt / 0.09);

    const moving = s.speed > 0.3;
    const drag = s.mode === 0 && moving ? Math.max(s.dragL, s.dragR) : 0;
    for (let i = dig.follow(s.p.x, s.p.z) - 1; i >= 0; i--) again.look(dig.fresh[i], laid);
    again.work(dig);
    dig.begin();
    touch.press(s, hit, pose);
    dig.end();
    if (s.mode === 0) {
      if (moving) {
        runs(v.x, v.y, v.z, n);
        drawSki(s, -1, leftSki, hit, feet[0]);
        drawSki(s, 1, rightSki, hit, feet[1]);
      }
    } else {
      lift(leftSki);
      lift(rightSki);
    }
    const both = drag > 0 && Math.min(s.dragL, s.dragR) > 0.3;
    if (s.hand !== 0 && s.airTime < HAND) {
      // Going over one hand: the glove slides along under you (sim/handplant.js).
      const { fist } = arms[s.hand < 0 ? 0 : 1];
      runs(v.x, 0, v.z, n);
      dent = soft === 0 ? 0 : 0.01 + 0.07 * soft;
      drawTo(glove, fist.x, fist.z, 0.03, 0.9, 0, 0);
    } else if (drag > 0.3) {
      const hand = both || s.dragL > s.dragR ? 0 : 1;
      if (hand !== combing) lift(glove); // the other one now: a new line
      combing = hand;
      combs(glove, arms[hand].fist, drag, soft);
    } else lift(glove);
    if (both) combs(spare, arms[1].fist, drag, soft);
    else if (s.mode === 2 && moving && (s.p.y - W.height(s.p.x, s.p.z)) * n.y < 0.42) {
      // A fallen skier leaves a trough where they slide, and nothing where they bounce.
      runs(v.x, v.y, v.z, n);
      dent = soft === 0 ? 0 : 0.015 + 0.14 * soft;
      drawTo(spare, s.p.x, s.p.z, 0.24, 0.6, 0, 0);
    } else lift(spare);

    upload();
    loose.update(s, dt);
  }

  function upload() {
    if (sent === laid) return;
    const from = Math.max(sent, laid - PIECES);
    const start = from % PIECES;
    const count = laid - from;
    const tail = Math.min(count, PIECES - start);
    ranges[0].start = start * PIECE;
    ranges[0].count = tail * PIECE;
    ranges[1].count = (count - tail) * PIECE; // it starts again from 0
    const list = buffer.updateRanges;
    list.length = 0;
    list.push(ranges[0]);
    if (count > tail) list.push(ranges[1]);
    buffer.needsUpdate = true;
    geometry.setDrawRange(0, Math.min(laid, PIECES) * 6);
    if (laid >= PIECES) look.oldest.value = data[(laid % PIECES) * PIECE + 10];
  }

  function clear() {
    data.fill(0);
    for (let i = 0; i < pens.length; i++) lift(pens[i]);
    laid = sent = hit = 0;
    look.clock.value = 0;
    look.oldest.value = -100;
    buffer.updateRanges.length = 0;
    buffer.needsUpdate = true;
    geometry.setDrawRange(0, 6);
    loose.clear();
    dig.clear();
    touch.clear();
    again.clear();
  }

  return { update, clear };
}

/** Put something flat on the ground: drawn right after it, and under everything that stands on it. */
function lay(scene, geometry, material, name) {
  // Blended, but in the queue of solid things, so it can never end up on top of a ski or a boot.
  material.transparent = false;
  material.blending = THREE.CustomBlending;
  material.blendSrc = THREE.SrcAlphaFactor;
  material.blendDst = THREE.OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = THREE.ZeroFactor;
  material.blendDstAlpha = THREE.OneFactor;
  material.depthWrite = false;
  material.side = THREE.DoubleSide;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -8;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  scene.add(mesh);
  return mesh;
}

/** The normal of a surface with these small heights on it, worked out from neighbouring pixels. */
function tipped(height) {
  const n = normalViewGeometry;
  const px = dFdx(positionView);
  const py = dFdy(positionView);
  const r1 = cross(py, n);
  const r2 = cross(n, px);
  const det = dot(px, r1);
  const slope = r1.mul(dFdx(height)).add(r2.mul(dFdy(height))).mul(sign(det));
  return n.mul(abs(det)).sub(slope).normalize();
}

/** Meters across one pixel, for something measured in meters. */
const across = (x) => length(vec2(dFdx(x), dFdy(x)));

const SUN = Math.hypot(TO_SUN.x, TO_SUN.z);

function trackLook({ clock, oldest }) {
  const groove = attribute('groove', 'vec4');
  const laid = attribute('laid', 'vec2');
  const right = attribute('right', 'vec2');
  const made = attribute('made', 'vec2');
  const x = groove.x;
  const at = abs(x);
  const depth = groove.z;

  // Sand runs back in from both walls, and the banks blow flat.
  const sand = step(groove.y, 0);
  const wide = abs(groove.y).toVar();
  const open = saturate(clock.sub(laid.x).mul(sand).mul(SAND.fill)).oneMinus().toVar();
  // Deep snow breaks off along the edge, a little more here and a little less there.
  const ragged = mx_noise_float(vec2(laid.y.mul(4.3), sign(x).mul(5.1))).add(mx_noise_float(vec2(laid.y.mul(13), sign(x).mul(3.7))).mul(0.5));
  const half = wide.mul(open).add(ragged.mul(made.y).mul(sand.oneMinus()).mul(0.14)).toVar();
  const pixel = across(x).toVar();
  const wall = max(float(0.013), pixel.mul(0.8)).toVar();
  const lumps = mx_noise_float(vec2(laid.y.mul(9), x.mul(14))).mul(mix(float(0.9), 0.5, sand)).add(0.75).toVar();
  const high = max(groove.w.mul(sign(x)).mul(0.9).add(mix(float(SNOW.banks), SAND.banks, sand)), 0).mul(lumps).mul(open).toVar();
  const inside = (p) => smoothstep(half.add(wall), half.sub(wall), p).mul(smoothstep(0, 0.15, open));
  const ridge = (p) => exp(p.sub(half).sub(0.03).div(max(float(0.024), pixel.mul(0.7))).pow(2).negate()).mul(high);
  const in_ = inside(at).toVar();
  const up = ridge(at).toVar();

  // A sideways ski leaves scratches along its way instead of one clean groove.
  const patch = smoothstep(0.12, 0.4, wide).toVar();
  const scratch = mx_noise_float(vec2(x.mul(34), laid.y.mul(0.5))).mul(patch).toVar();

  // The shape of the groove across the way it runs, and how steep that is.
  const deep = mix(made.y, min(depth, 1).mul(0.02), sand).toVar();
  const bank = mix(max(made.y, 0.008).mul(0.9), 0.022, sand).toVar();
  const h = (p) => ridge(p).mul(bank).sub(inside(p).mul(deep));
  const e = max(float(0.004), pixel.mul(0.5)).toVar();
  const steep = h(at.add(e)).sub(h(at.sub(e))).div(e.mul(2)).mul(sign(x));
  // How high the wall toward the sun stands over this point.
  const toSun = dot(right, vec2(TO_SUN.x / SUN, TO_SUN.z / SUN)).toVar();
  const gap = max(half.sub(x.mul(sign(toSun))), 0.012);
  const shade = deep.add(bank.mul(0.5)).mul(in_).mul(abs(toSun)).div(gap);
  const shape = vec4(right.mul(steep.add(scratch.mul(0.12).mul(in_))), shade, up.mul(bank).sub(in_.mul(deep)));

  // One line is a gray shade. A hundred on top of each other are a worn rut, never a black hole.
  const dug = in_.mul(depth).mul(scratch.mul(0.35).add(1)).mul(mix(0.62, 0.32, patch));
  const pushed = min(up, 1).mul(depth.mul(0.7).add(0.2)).mul(in_.oneMinus());
  const edge = smoothstep(wide.add(RIM), wide.add(RIM - 0.025), at); // nothing left at the ribbon's edge
  const going = smoothstep(oldest, oldest.add(4), laid.x); // the oldest meters fade before they go
  const salt = step(made.x, (KIND.salt + KIND.sand) / 2);
  const plain = mix(mix(color(SAND.floor), color(SAND.saltFloor), salt), mix(color(SAND.bank), color(SAND.saltBank), salt), saturate(pushed.div(max(dug.add(pushed), 0.001))));
  const m = snowLook(vec4(plain, made.x.div(127)), plain, shape);
  sinks(m);
  const there = mix(saturate(max(in_, up.mul(1.6))).mul(smoothstep(0, 0.12, depth)), saturate(dug.add(pushed)), sand);
  // Around the skier the snow itself has the groove.
  const real = around(positionWorld.xz).mul(step(made.x, KIND.powder + 0.5)).mul(step(0.0001, made.y));
  m.opacityNode = there.mul(edge).mul(going).mul(real.oneMinus());
  return m;
}

// ------------------------------------------------------------------------------------ loose sand

const COLS = 11;
const ROWS = 19;
const HALF = 2.3; // meters to each side of you
const ABOVE = 3.4; // meters up the hill
const BELOW = 3; // and down it

/**
 * A sheet of darker sand on its way down, with you on it. It spreads out from under the skis, runs a
 * little faster than you do, and breaks into pieces that slow down and lie still when the ride is over.
 */
function makeLooseSand(scene) {
  const flow = uniform(0); // meters it has slid past you
  const here = uniform(0); // 0 nothing, 1 all of it
  const whole = uniform(1); // 0 broken into crumbs

  const count = COLS * ROWS;
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const spot = new Float32Array(count * 2); // meters across the sheet and down it
  const index = [];
  for (let i = 0; i < ROWS; i++) {
    for (let j = 0; j < COLS; j++) {
      const k = i * COLS + j;
      spot[k * 2] = (j / (COLS - 1) - 0.5) * 2 * HALF;
      spot[k * 2 + 1] = (i / (ROWS - 1)) * (ABOVE + BELOW) - ABOVE;
      if (i < ROWS - 1 && j < COLS - 1) index.push(k, k + 1, k + COLS, k + 1, k + COLS + 1, k + COLS);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('spot', new THREE.BufferAttribute(spot, 2));
  geometry.setIndex(index);
  geometry.setDrawRange(0, 3);
  lay(scene, geometry, looseLook(flow, here, whole), 'loose sand');

  const at = { x: 0, z: 0, dx: -1, dz: 0, speed: 0 };
  const ground = W.makeSample();

  function update(s, dt) {
    const riding = s.slab > 0 && s.sand && s.mode === 0;
    if (!riding && here.value === 0) return;
    if (riding) {
      if (here.value === 0) {
        at.x = s.base.x;
        at.z = s.base.z;
        whole.value = 1;
      }
      const k = V.share(dt, 0.1);
      at.x += (s.base.x - at.x) * k + s.v.x * dt * (1 - k);
      at.z += (s.base.z - at.z) * k + s.v.z * dt * (1 - k);
      at.speed = Math.max(1.2, s.speed);
      here.value = V.toward(here.value, 1, dt * 4);
      whole.value = V.toward(whole.value, V.ramp(s.slab, 0.1, 0.6), dt * 4);
    } else {
      // You have left it, or it has run out. It slides on without you and falls apart.
      at.speed = Math.max(0, at.speed - 5 * dt);
      at.x += at.dx * at.speed * dt;
      at.z += at.dz * at.speed * dt;
      whole.value = V.toward(whole.value, 0, dt * 1.4);
      here.value = V.toward(here.value, 0, dt * 0.7);
    }
    flow.value += dt * (0.5 + 0.16 * at.speed);
    W.sample(at.x, at.z, ground);
    const steep = Math.hypot(ground.nx, ground.nz);
    if (steep > 0.08) {
      const k = V.share(dt, 0.15);
      at.dx += (ground.nx / steep - at.dx) * k;
      at.dz += (ground.nz / steep - at.dz) * k;
    }
    const p = position.array;
    const l = 1 / (Math.hypot(at.dx, at.dz) || 1);
    const dx = at.dx * l;
    const dz = at.dz * l;
    for (let k = 0; k < count; k++) {
      const a = spot[k * 2] * (0.45 + 0.55 * here.value);
      const b = spot[k * 2 + 1] * (0.45 + 0.55 * here.value) * ground.ny;
      const x = at.x - dz * a + dx * b;
      const z = at.z + dx * a + dz * b;
      p[k * 3] = x;
      p[k * 3 + 1] = W.height(x, z) + 0.02;
      p[k * 3 + 2] = z;
      normal.setXYZ(k, ground.nx, ground.ny, ground.nz);
    }
    position.needsUpdate = normal.needsUpdate = true;
    geometry.setDrawRange(0, here.value > 0 ? Infinity : 3); // never nothing, so the material is ready
  }

  return {
    update,
    clear() {
      here.value = 0;
      geometry.setDrawRange(0, 3);
    },
  };
}

function looseLook(flow, here, whole) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 });
  const spot = attribute('spot', 'vec2');
  const sand = vec2(spot.x, spot.y.sub(flow)); // stays with the sand while the sheet stays with you
  const streaks = mx_noise_float(sand.mul(vec2(6, 0.9))).toVar();
  const clods = mx_noise_float(sand.mul(vec2(9, 4)).add(7.3)).toVar();
  const big = mx_noise_float(sand.mul(1.7).add(3.1)).toVar();

  // Lobes at the front, ragged sides, and at the end holes that grow until only crumbs are left.
  const sides = float(HALF).sub(abs(spot.x));
  const ends = min(spot.y.add(ABOVE), float(BELOW).sub(spot.y).mul(0.8));
  const inside = smoothstep(0, 0.14, min(sides, ends).add(big.mul(0.5)).add(streaks.mul(0.25)).sub(0.45));
  const holes = smoothstep(0, 0.12, big.add(clods.mul(0.5)).add(whole.mul(1.7)).sub(0.75));

  const close = saturate(float(1.6).sub(across(spot.x).div(0.05)));
  m.normalNode = tipped(streaks.mul(0.035).add(clods.mul(0.02)).mul(inside.mul(holes)).mul(close));
  m.colorNode = mix(color(0x574d43), color(0x857a6d), saturate(streaks.mul(0.6).add(clods.mul(0.3)).add(0.5)));
  m.opacityNode = inside.mul(holes).mul(smoothstep(0, 0.35, here)).mul(0.95);
  return m;
}
