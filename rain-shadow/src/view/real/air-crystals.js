// Diamond dust: on a clear cold evening tiny crystals of ice float through the air and flash when they turn a side to the
// sun. A few hundred of them around the camera. They live in a box that wraps around, so nothing is ever made or moved here.

import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraWorldMatrix, dot, float, fract, max, min, mix, positionGeometry, saturate, screenSize,
  select, sin, smoothstep, uniform, varyingProperty, vec2, vec3,
} from 'three/tsl';
import { lobe, TOWARD } from '../spray/light.js';
import { reaches } from './light.js';
import { wind } from './wind.js';

const MANY = 300;
const BOX = [13, 6.5, 13]; // meters
const AHEAD = 4.5; // how far in front of the camera its middle is
const SINKS = 0.22; // m/s
const SHUTTER = 1 / 50;
const DOT = 2.2; // never drawn out longer than so many times its width. A flash is over long before the shutter closes
const LIGHT = [3.1, 2.35, 1.75]; // the sun as a mirror shows it. Much whiter than what snow makes of it

export function makeCrystals(scene, random) {
  const blown = uniform(new THREE.Vector3()); // how far the air has come since the beginning
  const speed = uniform(new THREE.Vector3()); // how fast the camera goes through it
  const seeds = new Float32Array(MANY * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = random();
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = MANY;
  const mesh = new THREE.Mesh(g, look(blown, speed));
  mesh.name = 'crystals';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 12;
  scene.add(mesh);

  return {
    mesh,
    update(dt, blow, v) {
      const at = blown.value;
      at.x += blow.x * dt;
      at.y += (blow.y - SINKS) * dt;
      at.z += blow.z * dt;
      speed.value.set(v.x - blow.x, v.y - blow.y + SINKS, v.z - blow.z);
    },
  };
}

function look(blown, speed) {
  const vAt = varyingProperty('vec2', 'vAt');
  const vLight = varyingProperty('vec3', 'vLight');
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  // Only ever adds light. And the film leaves it as sharp as it is (see grains.js).
  Object.assign(m, {
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.ReverseSubtractEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  });
  m.positionNode = Fn(() => {
    const seed = attribute('seed', 'vec4');
    const own = seed.w;
    const right = cameraWorldMatrix.element(0).xyz;
    const up = cameraWorldMatrix.element(1).xyz;
    const ahead = cameraWorldMatrix.element(2).xyz.negate();
    const box = vec3(...BOX);
    const middle = cameraPosition.add(ahead.mul(AHEAD)).toVar();
    const sway = sin(wind.clock.mul(own.mul(1.5).add(0.7)).add(own.mul(80)).add(vec3(0, 2, 4))).mul(0.06);
    const part = fract(seed.xyz.add(blown.add(sway).sub(middle).div(box))).sub(0.5).toVar();
    const at = middle.add(part.mul(box)).toVar();
    const edge = smoothstep(0.5, 0.36, max(max(abs(part.x), abs(part.y)), abs(part.z)));
    const far = at.sub(cameraPosition).dot(ahead).toVar();
    const room = smoothstep(0.5, 1.4, far);

    const pixel = far.mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y));
    const size = own.mul(0.0008).add(0.0007);
    const wide = max(size, pixel.mul(0.6)).toVar();
    const flow = vec2(speed.dot(right), speed.dot(up)).negate().toVar();
    const fast = flow.length().toVar();
    const along = select(fast.greaterThan(0.01), flow.div(max(fast, 0.01)), vec2(1, 0)).toVar();
    const long = min(wide.add(fast.mul(SHUTTER * 0.5)), wide.mul(DOT)).toVar();
    const o = along.mul(positionGeometry.x.mul(long)).add(vec2(along.y.negate(), along.x).mul(positionGeometry.y.mul(wide))).toVar();

    // Most of the time you don't see one. Then for a moment the sun is in it.
    const turning = own.mul(61).add(wind.clock.mul(fract(own.mul(17)).mul(5).add(1.5)));
    const flash = smoothstep(0.9, 1, sin(turning)).add(0.015);
    const sun = reaches(at).x.mul(reaches(cameraPosition).x.mul(0.6).add(0.4));
    const way = at.sub(cameraPosition).normalize();
    const much = flash.mul(sun).mul(edge).mul(room).mul(size.div(wide)).mul(wide.div(long)).mul(lobe(way.dot(TOWARD), 0.5).mul(3).add(0.25)).toVar();
    vLight.assign(vec3(...LIGHT).mul(much));
    vAt.assign(positionGeometry.xy);
    return mix(cameraPosition, at.add(right.mul(o.x)).add(up.mul(o.y)), much.greaterThan(0.002).select(1, 0));
  })();
  m.colorNode = vLight;
  m.opacityNode = saturate(float(1).sub(dot(vAt, vAt)));
  return m;
}
