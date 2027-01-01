// The renderer, the light and the air. WebGPU only (p.23): three/webgpu and three/tsl, nothing
// from the old renderer.

import * as THREE from 'three/webgpu';
import {
  Fn, PCFShadowFilter, float, fog, max, mix, pass, positionWorldDirection, rangeFogFactor, smoothstep, uniform,
} from 'three/tsl';

/**
 * Two moods of gray, one for each side of the mountain. Real light comes in later stages. The horizon is the lightest
 * thing there is, so a lip in front of the sky is always a clean dark line.
 */
export const MOODS = {
  snow: { zenith: 0x8796a6, horizon: 0xd6dbe0, near: 200, far: 6400, sun: 0xfff7ec, sunPower: 2.9, sky: 0xd3dae2, bounce: 0xb0b7bf, fill: 1.5 },
  sand: { zenith: 0xa6acb4, horizon: 0xdad5ce, near: 90, far: 4700, sun: 0xfff2e2, sunPower: 2.8, sky: 0xd2d4d8, bounce: 0xa39a8e, fill: 1.3 },
};
/** Where the sun stands: 42 degrees up, behind you on the snow side. High enough for short shadows, and low enough that every bump has a light and a dark side. */
const SUN = [0.5, 0.67, 0.55];

const SHADOW_HALF = 12; // meters around the skier that get shadows
const SHADOW_MAP = 2048;
const SHADOW_DEPTH = 110;
const TEXEL = (2 * SHADOW_HALF) / SHADOW_MAP; // 12 mm: any coarser and a ski just off the snow loses its shadow

/** `onLost` hears it when the graphics chip gives up for good. */
export async function makeStage(canvas, onLost) {
  const renderer = new THREE.WebGPURenderer({
    canvas, antialias: true, alpha: false, powerPreference: 'high-performance', reversedDepthBuffer: true,
  });
  const lost = renderer.onDeviceLost;
  renderer.onDeviceLost = (info) => {
    lost.call(renderer, info); // from here on render() does nothing
    onLost?.(info);
  };
  await renderer.init();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(88, 1.6, 0.08, 12000);

  const zenith = uniform(new THREE.Color());
  const horizon = uniform(new THREE.Color());
  const near = uniform(50);
  const far = uniform(900);
  const up = positionWorldDirection.y;
  scene.backgroundNode = mix(horizon, zenith, smoothstep(-0.02, 0.75, up));
  scene.fogNode = fog(horizon, rangeFogFactor(near, far));

  // The sky lights you from above and the ground from below, or black clothes turn into a hole.
  const fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  scene.add(fill);

  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  const shadow = sun.shadow;
  shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  shadow.camera.left = shadow.camera.bottom = -SHADOW_HALF;
  shadow.camera.right = shadow.camera.top = SHADOW_HALF;
  shadow.camera.near = 0;
  shadow.camera.far = SHADOW_DEPTH;
  shadow.camera.updateProjectionMatrix();
  shadow.bias = (-0.5 * TEXEL) / SHADOW_DEPTH;
  shadow.normalBias = TEXEL;
  // Fade out before the window ends, so the shadow of a tree grows in instead of popping up.
  shadow.filterNode = Fn(({ depthTexture, shadowCoord, shadow: light, depthLayer }) => {
    const edge = shadowCoord.xy.sub(0.5).abs();
    const lit = PCFShadowFilter({ depthTexture, shadowCoord, shadow: light, depthLayer });
    return mix(lit, float(1), smoothstep(0.42, 0.5, max(edge.x, edge.y)));
  });
  scene.add(sun, sun.target);

  const toSun = new THREE.Vector3(...SUN).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(toSun).normalize();
  const upright = new THREE.Vector3().copy(toSun).cross(right);
  const spot = new THREE.Vector3();

  /** Move the shadow window with the skier, a whole texel at a time so edges don't crawl. */
  function follow(p) {
    spot.set(p.x, p.y, p.z);
    const a = Math.round(spot.dot(right) / TEXEL) * TEXEL;
    const b = Math.round(spot.dot(upright) / TEXEL) * TEXEL;
    const c = Math.round(spot.dot(toSun));
    sun.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(upright, b).addScaledVector(toSun, c);
    sun.position.copy(sun.target.position).addScaledVector(toSun, SHADOW_DEPTH * 0.5);
  }

  const mixed = new THREE.Color();
  const blend = (out, k, key) => out.setHex(MOODS.snow[key]).lerp(mixed.setHex(MOODS.sand[key]), k);
  const between = (k, key) => MOODS.snow[key] + (MOODS.sand[key] - MOODS.snow[key]) * k;
  let mood = -1;
  let clear = 1; // from high above you see further

  /** From snow, 0, to sand, 1. At the ridge it changes over while you ski. */
  function setMood(k) {
    if (k === mood) return;
    mood = k;
    blend(zenith.value, k, 'zenith');
    blend(horizon.value, k, 'horizon');
    near.value = between(k, 'near') * clear;
    far.value = between(k, 'far') * clear;
    blend(sun.color, k, 'sun');
    sun.intensity = between(k, 'sunPower');
    blend(fill.color, k, 'sky');
    blend(fill.groundColor, k, 'bounce');
    fill.intensity = between(k, 'fill');
  }
  setMood(0);

  /** How much further than usual you can see. */
  function haze(more) {
    clear = more;
    const k = mood;
    mood = -1;
    setMood(k);
  }

  // Drawing with smooth edges needs four samples for every pixel. Only their average is worth
  // keeping, and on an Apple chip samples nobody keeps never leave the chip.
  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputNode = pass(scene, camera, { samples: 4, storeMultisampledColorBuffer: false, storeMultisampledDepthBuffer: false });
  const draw = () => pipeline.render();

  /**
   * Draw everything once, hidden and far away things too, and wait until the graphics chip has
   * really finished, or the game would freeze the first time each thing appears (p.22, p.75).
   */
  async function warmUp() {
    const undo = [];
    scene.traverse((o) => {
      if (o === scene) return;
      undo.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    });
    for (let i = 0; i < 3; i++) {
      await new Promise((done) => requestAnimationFrame(done));
      draw();
    }
    await renderer.backend.device.queue.onSubmittedWorkDone();
    for (const [o, visible, culled] of undo) {
      o.visible = visible;
      o.frustumCulled = culled;
    }
  }

  return { renderer, scene, camera, sun, toSun, follow, setMood, haze, draw, warmUp };
}
