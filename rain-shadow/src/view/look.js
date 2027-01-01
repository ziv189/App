// How the ground looks: one gray paint for everything you can ski on, with lines on it that make speed readable. And how
// the graphics chip gets from the numbers of the rings (rings.js) to points in the world.

import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, clamp, dFdx, dFdy, float, fract, instanceIndex, int, length, max, mix, normalLocal, normalWorldGeometry,
  modelWorldMatrix, positionGeometry, positionLocal, positionView, saturate, sin, smoothstep, sqrt, storage, uint, uintBitsToFloat, uniform,
  uniformArray, unpackSnorm2x16, unpackUnorm4x8, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';
import { FADE, RINGS, SIDE, stepOf } from './rings.js';
import { NEAR } from './soft.js';
import { hollow } from './slump.js';

/**
 * Places are counted from the nearest point like this, in meters, because a graphics chip has too few digits for lines
 * of a few centimeters that are kilometers away from zero. Every pattern below repeats after 80 m, so it never shows.
 */
export const ORIGIN = 80;
const turn = (Math.PI * 2) / ORIGIN;

// ------------------------------------------------------------------------------------------ paint

/** Lines that never get thinner than a pixel. They fade instead, so nothing sparkles far away. */
const lines = /*@__PURE__*/ Fn(
  ([at, width]) => {
    const spread = max(length(vec2(dFdx(at), dFdy(at))), float(1e-6)).toVar();
    const drawn = clamp(width, spread, float(0.5)).toVar();
    const soft = spread.mul(1.5).toVar();
    const saw = fract(at).mul(2).sub(1).abs().oneMinus();
    const line = smoothstep(drawn.add(soft), drawn.sub(soft), saw).mul(saturate(width.div(drawn)));
    return mix(line, width, saturate(spread.mul(2).sub(1)));
  },
  { at: 'float', width: 'float', return: 'float' },
);

/**
 * `tone` is color and sand (tones.js). Snow and what people built get a grid of 1 m and 5 m, and walls a line for every
 * meter of height. Sand gets ripples across the wind, which blows from the east, and a line every 2.5 m up the face.
 */
export function paint(tone) {
  const p = positionLocal;
  const far = length(positionView).toVar();
  const z = p.z.add(2.5); // no line straight down the middle of Pour
  const up = normalWorldGeometry.y;
  const meter = max(max(lines(p.x, float(0.03)), lines(z, float(0.03))), lines(p.y, float(0.03)).mul(smoothstep(0.45, 0.25, up)));
  const five = max(lines(p.x.div(5), float(0.016)), lines(z.div(5), float(0.016)));
  const grid = max(meter.mul(smoothstep(42, 12, far)).mul(0.45), five.mul(smoothstep(260, 80, far)).mul(0.8));

  const wobble = sin(p.z.mul(turn * 7)).mul(0.5).add(sin(p.z.mul(turn * 22).add(p.x.mul(turn * 4))).mul(0.16));
  const ripple = lines(p.x.add(wobble).mul(2.1), float(0.16)).mul(smoothstep(46, 10, far)).mul(0.42);
  const height = lines(p.y.add(1.1).div(2.5), float(0.03)).mul(smoothstep(320, 60, far)).mul(0.5);

  const line = mix(grid, max(ripple, height), tone.w);
  return tone.xyz.mul(tone.xyz).mul(line.mul(0.65).oneMinus());
}

// ---------------------------------------------------------------------------------------- materials

const tone = varyingProperty('vec4', 'vTone');
/** The last byte of a tone: how much sand there is, and one bit more. */
const sandOf = (byte) => byte.mul(255 / 127).min(1);

/**
 * For everything that was worked out ahead of time: a place, a slope and a tone for every point (nets.js). What is soft
 * sinks half a meter into the ground around the skier, `middle`, because there the rings draw it themselves.
 */
