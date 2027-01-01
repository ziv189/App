// The part of skier.mjs that runs inside the page: the skier alone in the real light, on a patch of plain snow with the
// shape of the real ground. Without the rest of the mountain it is there in seconds.

import * as THREE from 'three/webgpu';
import { Skier } from '../src/sim/skier.js';
import { makePad } from '../src/sim/hands.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { height } from '../src/sim/world.js';
import { makeStage } from '../src/view/stage.js';
import { makeBody } from '../src/view/body.js';
import { bots } from '../test/bots.js';

const HZ = 240;

function patch(size, step) {
  const n = Math.round(size / step) + 1;
  const g = new THREE.BufferGeometry();
  const index = [];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) index.push(j * n + i, j * n + i + n, j * n + i + 1, j * n + i + 1, j * n + i + n, j * n + i + n + 1);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * n * 3), 3));
  g.setIndex(index);
  const m = new THREE.Mesh(g, new THREE.MeshStandardNodeMaterial({ color: 0xe8ecf2, roughness: 0.9 }));
  m.receiveShadow = true;
  m.frustumCulled = false;
  const p = g.getAttribute('position');
  m.lay = (x0, z0, x1, z1, far) => {
    const a = x0 - size / 2 + (x1 - x0) * 0;
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
      const u = (i / (n - 1) - 0.5) * 2;
      const v = (j / (n - 1) - 0.5) * 2;
      const x = a + size / 2 + (u * (1 - far) + u * u * u * far) * size;
      const z = z0 + (v * (1 - far) + v * v * v * far) * size;
      p.setXYZ(k, x, height(x, z), z);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
  };
  return m;
}

export async function setUp({ plain }) {
  document.body.replaceChildren();
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
  document.body.append(canvas);
  const stage = await makeStage(canvas, () => console.error('lost the graphics chip'));
  const snow = patch(260, 1.6);
  stage.scene.add(snow);
  const body = makeBody(stage.scene, stage.renderer);
  await body.load?.();
  if (plain) { // an even light from everywhere, to see the shape of things
    stage.scene.fogNode = null;
    stage.scene.backgroundNode = null;
    stage.scene.background = new THREE.Color(0.30, 0.34, 0.40);
    stage.sun.colorNode = null;
    stage.sun.color.setRGB(1, 0.97, 0.92);
    stage.sun.intensity = 9;
    stage.toSun.set(-0.35, 0.75, 0.55).normalize();
  }
  const studio = { stage, body, snow };

  /** Ski on with a bot until second `t`, 60 pictures a second. Starts again if that is already over. */
  studio.run = (o, t) => {
    const key = JSON.stringify(o);
    if (studio.key !== key || t < studio.t - 1e-6) {
      const skier = new Skier();
      skier.on = () => {};
      skier.goTo(o.place ?? 'pour', true);
      if (o.stand) skier.stand(...o.stand);
      Object.assign(studio, { key, skier, pad: makePad(), shot: makeShot(), memory: {}, t: 0, bot: bots[o.bot ?? 'stand'](o.options ?? {}), fresh: true });
      if (o.white !== undefined) body.setOutfit(o.white);
    }
    const s = studio;
    const end = Math.round(t * HZ);
    for (let i = Math.round(s.t * HZ); i <= end; i++) {
      if (i % 4 === 0) {
        takeShot(s.shot, s.skier);
        body.update(s.shot, s.fresh ? 0 : 1 / 60);
        s.fresh = false;
      }
      for (const k in s.pad) s.pad[k] = 0;
      s.bot(s.pad, s.skier, s.memory, i / HZ);
      o.more && new Function('pad', 's', 't', o.more)(s.pad, s.skier, i / HZ);
      if (i < end) s.skier.step(s.pad);
    }
    s.t = t;
  };

  /** `from` and `at`: meters ahead of the skier, up, and to the right, as they travel. */
  studio.look = async ({ from, at, fov, hide, still, snow: stuck }) => {
    if (stuck) body.snow.on.value.set(...stuck);
    if (still !== undefined) { // once more without the cloth moving, or with it
      body.cloth.still = still;
      body.update(studio.shot, 0);
    }
    const { p, v, f } = studio.shot;
    const way = Math.hypot(v.x, v.z) > 1 ? v : f;
    const l = Math.hypot(way.x, way.z) || 1;
    const put = ([ahead, up, right]) => [p.x + (way.x * ahead - way.z * right) / l, p.y + up, p.z + (way.z * ahead + way.x * right) / l];
    const { camera, renderer } = stage;
    snow.visible = !hide;
    snow.lay(p.x, p.z, 0, 0, 0.9);
    camera.position.set(...put(from));
    camera.fov = fov ?? 40;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    camera.lookAt(...put(at));
    camera.updateMatrixWorld();
    stage.follow(p);
    await new Promise((r) => requestAnimationFrame(r));
    renderer.info.reset();
    stage.draw();
    const { drawCalls, triangles } = renderer.info.render; // three.js clears them before the next picture
    await renderer.backend.device.queue.onSubmittedWorkDone();
    return { drawCalls, triangles };
  };
  /** How far the moving cloth is from where the pose alone would put it, in millimeters. */
  studio.cloth = async () => {
    const [a, b] = await Promise.all([body.cloth.places, body.cloth.posed].map(async (x) => new Float32Array(await stage.renderer.getArrayBufferAsync(x))));
    const far = [];
    for (let i = 0; i < a.length; i += 4) far.push(1000 * Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]));
    const broken = far.filter((v) => !Number.isFinite(v)).length;
    far.sort((p, q) => p - q);
    return { broken, half: far[far.length >> 1], most: far[far.length - 1], size: a.reduce((m, v, i) => (i % 4 === 3 ? m : Math.max(m, Math.abs(v))), 0) };
  };
  /** For `n` pictures from now: what the skier is doing, how far the cloth is from the pose, and how fast it moves against it. */
  studio.trace = async (o, from, n) => {
    const out = [];
    let was = null;
    for (let k = 0; k < n; k++) {
      studio.run(o, from + k / 60);
      const [a, b] = await Promise.all([body.cloth.places, body.cloth.posed].map(async (x) => new Float32Array(await stage.renderer.getArrayBufferAsync(x))));
      const off = a.map((v, i) => v - b[i]);
      let far = 0, fast = 0;
      for (let i = 0; i < off.length; i += 4) {
        far += Math.hypot(off[i], off[i + 1], off[i + 2]);
        if (was) fast += Math.hypot(off[i] - was[i], off[i + 1] - was[i + 1], off[i + 2] - was[i + 2]);
      }
      const c = 4000 / off.length;
      out.push([from + k / 60, studio.shot.mode, studio.shot.speed, studio.shot.v.y, far * c, fast * c * 60]);
      was = off;
    }
    return out;
  };
  studio.size = (w, h) => stage.renderer.setDrawingBufferSize(w, h, 1);
  window.studio = studio;
}
