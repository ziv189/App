// Flags on masts that are only there to look at: long ones, tied along their whole edge, in the color of a lane, and the small
// ones on the stands. The graphics chip moves all of them, in the same wind as everything else (real/wind.js).

import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraViewMatrix, float, normalView, normalize, positionGeometry, positionWorld, saturate, sin, uv, varying, vec3, vec4 } from 'three/tsl';
import { reaches, SUN, TO_SUN } from '../real/light.js';
import { surface, sheetOf } from '../real/things-look.js';
import { gustAt, WAY, wind } from '../real/wind.js';

const ACROSS = 7;
const DOWN = 3;

/** `flags`: { x, y, z: where its upper corner is tied, long: away from the mast, deep: down along it, tint }. */
export function makeFlags(flags) {
  if (!flags.length) return null;
  const places = [];
  const cloth = []; // how far along it, how far down it, how long it is, a number of its own
  const spots = [];
  const tints = [];
  const index = [];
  flags.forEach((f, n) => {
    const first = places.length / 3;
    for (let j = 0; j <= DOWN; j++) {
      for (let i = 0; i <= ACROSS; i++) {
        places.push(f.x, f.y - (f.deep * j) / DOWN, f.z);
        cloth.push(i / ACROSS, j / DOWN, f.long, n * 1.9);
        spots.push((i / ACROSS) * f.long, (j / DOWN) * f.deep);
        tints.push(...f.tint);
        if (!i || !j) continue;
        const k = first + j * (ACROSS + 1) + i;
        index.push(k - ACROSS - 2, k - 1, k - ACROSS - 1, k - ACROSS - 1, k - 1, k);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  g.setAttribute('cloth', new THREE.Float32BufferAttribute(cloth, 4));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(spots, 2));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(tints, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  g.boundingSphere.radius += 4;

  const c = attribute('cloth', 'vec4');
  const way = vec3(WAY.x, 0, WAY.z);
  const side = vec3(-WAY.z, 0, WAY.x);
  const gust = gustAt(positionGeometry).mul(0.6).add(0.35).toVar();
  const t = wind.clock.mul(gust.mul(5).add(4)).add(c.w);
  const beat = c.x.mul(5.5).add(c.y.mul(1.3)).sub(t).toVar();
  const look = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  look.positionNode = Fn(() => {
    const out = c.x.mul(c.z);
    const droops = c.x.mul(c.x).mul(c.z).mul(float(0.75).sub(gust.mul(0.6)));
    return positionGeometry.add(way.mul(out.mul(gust.mul(0.25).add(0.74)))).add(side.mul(sin(beat).mul(c.x).mul(0.20).mul(c.z.add(0.4)))).sub(vec3(0, droops, 0));
  })();
  const faces = varying(side.add(way.mul(sin(beat.add(1.57)).mul(-0.75).mul(c.x))).add(vec3(0, 0.1, 0)));
  const s = surface({ at: uv().div(0.5), what: vec4(float(sheetOf.weave).div(255), 0, 0, 0), paint: vec4(attribute('tint', 'vec3').sqrt(), 1) });
  look.colorNode = s.color;
  look.normalNode = normalize(cameraViewMatrix.mul(vec4(normalize(faces), 0)).xyz);
  look.roughnessNode = float(0.95);
  // They are thin, so sun and sky shine through them, and take on more of their color on the way.
  look.emissiveNode = Fn(() => {
    const sun = cameraViewMatrix.transformDirection(vec3(TO_SUN.x, TO_SUN.y, TO_SUN.z));
    const through = s.color.mul(s.color.add(0.3));
    return through.mul(vec3(...SUN)).mul(saturate(normalView.dot(sun).negate()).mul(0.7).add(0.3)).mul(reaches(positionWorld).x).mul(0.22).add(s.color.mul(0.14));
  })();
  const mesh = new THREE.Mesh(g, look);
  mesh.name = 'flags';
  return mesh;
}
