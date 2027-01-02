// Everything on the skier that isn't cloth: helmet, goggles, neck warmer, gloves, poles, boots, bindings and skis. One mesh on
// the bones of the pose, one material, and its pictures show both outfits.

import * as THREE from 'three/webgpu';
import { dot, float, mix, normalMap, saturate, sqrt, texture, uniform, uv, vec3, vec4, Fn } from 'three/tsl';
import { BONES } from '../body/skeleton.js';
import { edged } from './skieredge.js';
import { SNOW, covered } from './skierlook.js';

const FISTS = 2; // two bones more than the pose has, see skierbends.js

export function makeGear(g, { black, white, sheets, snow }) {
  const geometry = new THREE.BufferGeometry();
  const place = new Float32Array(g.corners * 3);
  for (let i = 0; i < g.corners; i++) for (let k = 0; k < 3; k++) place[i * 3 + k] = g.place[i * 4 + k];
  geometry.setAttribute('position', new THREE.BufferAttribute(place, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(g.normal, 4, true));
  geometry.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2, true));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(g.hold, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(g.share, 4, true));
  geometry.setIndex(new THREE.BufferAttribute(g.index, 1));

  const outfit = uniform(0);
  const material = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const at = uv();
  const a = texture(sheets[0], at); // tilt, rough, metal
  const b = texture(sheets[1], at); // how much sky it sees, and where snow catches
  const snowy = covered(b.y, snow.x.max(snow.y)).toVar('gearSnow');
  material.colorNode = mix(mix(texture(black, at).rgb, texture(white, at).rgb, outfit), SNOW, snowy);
  material.normalNode = Fn(() => {
    const t = a.xy.mul(2).sub(1).toVar();
    return normalMap(vec3(t, sqrt(saturate(dot(t, t).oneMinus()))).mul(0.5).add(0.5));
  })();
  material.roughnessNode = mix(a.z.mul(0.72), 0.95, snowy);
  material.metalnessNode = a.w.mul(snowy.oneMinus());
  material.aoNode = b.x;
  edged(material, b.x, { sky: snowy.mul(0.05).oneMinus().mul(0.2), sun: snowy.mul(0.5).oneMinus().mul(0.9), thin: float(3), shiny: 1.1 });

  // The pose hands over finished matrices, so the bones here are only the shelf three.js reads from.
  const bones = Array.from({ length: BONES.length + FISTS }, () => new THREE.Bone());
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'gear';
  mesh.bindMode = THREE.DetachedBindMode;
  mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false; // you are always in the picture

  return {
    mesh, outfit,
    update(m) {
      for (let i = 0; i < bones.length; i++) {
        const to = bones[i].matrixWorld.elements;
        for (let j = 0, o = i * 16; j < 16; j++, o++) to[j] = m[o];
      }
    },
  };
}
