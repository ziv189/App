// The part of look.mjs that runs inside the page: a rough ground for the whole map, and a camera anywhere on it.

import * as THREE from 'three/webgpu';
import * as W from '../src/sim/world.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';

const TONES = { snow: 0xb4bac1, sand: 0x8a8178, hard: 0x8d949c, salt: 0xc6c3c0, water: 0xb98a9d, bag: 0x9a8a86 };

function tile(x0, z0, wide, high, size, low, hole) {
  const nx = Math.round(wide / size) + 1;
  const nz = Math.round(high / size) + 1;
  const position = new Float32Array(nx * nz * 3);
  const normal = new Float32Array(nx * nz * 3);
  const color = new Float32Array(nx * nz * 3);
  const s = W.makeSample();
  const c = new THREE.Color();
  for (let j = 0, k = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++, k += 3) {
      const x = x0 + i * size;
      const z = z0 + j * size;
      W.sample(x, z, s);
      position[k] = x;
      position[k + 1] = s.y - low;
      position[k + 2] = z;
      const e = size * 0.5;
      const dx = (W.height(x + e, z) - W.height(x - e, z)) / (2 * e);
      const dz = (W.height(x, z + e) - W.height(x, z - e)) / (2 * e);
      const l = 1 / Math.hypot(dx, 1, dz);
      normal[k] = -dx * l;
      normal[k + 1] = l;
      normal[k + 2] = -dz * l;
      c.setHex(TONES[s.surface.kind]);
      color[k] = c.r;
      color[k + 1] = c.g;
      color[k + 2] = c.b;
    }
  }
  const index = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const x = x0 + i * size;
      const z = z0 + j * size;
      if (hole && x >= hole[0] + size && x + size <= hole[2] - size && z >= hole[1] + size && z + size <= hole[3] - size) continue;
      const a = j * nx + i;
      index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  return g;
}

export async function setUp(lab, { parts, fog, mood }) {
  const { stage } = lab;
  const { scene } = stage;
  for (const o of [...scene.children]) if (!o.isLight && o.type !== 'Object3D') scene.remove(o);
  const look = { rough: new THREE.Group(), times: {} };
  const material = new THREE.MeshLambertNodeMaterial({ vertexColors: true });
  const mesh = (g) => {
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    m.renderOrder = -2;
    return m;
  };
  const snap = (v, to) => Math.round(v / to) * to;
  let fine = null;
  let middle = null;
  let far = null;
  scene.add(look.rough);
  look.ground = (x, z, near = 90) => {
    for (const o of [fine, middle, far]) if (o) { look.rough.remove(o); o.geometry.dispose(); }
    const a = snap(x, 5);
    const b = snap(z, 5);
    const size = near / 120;
    const box = (r) => [a - r, b - r, a + r, b + r];
    fine = mesh(tile(a - near, b - near, near * 2, near * 2, size, 0, null));
    middle = mesh(tile(a - 700, b - 700, 1400, 1400, 5, 0.06, box(near)));
    const fx = snap(a, 25);
    const fz = snap(b, 25);
    const x0 = gx(-400) + (((fx - gx(-400)) % 25) + 25) % 25;
    const z0 = gz(-400) + (((fz - gz(-400)) % 25) + 25) % 25;
    far = mesh(tile(x0, z0, 7000, 4800, 25, 2.2, box(675)));
    look.rough.add(fine, middle, far);
  };
  // The real ground, if it is there already (ground.js with rings, nets.js for what was built).
  let real = null;
  if (parts.includes('real')) {
    const get = (f) => import(/* @vite-ignore */ f);
    const { makeGround } = await get('/src/view/ground.js');
    real = makeGround(scene);
    look.rough.add(real.group);
    const { makeNets, netMesh } = await get('/src/view/nets.js');
    const { netLook } = await get('/src/view/look.js');
    const { makeCover } = await get('/src/view/cover.js');
    const nets = makeNets(makeCover());
    nets.work(Infinity);
    const paint = netLook();
    look.nets = [...nets.heaps.values()].filter((h) => h.corners).map((h) => netMesh(h, paint));
    look.rough.add(...look.nets);
    look.ground = (x, z) => { real.follow({ x, z }); };
  }
  const t = performance.now();
  for (let n = 0; n < W.PARTS; n++) W.prepare(n);
  look.times.land = performance.now() - t;
  if (parts.includes('forest')) {
    const { makeForest } = await import('/src/view/forest.js');
    const a = performance.now();
    look.forest = makeForest(scene);
    look.forest.grow?.(Infinity);
    look.times.forest = performance.now() - a;
  }
  if (parts.includes('things')) {
    const { makeThings } = await import('/src/view/things.js');
    const a = performance.now();
    look.things = makeThings(scene);
    look.times.things = performance.now() - a;
  }
  if (mood) stage.setMood(mood);
  if (fog) {
    // The fog of stage.js ends at 900 m. The ground builder gives it its real length.
    const { rangeFogFactor, fog: fogNode, color } = await import('three/tsl');
    scene.fogNode = fogNode(color(0xc3cad1), rangeFogFactor(fog[0], fog[1]));
    scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  }
  stage.camera.far = 9000;
  look.at = async ({ from, to, fov = null, near = 90, ground = true, skier = null, sea = false }) => {
    const { camera } = stage;
    const point = ([X, Z, up]) => new THREE.Vector3(gx(X), sea ? up - 2260 : W.height(gx(X), gz(Z)) + up, gz(Z));
    const eye = point(from);
    const aim = point(to);
    if (ground) look.ground(...(real ? [eye.x, eye.z] : [aim.x, aim.z]), near);
    camera.position.copy(eye);
    const half = Math.tan((50 * Math.PI) / 180);
    camera.fov = fov || (2 * Math.atan(half / camera.aspect) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    const p = skier ? point(skier) : aim;
    stage.follow(p);
    const now = { p, time: 0, mode: 0, v: { x: 0, y: 0, z: 0 } };
    const a = performance.now();
    look.forest?.update?.(now, camera);
    look.things?.update?.(now, camera);
    look.times.update = performance.now() - a;
    await new Promise((r) => requestAnimationFrame(r));
    const info = stage.renderer.info.render;
    const count = () => {
      stage.renderer.updateFrame?.();
      stage.draw();
      return { calls: info.drawCalls, triangles: Math.round(info.triangles) };
    };
    look.rough.visible = false;
    const mine = count();
    if (look.forest) (look.forest.group || look.forest).visible = false;
    const noForest = count();
    if (look.forest) (look.forest.group || look.forest).visible = true;
    look.rough.visible = true;
    const all = count();
    await stage.renderer.backend.device.queue.onSubmittedWorkDone();
    return { mine, noForest, all, update: look.times.update };
  };
  window.look = look;
  return look.times;
}
export { mapX, mapZ };
