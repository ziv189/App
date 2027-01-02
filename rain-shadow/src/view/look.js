// How the ground looks. Snow is real snow (real/snow.js) and sand real sand (real/sand.js). Everything else, like rock, tin and
// concrete, has one color with spots. And how the graphics chip gets from the numbers of the rings (rings.js) to points in
// the world.

import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, attribute, cameraProjectionMatrix, clamp, float, instanceIndex, int, length, max, min, mix, modelWorldMatrix, mx_noise_float, normalLocal,
  normalWorldGeometry, positionGeometry, positionView, positionWorld, saturate, smoothstep, sqrt, storage, texture, uint, uintBitsToFloat, uniform,
  uniformArray, unpackSnorm2x16, unpackUnorm4x8, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';
import { FADE, RINGS, SIDE, stepOf } from './rings.js';
import { NEAR } from './soft.js';
import { hollow } from './slump.js';
import { snowLook } from './real/snow.js';
import { field, WIDE as DUG } from './real/snowdig.js';

/**
 * Places are counted from the nearest point like this, in meters, because a graphics chip has too few digits for lines
 * of a few centimeters that are kilometers away from zero. Every pattern below repeats after 80 m, so it never shows.
 */
export const ORIGIN = 80;

// ------------------------------------------------------------------------------------------ paint

/**
 * For everything that isn't snow. `tone` is color and kind (tones.js). Nothing in the world is one even color: it is a little
 * lighter here and darker there, and where something stands upright water has run down it. Sand does the rest itself
 * (real/sand.js).
 */
export const paint = (tone) => Fn(() => {
  const plain = tone.xyz.mul(tone.xyz).toVar();
  If(tone.w.greaterThan(38 / 127), () => {
    const p = positionWorld;
    const wall = smoothstep(0.6, 0.3, normalWorldGeometry.y).toVar();
    const spots = mx_noise_float(p.mul(0.45)).mul(0.5).add(mx_noise_float(p.mul(vec3(2.3, mix(float(2.3), 0.35, wall), 2.3))).mul(0.5));
    plain.mulAssign(spots.mul(0.28).add(1));
  });
  return plain;
})();

// ---------------------------------------------------------------------------------------- materials

const tone = varyingProperty('vec4', 'vTone');
/** The last byte of a tone: its kind, 0 to 1, and one bit more. */
const kindOf = (byte) => byte.mul(255 / 127).min(1);

/**
 * For everything that was worked out ahead of time: a place, a slope and a tone for every point (nets.js). What is soft
 * sinks half a meter into the ground around the skier, `middle`, because there the rings draw it themselves.
 */
