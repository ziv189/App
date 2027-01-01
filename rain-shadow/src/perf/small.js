// "Draw a small picture and let three.js build a bigger one out of the last few frames. The part
// that does it is called TAAUNode." (p.21)
//
// Only the speed test uses this, to find out what it would save on a real machine. It loads when
// the test starts and is thrown away when the test ends. The game itself draws without it.

import { RenderPipeline, RGFormat } from 'three/webgpu';
import { mrt, output, pass, velocity } from 'three/tsl';
import { taau } from 'three/addons/tsl/display/TAAUNode.js';

export function makeSmall({ renderer, scene, camera }) {
  const pipeline = new RenderPipeline(renderer);
  // The small picture. No antialiasing of its own, because the big one gets that from the frames
  // before it. For that it needs to know how far every pixel has moved.
  const small = pass(scene, camera, { samples: 0 });
  small.setMRT(mrt({ output, velocity }));
  small.getTexture('velocity').format = RGFormat; // two numbers a pixel are enough
  const big = taau(small.getTextureNode('output'), small.getTextureNode('depth'), small.getTextureNode('velocity'), camera);
  big.depthThreshold = 3e-5; // or a ski 2 cm above the snow leaves a trail behind it
  big.currentFrameWeight = 0.1;
  pipeline.outputNode = big;

  return {
    /** Draw this share of the canvas, side to side and top to bottom. */
    setShare(share) {
      small.setResolutionScale(Math.min(1, share + 1e-6)); // three rounds down
    },
    get size() {
      return `${small.renderTarget.width} by ${small.renderTarget.height}`;
    },
    draw: () => pipeline.render(),
    dispose() {
      pipeline.dispose();
      big.dispose();
      small.dispose();
    },
  };
}
