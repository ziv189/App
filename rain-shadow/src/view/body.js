// The skier you look at the whole time: a normal body in loose clothes (p.24), black on snow and
// white on sand. "The skier looks like a mannequin. Cover the face, keep the clothes loose and the
// arms busy." (p.75)
//
// One skinned mesh, one material, one draw call. The shape is in body/shape.js, the way it moves in
// body/pose.js. This file only puts the two on the screen.

import * as THREE from 'three/webgpu';
import { attribute, mix, uniform } from 'three/tsl';
import { BLACK, PARTS, WHITE } from './body/looks.js';
import { makePose } from './body/pose.js';
import { makeShape } from './body/shape.js';
import { BONES } from './body/skeleton.js';

export function makeBody(scene) {
  const shape = makeShape();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(shape.position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(shape.normal, 3));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(shape.skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(shape.skinWeight, 4));
  geometry.setAttribute('black', paint(shape.part, BLACK));
  geometry.setAttribute('white', paint(shape.part, WHITE));
  geometry.setIndex(new THREE.BufferAttribute(shape.index, 1));

  // Both outfits are always there; one number says which of them you see, so changing clothes on
  // the way to the dunes never makes the graphics chip prepare anything new (p.22).
  const outfit = uniform(0);
  const cloth = mix(attribute('black', 'vec4'), attribute('white', 'vec4'), outfit);
  const material = new THREE.MeshStandardNodeMaterial();
  material.colorNode = cloth.xyz;
  material.roughnessNode = cloth.w;
  material.metalness = 0;

  // The pose hands over finished matrices, so the bones here are only the shelf three.js reads from.
  const bones = BONES.map((name) => {
    const bone = new THREE.Bone();
    bone.name = name;
    return bone;
  });
  const still = BONES.map(() => new THREE.Matrix4());
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'skier';
  mesh.bindMode = THREE.DetachedBindMode;
  mesh.bind(new THREE.Skeleton(bones, still), new THREE.Matrix4());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false; // you are always in the picture

  const group = new THREE.Group();
  group.add(mesh);
  scene.add(group);

  const pose = makePose();
  geometry.setDrawRange(...shape.draw.black);

  return {
    group,
    pose,

    setOutfit(name) {
      const white = name === 'white';
      outfit.value = white ? 1 : 0;
      // Hood behind the helmet on snow, over the head on sand (p.24).
      const [from, count] = white ? shape.draw.white : shape.draw.black;
      geometry.setDrawRange(from, count);
    },

    update(shot, dt) {
      pose.update(shot, dt);
      group.position.set(pose.origin.x, pose.origin.y, pose.origin.z);
      const from = pose.bones;
      for (let i = 0; i < bones.length; i++) {
        const to = bones[i].matrixWorld.elements;
        for (let j = 0, o = i * 16; j < 16; j++, o++) to[j] = from[o];
      }
    },
  };
}

function paint(part, look) {
  const out = new Float32Array(part.length * 4);
  const table = PARTS.map((name) => new THREE.Color(look[name][0]));
  for (let i = 0; i < part.length; i++) {
    const c = table[part[i]];
    out.set([c.r, c.g, c.b, look[PARTS[part[i]]][1]], i * 4);
  }
  return new THREE.BufferAttribute(out, 4);
}
