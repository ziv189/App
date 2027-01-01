// The renderer, the light and the air. WebGPU only (p.23): three/webgpu and three/tsl, nothing
// from the old renderer.

import * as THREE from 'three/webgpu';
import { Fn, PCFShadowFilter, float, max, mix, pass, positionWorld, smoothstep, uniform } from 'three/tsl';
import { picture } from './real/files.js';
import { makeFilm } from './real/film.js';
import { reaches, setShade, SUN, TO_SUN } from './real/light.js';
import { makeSky } from './real/sky.js';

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

  const [sky, film, shade] = await Promise.all([makeSky(), makeFilm(), picture('shade', { seen: false, repeat: false })]);
  setShade(shade);
  scene.backgroundNode = sky.background;
  scene.fogNode = sky.air;
  scene.environment = sky.texture; // the whole sky and the snow below it light whatever stands between them

  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.intensity = Math.PI; // three.js counts light so that this makes `SUN` what really arrives
  sun.color.setRGB(...SUN.map((v) => v / Math.PI));
  // Trees throw shadows of hundreds of meters at this hour. Where those lie was worked out in Blender.
  sun.colorNode = uniform(sun.color).mul(Math.PI).mul(reaches(positionWorld).x);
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

  const toSun = TO_SUN.clone().normalize();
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

  /** From snow, 0, to sand, 1: over there dust hangs in the air. */
  function setMood(k) {
    sky.dust.value = k;
  }

  // Drawing with smooth edges needs four samples for every pixel. Only their average is worth
  // keeping, and on an Apple chip samples nobody keeps never leave the chip.
  const pipeline = new THREE.RenderPipeline(renderer);
  const light = pass(scene, camera, { samples: 4, type: THREE.HalfFloatType, storeMultisampledColorBuffer: false, storeMultisampledDepthBuffer: false });
  pipeline.outputNode = film.develop(light.getTextureNode());
  pipeline.outputColorTransform = false; // the film's table already answers with what the screen shows
  const draw = () => {
    film.time.value = (film.time.value + 0.618) % 64;
    pipeline.render();
  };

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

  return { renderer, scene, camera, sun, toSun, sky, film, follow, setMood, draw, warmUp };
}
