// Soft edges for things full of holes, like needles. The picture is drawn with four samples for every pixel. Instead of
// being there or not, a spot of needles takes one, two, three or all four of them, so edges are soft, what is behind shines
// through, and nothing has to be sorted. The fourth number of the picture stays free for whoever needs it (film.js).
//
// It also shares out the samples between two kinds of the same tree while one turns into the other: what one of them takes,
// the other one leaves. So nothing flickers and nothing is ever missing.

import * as THREE from 'three/webgpu';
import { fract, hash, interleavedGradientNoise, nodeObject, screenCoordinate, uint } from 'three/tsl';

const ALL = 15; // four samples

class SampleMask extends THREE.Node {
  static get type() {
    return 'SampleMask';
  }

  constructor(mask) {
    super('void');
    this.mask = mask;
  }

  generate(builder) {
    const mask = this.mask.build(builder, 'uint');
    const name = builder.getBuiltin('sample_mask', 'mask', 'u32', 'output');
    builder.addLineFlowCode(`output.${name} = ${mask}`, this);
  }
}

/**
 * A number from 0 to 1 that is different for every pixel, and very different for neighbors, so a soft edge looks even. A
 * little real chance in it breaks the pattern, or a tree that dissolves would look like a net.
 */
const speck = (k) => {
  const chance = hash(uint(screenCoordinate.x).add(uint(screenCoordinate.y).mul(4099)).add(k * 7919));
  return fract(interleavedGradientNoise(screenCoordinate.xy.add(k * 5.588)).add(chance.mul(0.5)));
};

/** `share` of the four samples, 0 to 1. Which ones changes from pixel to pixel, and so does how the rest is rounded. */
const some = (share, k) => {
  const n = uint(share.mul(4).add(speck(k).mul(0.998))).min(4);
  const turn = uint(speck(k + 1).mul(3.999)).toVar();
  const bits = uint(1).shiftLeft(n).sub(1).toVar();
  return bits.shiftLeft(turn).bitOr(bits.shiftRight(uint(4).sub(turn))).bitAnd(ALL);
};

/**
 * Call it inside the function of a color. `there` is how much of a pixel is covered. `first` is the share this kind has of its
 * samples, and `second` the share of the other kind that has to leave them free: 1 and 0 if there is no other kind.
 */
export function cover(there, first = null, second = null) {
  const mask = some(there, 1).toVar();
  if (first) mask.assign(mask.bitAnd(some(first, 5)));
  if (second) mask.assign(mask.bitAnd(some(second, 5).bitXor(ALL)));
  mask.equal(0).discard();
  nodeObject(new SampleMask(mask)).toStack();
}