export function netLook(skier) {
  const look = snowLook(tone, paint(tone));
  look.positionNode = Fn(() => {
    const own = attribute('tone', 'vec4');
    const soft = own.w.greaterThan(0.501);
    tone.assign(vec4(own.xyz, kindOf(own.w.sub(soft.select(128 / 255, 0)))));
    const at = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xz.sub(skier);
    const off = max(abs(at.x), abs(at.y));
    return positionGeometry.sub(vec3(0, soft.select(smoothstep(NEAR + 4, NEAR, off).mul(0.5), 0), 0));
  })();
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
 *
 * Inside the finest net of that list lie FINER more, with points 12 and 6 cm apart. Nobody works those out: the chip
 * bends a smooth surface through the points that are there already, and lets it down where skis have pressed the snow in
 * (real/snowdig.js).
 */
export const FINER = 2;

export function ringLook(rings) {
  const list = new THREE.StorageBufferAttribute(rings.whole, 4);
  const points = storage(list, 'uvec4', rings.whole.length / 4).toReadOnly();
  const count = RINGS + FINER;
  /** For each net its first point, how far apart they are, and whether there is a coarser one to turn into. */
  const nets = uniformArray(Array.from({ length: count }, (_, n) => new THREE.Vector4(0, 0, stepOf(n - FINER), n < count - 1 ? 1 : 0)), 'vec4');
  const first = uniform(0, 'uint');
  const origin = uniform(new THREE.Vector2());
  const middle = uniform(new THREE.Vector2()); // where the skier is, counted from the origin
  const look = snowLook(tone, paint(tone));

  /** Point (i, j) of a net from the list: how high, which way it slopes, and its tone. */
  function kept(ring, i, j) {
    const own = points.element(slot(ring, i, j)).toVar();
    return { y: uintBitsToFloat(own.x), slope: unpackSnorm2x16(own.y), tone: unpackUnorm4x8(own.z) };
  }
  /** The same for a net that is finer than the list, `by` times halved. */
  function bent(by, i, j) {
    const mask = int(1).shiftLeft(by).sub(1).toVar();
    const I = i.shiftRight(by).toVar();
    const J = j.shiftRight(by).toVar();
    const f = vec2(float(i.bitAnd(mask)), float(j.bitAnd(mask))).div(float(mask.add(1))).toVar();
    const ring = int(0);
    // Through four points in a row goes one smooth curve (Catmull and Rom), and through four of those another one.
    const weights = (u) => [
      u.mul(u.mul(float(2).sub(u)).sub(1)).mul(0.5), u.mul(u).mul(u.mul(3).sub(5)).add(2).mul(0.5),
      u.mul(u.mul(float(4).sub(u.mul(3))).add(1)).mul(0.5), u.mul(u).mul(u.sub(1)).mul(0.5),
    ].map((w) => w.toVar());
    const wx = weights(f.x);
    const wz = weights(f.y);
    const y = float(0).toVar();
    const low = float(1e9).toVar();
    const high = float(-1e9).toVar();
    for (let b = 0; b < 4; b++) {
      for (let a = 0; a < 4; a++) {
        const h = uintBitsToFloat(points.element(slot(ring, I.add(a - 1), J.add(b - 1))).x).toVar();
        y.addAssign(h.mul(wx[a]).mul(wz[b]));
        if (a > 0 && a < 3 && b > 0 && b < 3) {
          low.assign(min(low, h));
          high.assign(max(high, h));
        }
      }
    }
    // At a crest or beside a ditch the curve would swing too far.
    y.assign(clamp(y, low.sub(0.012), high.add(0.012)));
    const four = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => kept(ring, I.add(a), J.add(b)));
    const even = (key) => mix(mix(four[0][key], four[1][key], f.x), mix(four[2][key], four[3][key], f.x), f.y);
    return { y, slope: even('slope'), tone: even('tone') };
  }

  // Handed on to the pixels by name. three.js works out normals apart from the rest and would throw a plain variable away.
  const slope = varyingProperty('vec2', 'vSlope');
  look.positionNode = Fn(() => {
    const net = int(uint(instanceIndex).add(first)).toVar();
    const shape = nets.element(net).toVar();
    const i = int(shape.x).add(int(positionGeometry.x)).toVar();
    const j = int(shape.y).add(int(positionGeometry.z)).toVar();
    const x = float(i).mul(shape.z).sub(origin.x).toVar();
    const z = float(j).mul(shape.z).sub(origin.y).toVar();
    const off = max(abs(x.sub(middle.x)), abs(z.sub(middle.y))).toVar();
    const k = saturate(off.div(shape.z).sub(FADE[0]).div(FADE[1] - FADE[0])).mul(shape.w).toVar();

    // The point itself, and the two beside it in the next coarser net: that one has a point here, or on both sides of here.
    const y = float(0).toVar();
    const paint_ = vec4(0).toVar();
    const turn_ = (own, a, b) => {
      y.assign(mix(own.y, a.y.add(b.y).mul(0.5), k));
      slope.assign(mix(own.slope, a.slope.add(b.slope).mul(0.5), k));
      paint_.assign(mix(own.tone, a.tone.add(b.tone).mul(0.5), k));
    };
    const [ia, ja, ib, jb] = [i.shiftRight(1), j.shiftRight(1), i.add(1).shiftRight(1), j.add(1).shiftRight(1)].map((v) => v.toVar());
    If(net.greaterThanEqual(FINER), () => {
      const ring = net.sub(FINER).toVar();
      const next = int(shape.w).add(ring).toVar();
      turn_(kept(ring, i, j), kept(next, ia, ja), kept(next, ib, jb));
    }).ElseIf(net.equal(1), () => {
      turn_(bent(int(1), i, j), kept(int(0), ia, ja), kept(int(0), ib, jb));
    }).Else(() => {
      turn_(bent(int(2), i, j), bent(int(1), ia, ja), bent(int(1), ib, jb));
    });

    normalLocal.assign(vec3(slope.x, sqrt(max(slope.dot(slope).oneMinus(), 0.0001)), slope.y));
    tone.assign(vec4(paint_.xyz, kindOf(paint_.w)));
    // Skis press the snow down, and throw it up beside them. A coarse net only knows how deep it is around a point.
    const level = mix(float(net), float(net).add(1), k).add(1.68);
    const dug = texture(field).sample(vec2(x, z).div(DUG)).level(level).w.mul(smoothstep(6.6, 5.2, off));
    return vec3(x, y.add(dug).sub(hollow(vec3(x.add(origin.x), 0, z.add(origin.y))).y), z);
  })();
  // Everything that was built on the ground wins against it where both are at the same place, and so do skis: the ground hides
  // things as if it were a hundredth further away. The chip's own offset (polygonOffset) grows with the slope of a triangle.
  // On a crest, seen along its surface, that put the ground behind the sky, and the sky shone through in rows of dots.
  look.vertexNode = Fn(() => {
    const at = cameraProjectionMatrix.mul(vec4(positionView, 1)).toVar();
    const far = max(at.w, 0.1);
    return vec4(at.xy, at.z.mul(max(far.div(far.add(0.4)), 1 / 1.01)), at.w);
  })();
  return { look, list, at: nets.array, first, origin, middle };
}
