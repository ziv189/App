// Ribs, and a heart that is nothing but a hole in them. Everything is seen through, like on a doctor's screen, and only where a
// surface turns away from you it is bright. With every beat something blue runs outward through the bones.

import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, dot, exp, length, max, mix, normalView, positionLocal, positionViewDirection, positionWorld, pow, screenUV, screenSize, smoothstep, varying, vec2, vec3, vec4 } from 'three/tsl';
import { makeBones, makeHeart } from './bones.js';
import { BLACK, COLD, EDGE } from './eye.js';

const line = (d, w) => exp(d.div(w).pow(2).negate());
export const MIDDLE = new THREE.Vector3(0.02, 0.045, 0.02); // where it sits in the chest

/** `beat` is how far the heart is drawn together, `since` the seconds since the last thump, `hole` the radius of a pupil that opens in front of it all. */
export function makeChest({ beat, since, hole }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1.6, 0.02, 20);

  const turned = abs(dot(normalView, positionViewDirection)).toVar('chestTurned');
  const look = varying(attribute('look', 'vec2'), 'chestLook');
  const inPicture = screenUV.sub(0.5).mul(vec2(screenSize.x.div(screenSize.y), -1));
  const open = smoothstep(hole.sub(0.006), hole.add(0.006), length(inPicture)).toVar('chestOpen');
  const screen = (c) => pow(max(c, 0), vec3(1 / 2.2));
  const away = length(positionWorld.sub(vec3(MIDDLE.x, MIDDLE.y, MIDDLE.z))).toVar('chestAway');
  const wave = line(away.sub(since.mul(1.5)).sub(0.1), 0.1).mul(exp(since.mul(-3.6))).toVar('chestWave');

  const bones = new THREE.NodeMaterial();
  bones.side = THREE.DoubleSide;
  bones.fragmentNode = Fn(() => {
    const bone = smoothstep(0, 0.16, turned).mul(smoothstep(0.86, 0.3, turned)).mul(0.9).add(smoothstep(0.1, 0.6, turned).mul(0.11));
    const skin = smoothstep(0, 0.05, turned).mul(smoothstep(0.34, 0.08, turned)).mul(1.3);
    const near = smoothstep(-0.34, 0.16, positionWorld.z).mul(0.62).add(0.38);
    const c = mix(skin, bone.mul(near), look.y).mul(look.x).toVar();
    const light = vec3(0.8, 0.83, 0.88).mul(c).mul(0.78).add(COLD.mul(1.25).add(EDGE.mul(0.35)).mul(c).mul(wave).mul(2.2));
    return vec4(screen(light).mul(open), 1);
  })();
  // Whatever is brighter wins, so the order does not matter and nothing hides anything.
  bones.transparent = true;
  bones.depthTest = bones.depthWrite = false;
  bones.blending = THREE.CustomBlending;
  bones.blendEquation = THREE.MaxEquation;
  bones.blendSrc = bones.blendDst = THREE.OneFactor;
  const cage = new THREE.Mesh(makeBones(), bones);

  // Behind everything it is black, but for the pupil that opens.
  const dark = new THREE.NodeMaterial();
  dark.vertexNode = vec4(positionLocal.xy, 0, 1);
  dark.fragmentNode = vec4(vec3(BLACK), open);
  dark.transparent = true;
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const night = new THREE.Mesh(sheet, dark);

  const geometry = makeHeart();
  // It draws together toward its middle, the point more than the top, and turns a little while it does.
  const squeezed = Fn(() => {
    const p = positionLocal.toVar();
    const k = beat.mul(smoothstep(0.2, -0.25, p.y).mul(0.05).add(0.045)).oneMinus();
    return vec3(p.x.mul(k), p.y.mul(beat.mul(0.03).oneMinus()), p.z.mul(k));
  })();
  const hollow = new THREE.NodeMaterial();
  hollow.positionNode = squeezed;
  hollow.fragmentNode = vec4(vec3(BLACK), smoothstep(0, 0.1, turned).mul(open));
  hollow.transparent = true;
  const rim = new THREE.NodeMaterial();
  rim.positionNode = squeezed;
  rim.fragmentNode = Fn(() => {
    const edge = line(turned.sub(0.13), 0.06).add(line(turned.sub(0.37), 0.045).mul(0.6)).mul(look.x);
    const beats = exp(since.mul(-6)).toVar();
    const c = vec3(0.86, 0.92, 1).mul(edge).mul(0.9).add(EDGE.mul(edge).mul(beats).mul(0.9)).add(COLD.mul(exp(turned.mul(-5)).mul(beats).mul(0.5)));
    return vec4(screen(c).mul(open), 1);
  })();
  for (const m of [dark, hollow, rim]) m.depthTest = m.depthWrite = false;
  rim.transparent = true;
  rim.blending = THREE.CustomBlending;
  rim.blendEquation = THREE.MaxEquation;
  rim.blendSrc = rim.blendDst = THREE.OneFactor;
  const inside = new THREE.Mesh(geometry, hollow);
  const outline = new THREE.Mesh(geometry, rim);
  const chest = new THREE.Group();
  chest.add(cage);
  const heart = new THREE.Group();
  heart.position.copy(MIDDLE);
  heart.add(inside, outline);
  chest.add(heart);
  scene.add(night, chest);
  night.renderOrder = -1;
  cage.renderOrder = 0;
  inside.renderOrder = 1;
  outline.renderOrder = 2;
  for (const m of [night, cage, inside, outline]) m.frustumCulled = false;

  return {
    scene, camera,
    /** `k` is how far into it we are, 0 to 1. Beyond 1 we fall into the heart. */
    look(k, aspect) {
      const into = Math.max(0, k - 1);
      const far = (2.5 - 0.22 * Math.min(1, k)) * Math.exp(-into * 3.2);
      chest.rotation.y = 0.1 - 0.2 * Math.min(1, k);
      const on = Math.min(1, into * 1.5 + 0.12);
      camera.aspect = aspect;
      camera.position.set(MIDDLE.x * on, 0.05 + (MIDDLE.y - 0.05) * on, far + 0.02);
      camera.lookAt(MIDDLE.x * on, 0.02 + (MIDDLE.y - 0.02) * on, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
  };
}
