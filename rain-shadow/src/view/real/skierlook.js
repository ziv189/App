// What the clothes are made of: black shell fabric on snow, white on sand. Black cloth is never a hole (p.18). It is a little
// blue from the sky, and where you look along it, tiny hairs and coating catch the light. Snow sticks to it in lumps.

import * as THREE from 'three/webgpu';
import {
  attribute, cross, dot, faceDirection, float, max, mix, normalize, positionViewDirection, saturate, select, smoothstep, sqrt, texture, transformNormalToView, uniform, uv, varying, vec2, vec3, Fn,
} from 'three/tsl';
import { edged } from './skieredge.js';

const TILE = 24; // millimeters of cloth on one tile of the weave
const SHEET = 2048; // millimeters, and pixels, across the sheet of everything sewn

/** A little picture of woven thread, with a stronger one every few: how each spot is tilted. */
function weave() {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  const high = (x, y) => {
    const a = (x / n) * Math.PI * 2;
    const b = (y / n) * Math.PI * 2;
    const twill = Math.sin(a * 16 + b * 16) * 0.5 + Math.sin(a * 32) * Math.sin(b * 32) * 0.5;
    return twill + 1.6 * (Math.max(0, Math.cos(a * 4)) ** 24 + Math.max(0, Math.cos(b * 4)) ** 24);
  };
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
    data[i] = 128 - 26 * (high(x + 0.5, y) - high(x - 0.5, y));
    data[i + 1] = 128 + 26 * (high(x, y + 0.5) - high(x, y - 0.5));
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** How much of the cloth is white with snow where the sheet says `where` it catches first, if `much` of it, 0 to 1, is. */
// Grains first, then a dusting with soft edges. Even at its most some cloth still shows.
export const covered = (where, much) => smoothstep(0, 0.55, where.sub(much.mul(0.85).oneMinus())).mul(smoothstep(0, 0.02, much)).mul(1.25).min(0.95);
export const SNOW = vec3(0.86, 0.88, 0.92);

/**
 * `folds`: a texture for each of the three poses. Red and green say how the cloth is tilted, blue how much sky it sees, the
 * last one where snow catches. `sewn`: seams, pockets and zipper: tilt, how much rougher, how much lighter.
 * `snow`: how much sticks to legs, arms, front and back.
 */
export function clothLook(cloth, folds, sewn, snow) {
  const white = uniform(0);
  const m = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, metalness: 0 });
  m.positionNode = cloth.position;

  const part = attribute('part', 'vec4');
  const rest = part.x.add(part.y).add(part.z).add(part.w).oneMinus().max(0);
  const mixed = varying(vec2(part.dot(cloth.limbs.deep).add(rest.mul(cloth.trunk.deep)), part.dot(cloth.limbs.long).add(rest.mul(cloth.trunk.long))), 'clothPose');
  const fold = Fn(() => {
    const k = mixed.toVar();
    const at = uv();
    const a = texture(folds[0], at);
    const b = texture(folds[1], at);
    const c = texture(folds[2], at);
    return a.mul(k.x.add(k.y).oneMinus().max(0)).add(b.mul(k.x)).add(c.mul(k.y)).div(max(k.x.add(k.y), 1));
  })().toVar('fold');
  const stitch = texture(sewn, uv()).sub(128 / 255).mul(2).toVar('stitch');
  const thread = texture(weave(), uv().mul(SHEET / TILE)).xy.sub(128 / 255).mul(2);

  // Most of it lies low on the legs and where the arms end, and on the side that was down.
  const limb = varying(vec2(saturate(part.x.add(part.y)), saturate(part.z.add(part.w))), 'clothLimb');
  const ahead = varying(attribute('ahead', 'vec4').x, 'clothAhead');
  const much = limb.x.mul(snow.x).add(limb.y.mul(snow.y)).add(saturate(limb.x.add(limb.y).oneMinus()).mul(mix(snow.w, snow.z, ahead)));
  const snowy = covered(fold.w, much).toVar('snowy');

  m.normalNode = Fn(() => {
    const t = fold.xy.mul(2).sub(1).add(stitch.xy.add(thread.mul(0.35)).mul(snowy.mul(0.8).oneMinus())).toVar();
    const n = normalize(cloth.out).toVar();
    const a = normalize(cloth.along.sub(n.mul(dot(n, cloth.along)))).toVar();
    const up = cross(n, a);
    const z = sqrt(saturate(dot(t, t).oneMinus()).max(0.04));
    // The inside shows where the cloth as a whole turns away. Asking the triangle would let thin slivers in a fold flash.
    const inside = dot(transformNormalToView(n), positionViewDirection).lessThan(-0.12).and(faceDirection.lessThan(0));
    return transformNormalToView(normalize(a.mul(t.x).add(up.mul(t.y)).add(n.mul(z)))).mul(select(inside, -1, 1));
  })();
  const cloth_ = mix(vec3(0.0085, 0.0104, 0.0132), vec3(0.62, 0.61, 0.59), white).mul(stitch.w.mul(mix(1.6, 0.5, white)).add(1).max(0.2));
  m.colorNode = mix(cloth_, SNOW, snowy);
  m.roughnessNode = mix(stitch.z.mul(0.9).add(0.72).clamp(0.3, 1), 0.95, snowy);
  m.aoNode = mix(0.22, 1, fold.z); // some light always finds its way through cloth
  m.specularIntensityNode = mix(0.34, 0.6, white); // woven, not leather: hardly any mirror in it
  m.sheenNode = mix(vec3(0.040, 0.038, 0.042), vec3(0.1), white).mul(snowy.oneMinus());
  m.sheenRoughnessNode = float(0.42);
  const bare = snowy.mul(0.5).oneMinus();
  edged(m, fold.z, { sky: mix(0.34, 0.1, white).mul(bare), sun: mix(1.9, 2, white).mul(bare), thin: float(2.4), shiny: 0.35 });
  return { material: m, white };
}
