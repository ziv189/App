// The renderer, the light and the air. WebGPU only (p.23): three/webgpu and three/tsl, nothing
// from the old renderer.

import * as THREE from 'three/webgpu';
import { Fn, float, pass, positionWorld, uniform } from 'three/tsl';
import { makeEye, smallLight } from './real/eye.js';
import { numbers, picture } from './real/files.js';
import { makeFilm } from './real/film.js';
import { setShade, SUN, sunAt, TO_SUN } from './real/light.js';
import { Shadows } from './real/shadows.js';
import { makeSky } from './real/sky.js';

/** `onLost` hears it when the graphics chip gives up for good. */
export async function makeStage(canvas, onLost) {
  // Smooth edges are made where the scene is drawn. The last step to the screen is one flat triangle and needs neither
  // those nor a depth of its own.
  const renderer = new THREE.WebGPURenderer({
    canvas, antialias: false, depth: false, alpha: false, powerPreference: 'high-performance', reversedDepthBuffer: true,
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

  const [sky, film, shade, above] = await Promise.all([makeSky(), makeFilm(), picture('shade', { seen: false, repeat: false, sharp: 4 }), numbers('shade_up')]);
  setShade(shade, above);
  const eye = makeEye(smallLight(shade.image), film.exposure);
  scene.add(sky.backdrop);
  scene.fogNode = sky.air;
  scene.environment = sky.texture; // the whole sky and the snow below it light whatever stands between them

  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.intensity = Math.PI; // three.js counts light so that this makes `SUN` what really arrives
  sun.color.setRGB(...SUN.map((v) => v / Math.PI));
  sun.castShadow = true;
  const shadows = (sun.shadow.shadowNode = new Shadows(sun));
  // Trees throw shadows of hundreds of meters at this hour. Where those lie was worked out in Blender.
  const light_ = uniform(sun.color).mul(Math.PI);
  sun.colorNode = Fn((builder) => light_.mul(sunAt(positionWorld, builder.object.receiveShadow ? shadows.counts(positionWorld) : float(0))))();
  scene.add(sun, sun.target, shadows.skier, shadows.skier.target, shadows.around, shadows.around.target);
  sun.position.copy(TO_SUN).multiplyScalar(100);

  const toSun = TO_SUN.clone().normalize();
  const spot = new THREE.Vector3();

  /** Everything that goes along with the skier: shadows, the shutter, and eyes that get used to the light. */
  function follow(p, dt = 0) {
    shadows.follow(spot.set(p.x, p.y, p.z));
    film.shutter.roll(camera, dt);
    const m = camera.matrixWorld.elements;
    eye.adapt(p, 0.5 - 0.5 * (m[8] * toSun.x + m[9] * toSun.y + m[10] * toSun.z), dt);
    asMap(false);
  }

  /** The whole mountain from above is there to be read, like a map: no fog, and more light than a photo would have. */
  function asMap(yes = true) {
    sky.plan.value = yes ? 1 : 0;
    film.lift.value = yes ? 2.1 : 1;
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
    film.next(camera);
    pipeline.render();
  };

  let own = new THREE.Object3D();
  /** This is the skier: with a shadow map of their own, and never blurred by the way the camera moves. */
  function keepSharp(group) {
    own = group;
    group.traverse(({ material: m }) => {
      if (!m || m.userData.sharp) return;
      m.userData.sharp = true;
      m.needsUpdate = true;
    });
  }

  /**
   * Draw everything once, hidden and far away things too, and wait until the graphics chip has
   * really finished, or the game would freeze the first time each thing appears (p.22, p.75).
   */
  async function warmUp() {
    const undo = [];
    keepSharp(own); // the clothes have come since
    shadows.sort(scene, own);
    scene.traverse((o) => {
      if (o.material) keepFar(o.material);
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

  return { renderer, scene, camera, sun, toSun, sky, film, shadows, eye, follow, asMap, setMood, draw, warmUp, keepSharp };
}

/** What you can look through leaves the distance behind it as it is (real/film.js needs it). */
function keepFar(m) {
  if (!m.transparent || m.blending === THREE.CustomBlending || m.blending === THREE.NoBlending) return;
  const add = m.blending === THREE.AdditiveBlending;
  m.blendSrc = m.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor;
  m.blendDst = add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  m.blending = THREE.CustomBlending;
  m.needsUpdate = true;
}
