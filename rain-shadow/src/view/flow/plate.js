// What all the dives are drawn with: finished colors, straight to the screen and over the finished picture of the game.
//
//   const plate = makePlate(renderer, room)
//   plate.p                 where a pixel is: 0, 0 is the middle, y goes up, and the picture is 1 high
//   plate.shown(light)      light into what the screen shows, with a little grain
//   plate.over(fragment)    a quad over the whole picture. `fragment` is a color that has been multiplied with how much it covers
//   plate.put(quad, clear)  draw it, or anything else that has render(renderer)
//   plate.fan               the threads of an eye (eye.js)
//   plate.time              seconds into the dive, for the grain
//   plate.room              the picture the mountain is drawn in: { target, used }. Most of the time in a dive it has nothing to do, so a
//                           dive may work in there. Whoever does sets `used`

import * as THREE from 'three/webgpu';
import { dot, fract, max, pow, screenCoordinate, screenSize, screenUV, sin, uniform, vec2, vec3 } from 'three/tsl';
import { makeFan } from './eye.js';

export const clamp = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const mix = (a, b, k) => a + (b - a) * k;

export function makePlate(renderer, room) {
  const fan = makeFan(renderer);
  fan.draw();
  const time = uniform(0);
  // The film has grain, so this has some too.
  const grain = fract(sin(dot(screenCoordinate.xy.add(time.mul(61)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5).mul(0.022);

  return {
    renderer, room, time, fan: fan.texture,
    p: screenUV.sub(0.5).mul(vec2(screenSize.x.div(screenSize.y), -1)),
    shown: (c) => pow(max(c, 0), vec3(1 / 2.2)).add(grain),

    over(fragment) {
      const m = new THREE.NodeMaterial();
      m.fragmentNode = fragment;
      m.depthTest = m.depthWrite = false;
      m.transparent = true;
      m.premultipliedAlpha = true;
      m.blending = THREE.CustomBlending;
      m.blendSrc = THREE.OneFactor;
      m.blendDst = THREE.OneMinusSrcAlphaFactor;
      return new THREE.QuadMesh(m);
    },

    put(quad, clear) {
      const { autoClear, outputColorSpace } = renderer;
      renderer.autoClear = clear;
      renderer.outputColorSpace = THREE.ColorManagement.workingColorSpace;
      quad.render(renderer);
      renderer.autoClear = autoClear;
      renderer.outputColorSpace = outputColorSpace;
    },
  };
}
