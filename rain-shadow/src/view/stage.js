// The renderer, the light and the air. WebGPU only (p.23): three/webgpu and three/tsl, nothing
// from the old renderer.

import * as THREE from 'three/webgpu';
import { Fn, float, pass, positionWorld, uniform } from 'three/tsl';
import { makeEye, smallLight, wholeLight } from './real/eye.js';
import { numbers, picture } from './real/files.js';
import { usePress } from './real/press.js';
import { makeFilm } from './real/film.js';
import { setShade, SUN, sunAt, TO_SUN } from './real/light.js';
import { Shadows } from './real/shadows.js';
import { makeSky } from './real/sky.js';

const ENOUGH = 60; // ms of preparing in one go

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
  await usePress(renderer.backend.device); // before the first picture comes
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(88, 1.6, 0.08, 12000);

  let small = null; // how light it is everywhere, for the eyes
  let whole = null; // the same for the rest of the map
  const [sky, film, shade, above, ...far] = await Promise.all([
    makeSky(), makeFilm(), picture('shade', { seen: false, repeat: false, sharp: 4, first: (image) => (small = smallLight(image)) }), numbers('shade_up'),
    picture('shade_far', { seen: false, repeat: false, sharp: 1, first: (image) => (whole = wholeLight(image)) }), numbers('shade_far'),
  ]);
  setShade(shade, above, ...far);
  const eye = makeEye(small, film.exposure, whole);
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
  // Whoever covers the picture may draw in there meanwhile, for the same size again on the chip would be a lot.
  const room = { target: light.renderTarget, used: false };
  const draw = () => {
    const { cover } = stage; // the dive into the eye (flow/dive.js). Often it hides all there is
    if (!cover?.whole) {
      if (room.used) renderer._nodes.nodeFrame.update(); // or three.js says the scene has been drawn in this frame, and shows what somebody left there
      room.used = false;
      film.next(camera);
      pipeline.render();
    }
    cover?.draw();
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
   * Draw everything once, hidden and far away things too, and wait until the graphics chip has really finished, or the game
   * would freeze the first time each thing appears (p.22, p.75). Only a few things at a time and into a tiny picture, because
   * it is the preparing that takes long and not the drawing. So the page stays awake, and `tell` hears how far it is.
   */
  async function warmUp(tell = () => {}) {
    const { queue } = renderer.backend.device;
    const undo = [];
    const drawn = [];
    keepSharp(own); // the clothes have come since
    shadows.sort(scene, own);
    scene.traverse((o) => {
      if (o.material) keepFar(o.material);
      if (o === scene) return;
      undo.push([o, o.visible, o.frustumCulled]);
      o.visible = !o.material;
      o.frustumCulled = false;
      if (o.material) drawn.push(o);
    });
    // The shadow maps are only drawn when something in the picture asks for them. So the smallest thing that does is always in it.
    const corners = (o) => o.geometry.index?.count ?? o.geometry.attributes.position.count;
    const asks = drawn.filter((o) => o.receiveShadow).reduce((a, b) => (a && corners(a) <= corners(b) ? a : b), null);
    if (asks) asks.visible = true;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    renderer.setDrawingBufferSize(64, 40, 1);
    let many = 1;
    for (let i = 0; i < drawn.length;) {
      const few = drawn.slice(i, i + many);
      for (const o of few) o.visible = true;
      const start = performance.now();
      draw();
      await queue.onSubmittedWorkDone();
      for (const o of few) o.visible = o === asks;
      i += few.length;
      tell(i / drawn.length);
      many = Math.min(64, Math.max(1, Math.round((many * ENOUGH) / (performance.now() - start + 1))));
    }
    for (const [o, visible, culled] of undo) {
      o.visible = visible;
      o.frustumCulled = culled;
    }
    renderer.setDrawingBufferSize(size.x, size.y, 1);
    for (let i = 0; i < 2; i++) draw();
    for (const one of stage.also) one();
    await queue.onSubmittedWorkDone();
  }

  const stage = {
    renderer, scene, camera, sun, toSun, sky, film, shadows, eye, follow, asMap, setMood, draw, warmUp, keepSharp,
    room, // the picture the scene is drawn in: { target, used }
    cover: null, // { whole, draw() }: something that lies over the finished picture
    also: [], // what else has to be drawn once before the first run
  };
  return stage;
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