export function netLook(skier) {
  const look = new THREE.MeshLambertNodeMaterial();
  look.positionNode = Fn(() => {
    const own = attribute('tone', 'vec4');
    const soft = own.w.greaterThan(0.501);
    tone.assign(vec4(own.xyz, sandOf(own.w.sub(soft.select(128 / 255, 0)))));
    const at = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xz.sub(skier);
    const off = max(abs(at.x), abs(at.y));
    return positionGeometry.sub(vec3(0, soft.select(smoothstep(NEAR + 4, NEAR, off).mul(0.5), 0), 0));
  })();
  look.colorNode = paint(tone);
  return look;
}

const WRAP = SIDE - 1;
/** Where point (i, j) of a net is kept: the same as `slot` in rings.js. */
const slot = (ring, i, j) => ring.mul(SIDE * SIDE)
  .add(i.bitAnd(WRAP).shiftRight(3).shiftLeft(10)).add(j.bitAnd(WRAP).shiftRight(3).shiftLeft(6))
  .add(i.bitAnd(7).shiftLeft(3)).add(j.bitAnd(7));

/**
 * The rings. A point only knows its number in the net, from 0 to CELLS each way. Which net it belongs to is the number of
 * the copy being drawn, and the rest comes out of one long list of numbers.
 */
export function ringLook(rings) {
  const list = new THREE.StorageBufferAttribute(rings.whole, 4);
  const points = storage(list, 'uvec4', rings.whole.length / 4).toReadOnly();
  /** For each net its first point, how far apart they are, and whether there is a coarser one to turn into. */
  const nets = uniformArray(Array.from({ length: RINGS }, (_, n) => new THREE.Vector4(0, 0, stepOf(n), n < RINGS - 1 ? 1 : 0)), 'vec4');
  const first = uniform(0, 'uint');
  const origin = uniform(new THREE.Vector2());
  const middle = uniform(new THREE.Vector2()); // where the skier is, counted from the origin
  const look = new THREE.MeshLambertNodeMaterial();
  look.positionNode = Fn(() => {
    const ring = int(uint(instanceIndex).add(first)).toVar();
    const net = nets.element(ring).toVar();
    const i = int(net.x).add(int(positionGeometry.x)).toVar();
    const j = int(net.y).add(int(positionGeometry.z)).toVar();
    const x = float(i).mul(net.z).sub(origin.x).toVar();
    const z = float(j).mul(net.z).sub(origin.y).toVar();
    const own = points.element(slot(ring, i, j)).toVar();
    // The next coarser net has a point here, or on both sides of here.
    const next = int(net.w).add(ring);
    const a = points.element(slot(next, i.shiftRight(1), j.shiftRight(1))).toVar();
    const b = points.element(slot(next, i.add(1).shiftRight(1), j.add(1).shiftRight(1))).toVar();
    const off = max(abs(x.sub(middle.x)), abs(z.sub(middle.y))).div(net.z);
    const k = saturate(off.sub(FADE[0]).div(FADE[1] - FADE[0])).mul(net.w).toVar();

    const slope = mix(unpackSnorm2x16(own.y), unpackSnorm2x16(a.y).add(unpackSnorm2x16(b.y)).mul(0.5), k).toVar();
    normalLocal.assign(vec3(slope.x, sqrt(max(slope.dot(slope).oneMinus(), 0.0001)), slope.y));
    const paint_ = mix(unpackUnorm4x8(own.z), unpackUnorm4x8(a.z).add(unpackUnorm4x8(b.z)).mul(0.5), k).toVar();
    tone.assign(vec4(paint_.xyz, sandOf(paint_.w)));
    const y = mix(uintBitsToFloat(own.x), uintBitsToFloat(a.x).add(uintBitsToFloat(b.x)).mul(0.5), k);
    return vec3(x, y.sub(hollow(vec3(x.add(origin.x), 0, z.add(origin.y))).y), z);
  })();
  look.colorNode = paint(tone);
  // Everything that was built on the ground wins against it where both are at the same place, and so do skis.
  look.polygonOffset = true;
  look.polygonOffsetFactor = 2;
  look.polygonOffsetUnits = 16000;
  return { look, list, at: nets.array, first, origin, middle };
}
