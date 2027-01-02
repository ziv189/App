// The page side of flow.mjs: the pictures of flow, without the mountain.

import * as THREE from 'three/webgpu';
import { screenUV, texture } from 'three/tsl';
import { beatAt, lub } from '../src/view/flow/when.js';
import { makeDives } from '../src/view/flow/dives.js';
import { makeFlow } from '../src/view/flow/flow.js';
import { fitLens, makeGlide } from '../src/view/glide.js';
import { usePress } from '../src/view/real/press.js';
import { setUp } from './skier.page.js';

/** Only the dives, without you, which is there much sooner. `behind` is a picture of the mountain, or nothing. */
export async function dives(behind) {
  document.body.replaceChildren();
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
  document.body.append(canvas);
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, depth: false, alpha: false, reversedDepthBuffer: true });
  await renderer.init();
  await usePress(renderer.backend.device);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setDrawingBufferSize(innerWidth, innerHeight, 1);
  const all = makeDives(renderer, { target: new THREE.RenderTarget(innerWidth, innerHeight, { samples: 4, type: THREE.HalfFloatType }), used: false });
  await all.load();
  all.warmUp();
  return { shot: shooting(renderer, all, behind && (await mountain(behind))), bytes: renderer.info.memory.total };
}

async function mountain(url) {
  const t = new THREE.Texture(await createImageBitmap(await (await fetch(url)).blob()));
  t.needsUpdate = true;
  const m = new THREE.NodeMaterial();
  m.fragmentNode = texture(t, screenUV.flipY());
  m.depthTest = m.depthWrite = false;
  return new THREE.QuadMesh(m);
}

/** The dive of a level, `t` seconds in. `still`: with a heart that doesn't beat, `calm`: with a steady horizon. */
const shooting = (renderer, all, behind) => async (t, { level = 2, short, still, calm = false } = {}) => {
  const dive = all.of[level];
  const shots = short ? dive.SHORT : dive.LONG;
  const thumps = (shots.beats ?? [lub(shots)]).flatMap((b) => [b, b + 0.27]).filter((b) => b <= t);
  dive.calm = calm;
  renderer.setClearColor(0x9fa8c8, 1); // where the mountain would be
  renderer.clear();
  if (behind && !dive.hides(t, shots)) behind.render(renderer);
  renderer.info.reset();
  dive.draw(t, shots, still ? 0 : beatAt(t, shots), still || !thumps.length ? 9 : t - thumps.at(-1), innerWidth / innerHeight);
  const { drawCalls, triangles } = renderer.info.render;
  await renderer.backend.device.queue.onSubmittedWorkDone();
  return { drawCalls, triangles };
};

export async function start() {
  await setUp({});
  const { studio } = window;
  const { stage, body, snow } = studio;
  const { renderer } = stage;
  studio.size(innerWidth, innerHeight);
  stage.keepSharp(body.group); // the film has to know who you are
  stage.draw(); // now the picture everything is drawn in has its size
  const glide = makeGlide(stage.camera);
  const score = { flow: { on: false, left: 1, level: 0 } };
  const you = { get mode() { return studio.skier.mode; }, get flight() { return studio.skier.flight; }, get last() { return studio.skier.last; } };
  const flow = makeFlow({ stage, body, glide, skier: you, score });
  await flow.load();
  flow.warmUp();
  const done = () => renderer.backend.device.queue.onSubmittedWorkDone();

  /** A jump, `t` seconds into the run of a bot, with everybody who has stayed behind until then. */
  const jump = async (t, { level = 2, bot = 'hit', options = { y: -1 }, from = [-1.5, 0.6, 6.4], at = [-1.6, 0, 0], fov = 62 } = {}) => {
    const { echo } = body;
    const { on, level: look, beat } = stage.film.flow;
    on.value = level > 0 ? 1 : 0;
    look.value = echo.level.value = Math.max(1, level);
    beat.value = echo.beat.value = 0.4;
    const moment = { at: body.group.position, v: null };
    echo.clear();
    for (let k = 0; k <= t * 60; k++) {
      studio.run({ bot, options }, k / 60);
      const { shot: s } = studio;
      moment.v = s.v;
      stage.camera.position.set(s.p.x + 6, s.p.y + 0.6, s.p.z - 6.4);
      echo.update(body.all, moment, stage.camera, 1 / 60, level > 0 && s.mode === 1 && s.airTime + s.landIn > 1);
    }
    await studio.look({ from, at, fov });
  };

  /** The dive of a level as the game has it, `t` seconds in: from where the camera is behind you, `at` seconds into a run. */
  const flight = async (t, { level = 2, short, at = 2.6, bot = 'hit', options = { y: -1 } } = {}) => {
    const { when } = flow;
    flow.tell('place');
    body.echo.level.value = 1;
    fitLens(stage.camera, innerWidth, innerHeight);
    score.flow.on = true;
    flow.tell('flow', level - 1);
    when.drop();
    flow.level = level - 1;
    for (let k = Math.round((at - 1.5) * 60); k <= at * 60; k++) {
      studio.run({ bot, options }, k / 60);
      const { shot: s } = studio;
      glide.update(s, s.mode === 1 ? studio.skier.flight.spot : null, 1 / 60);
      flow.show(s, 1 / 60);
    }
    Object.assign(when, { t: 0, level, shots: flow.dives.of[level][short ? 'SHORT' : 'LONG'] });
    const { shot: s } = studio;
    for (let k = 1; k <= Math.max(1, Math.round(t * 60)); k++) {
      when.t = (k / 60);
      const dt = when.rate(s, 1, level) / 60;
      body.update(s, dt);
      glide.update(s, s.mode === 1 ? studio.skier.flight.spot : null, dt);
      flow.show(s, 1 / 60);
    }
    snow.lay(s.p.x, s.p.z, 0, 0, 0.9);
    stage.camera.updateMatrixWorld();
    stage.follow(s.p);
    await new Promise((r) => requestAnimationFrame(r));
    stage.draw();
    await done();
    flow.rest();
  };
  return { jump, flight, echo: body.echo.count };
}
