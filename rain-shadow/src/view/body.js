// The skier you look at the whole time: a normal body in loose clothes (p.24), black on snow and
// white on sand. "The skier looks like a mannequin. Cover the face, keep the clothes loose and the
// arms busy." (p.75)
//
// One skinned mesh, one material, one draw call. The shape is in body/shape.js, the way it moves in
// body/pose.js. This file only puts the two on the screen.

import * as THREE from 'three/webgpu';
import { attribute, Fn, mix, normalLocal, positionGeometry, positionLocal, sin, tangentLocal, uniform } from 'three/tsl';
import { ramp } from '../sim/vec.js';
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
  geometry.setAttribute('loose', new THREE.BufferAttribute(shape.loose, 1));
  geometry.setAttribute('tangent', new THREE.BufferAttribute(alongTheLimb(shape.part.length), 4));
  geometry.setIndex(new THREE.BufferAttribute(shape.index, 1));

  // Both outfits are always there; one number says which of them you see, so changing clothes on
  // the way to the dunes never makes the graphics chip prepare anything new (p.22).
  const outfit = uniform(0);
  const cloth = mix(attribute('black', 'vec4'), attribute('white', 'vec4'), outfit);
  const material = new THREE.MeshStandardNodeMaterial();
  material.colorNode = cloth.xyz;
  material.roughnessNode = cloth.w;
  material.metalness = 0;

  // "Cloth ripples from chest to hem at speed, goes quiet at the top of a jump and slaps on landing"
  // (p.25). Two waves run down the clothes, wherever they hang loose, and tilt the light with them.
  const flap = uniform(0); // meters
  const first = uniform(0);
  const second = uniform(0);
  material.positionNode = Fn(() => {
    const at = positionGeometry; // where this bit of cloth is on somebody standing straight
    const a = at.y.mul(23).add(at.x.mul(7)).add(at.z.mul(11)).add(first);
    const b = at.y.mul(38).sub(at.x.mul(17)).add(at.z.mul(5)).add(second);
    const deep = attribute('loose', 'float').mul(flap);
    const slope = a.cos().mul(23).add(b.cos().mul(0.5 * 38)).mul(deep);
    const wave = sin(a).add(sin(b).mul(0.5)).mul(deep);
    const out = normalLocal.normalize().toVar();
    normalLocal.assign(out.sub(tangentLocal.mul(slope)));
    return positionLocal.add(out.mul(wave));
  })();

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
  let slap = 0;
  geometry.setDrawRange(...shape.draw.black);

  return {
    group,
    pose,

    /** Black, 0, to white, 1. In between one changes into the other. */
    setOutfit(k) {
      const white = k > 0.5;
      outfit.value = k;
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
      const windy = ramp(shot.speed, 7, 21);
      slap = Math.max(slap * Math.exp(-dt * 7), pose.m.landed < 0.05 ? pose.m.hit * 0.012 : 0);
      flap.value = 0.017 * windy + slap;
      const quick = dt * (14 + 26 * windy);
      first.value = (first.value + quick) % (2 * Math.PI);
      second.value = (second.value + quick * 1.41) % (2 * Math.PI);
    },
  };
}

/** Every point's way up on the standing body. The skeleton turns it along, and the ripple needs it. */
function alongTheLimb(count) {
  const out = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) out[i * 4 + 1] = out[i * 4 + 3] = 1;
  return out;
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
