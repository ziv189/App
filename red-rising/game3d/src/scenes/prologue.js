// Prologue: the marble hall. A Gold speaks to 1,200 scarless students; one of them is not what he seems.
import * as THREE from 'three';
import { SpriteActor, Crowd } from '../engine/sprites.js';
import { ease } from '../engine/director.js';
import { glow, toonMat, rng } from '../engine/fxkit.js';

const ROSTRUM_Z = -54;
const C = 'assets/chars/';

export default async function (game) {
  const { assets, audio, ui, director, renderer } = game;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0d10);
  scene.fog = new THREE.FogExp2(0x15171c, 0.011);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 900);
  const R1 = rng(3);
  const owned = [];

  const [texFloor, texMarble] = await Promise.all([assets.texture('assets/tex/marble_floor.webp'), assets.texture('assets/tex/marble_white.webp')]);

  // light: cold white falling in shafts from high windows, warm braziers by the rostrum
  scene.add(new THREE.HemisphereLight(0xc8d4e6, 0x30303a, 1.1));
  const sun = new THREE.DirectionalLight(0xf2f6ff, 2.4); sun.position.set(-40, 80, 10); scene.add(sun);
  const warmA = new THREE.PointLight(0xffa850, 140, 40, 1.6), warmB = warmA.clone();
  warmA.position.set(-7, 4.5, ROSTRUM_Z + 3); warmB.position.set(7, 4.5, ROSTRUM_Z + 3); scene.add(warmA, warmB);

  // floor
  {
    const g = new THREE.PlaneGeometry(220, 180);
    const mat = toonMat(0xffffff, { map: texFloor || null }); if (texFloor) { mat.map = texFloor.clone(); mat.map.repeat.set(28, 22); mat.map.needsUpdate = true; } else mat.color.set(0xe8e4dc);
    const m = new THREE.Mesh(g, mat); m.rotation.x = -Math.PI / 2; scene.add(m); owned.push(g, mat);
  }
  // walls and ceiling: far, dark, simple
  {
    const mat = toonMat(0xffffff, { map: texMarble || null, side: THREE.BackSide }); if (texMarble) { mat.map = texMarble.clone(); mat.map.repeat.set(10, 3); mat.map.needsUpdate = true; } else mat.color.set(0xd8d4cc);
    const g = new THREE.BoxGeometry(150, 60, 170); const m = new THREE.Mesh(g, mat); m.position.set(0, 30, -15); scene.add(m); owned.push(g, mat);
  }
  // colossal columns
  const placements = [];
  for (const x of [-26, 26]) for (let z = -62; z <= 34; z += 12) placements.push({ x, z, yaw: 0 });
  for (const x of [-14, 14]) placements.push({ x, z: -66, yaw: 0 });
  let cols = await assets.instanced('marble_column', placements, { height: 30 });
  if (!cols) {
    cols = new THREE.Group();
    const g = new THREE.CylinderGeometry(1.6, 1.8, 30, 24), mat = toonMat(0xeae6de);
    for (const p of placements) { const m = new THREE.Mesh(g, mat); m.position.set(p.x, 15, p.z); cols.add(m); }
  }
  scene.add(cols);
  // the rostrum, the lion behind it, braziers
  let rostrumTop = 4.2;
  const rostrum = await assets.model('rostrum', { height: 4.2, yaw: Math.PI / 2 });
  if (rostrum) { rostrum.position.set(0, 0, ROSTRUM_Z); scene.add(rostrum); rostrumTop = rostrum.userData.size.y; }
  else { const g = new THREE.BoxGeometry(6, 4.2, 4); const m = new THREE.Mesh(g, toonMat(0xefebe2)); m.position.set(0, 2.1, ROSTRUM_Z); scene.add(m); }
  const lion = await assets.model('lion_statue', { height: 9, yaw: Math.PI / 2 });
  if (lion) { lion.position.set(0, 0, ROSTRUM_Z - 9); scene.add(lion); }
  for (const x of [-7, 7]) {
    const b = await assets.model('brazier', { height: 2.6 });
    if (b) { b.position.set(x, 0, ROSTRUM_Z + 3); scene.add(b); }
    const fl = glow(0xffa040, 3.5, 0.9); fl.position.set(x, 2.9, ROSTRUM_Z + 3); scene.add(fl); fl.userData.flame = true;
  }
  // red and gold banners between the far columns
  for (const x of [-20, 0, 20]) {
    const g = new THREE.PlaneGeometry(6, 26), m = new THREE.Mesh(g, toonMat(x === 0 ? 0x8c1a12 : 0x7a1610, { side: THREE.DoubleSide }));
    m.position.set(x, 30, -79); scene.add(m);
    const gg = new THREE.PlaneGeometry(1.2, 26), gm = new THREE.Mesh(gg, toonMat(0xd8a030, { side: THREE.DoubleSide })); gm.position.set(x, 30, -78.9); scene.add(gm);
  }
  // shafts of light from the high windows: tall additive planes
  const beams = [];
  {
    const c = document.createElement('canvas'); c.width = 8; c.height = 256; const g2 = c.getContext('2d');
    const gr = g2.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0.0)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0.0)');
    g2.fillStyle = gr; g2.fillRect(0, 0, 8, 256);
    const tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < 7; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xdfe8ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(5 + R1() * 4, 70), mat);
      m.position.set(-30 + i * 8, 30, ROSTRUM_Z + 6 + R1() * 30); m.rotation.z = -0.5; m.rotation.y = 0.2;
      m.layers.set(1); scene.add(m); beams.push(m);
    }
  }

  // the crowd: 1,200 students facing the rostrum
  const paths = [];
  for (let i = 0; i < 8; i++) paths.push(C + `golds_back_${i}.webp`);
  for (let i = 0; i < 8; i++) paths.push(C + `golds_front_${i}.webp`);
  const atlas = await assets.atlas(paths, 192);
  const ROWS = 30, COLS = 40, darrowRow = 22, darrowCol = 26;
  const people = [];
  let crowd = null;
  if (atlas) {
    crowd = new Crowd(atlas, ROWS * COLS);
    let i = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++, i++) {
      const x = (c - COLS / 2 + 0.5) * 1.0 + (R1() - 0.5) * 0.35, z = -44 + r * 1.12 + (R1() - 0.5) * 0.3;
      const h = 1.68 + R1() * 0.24, f = Math.floor(R1() * 8);
      people.push({ x, z, h, f });
      const hide = r === darrowRow && c === darrowCol;
      crowd.set(i, new THREE.Vector3(x, 0, z), hide ? 0.001 : h, f, 0.88 + R1() * 0.18);
    }
    crowd.commit(); scene.add(crowd.mesh);
  }
  const dSpot = people.length ? people[darrowRow * COLS + darrowCol] : { x: 5, z: -20 };
  function crowdFacing(front) {
    if (!crowd) return;
    people.forEach((p, i) => { if (!(i === darrowRow * COLS + darrowCol)) { crowd.frame[i] = p.f + (front ? 8 : 0); } });
    crowd.commit();
  }

  // the speaker and the boy who does not belong
  const gold = await new SpriteActor({ poses: { raise: C + 'prologue_0.webp', still: C + 'prologue_1.webp' }, height: 1.98 }).load();
  gold.position.set(0, rostrumTop, ROSTRUM_Z + 0.6); scene.add(gold.group); gold.setPose('still');
  const darrow = await new SpriteActor({ poses: { front: C + 'prologue_2.webp', back: C + 'prologue_3.webp' }, height: 1.86 }).load();
  darrow.position.set(dSpot.x, 0, dSpot.z); darrow.setPose('back'); scene.add(darrow.group);

  function update(dt, t) {
    if (crowd) crowd.update(t);
    gold.update(dt); darrow.update(dt);
    warmA.intensity = 130 + Math.sin(t * 9) * 15; warmB.intensity = 130 + Math.sin(t * 7.3 + 1) * 15;
    beams.forEach((b, i) => { b.material.opacity = 0.12 + 0.04 * Math.sin(t * 0.3 + i); });
  }

  async function run() {
    const d = director; d.begin();
    audio.music('mus_prologue', { volume: 0.9, fade: 1.5, loop: false });
    audio.loop('amb', 'amb_hall', 0.55, { bus: 'amb' });
    camera.position.set(2, 1.6, -4); game.camLook.set(0, 11, ROSTRUM_Z); camera.lookAt(game.camLook);
    // 1. over black
    await d.wait(1.2);
    await d.say('P01', { gap: 0.6 });
    // 2. among the crowd, the columns rise, the speaker far away
    ui.fade(0, 3.5);
    d.cam([2, 1.75, -10], [0, 12, ROSTRUM_Z], 16, ease.inOut);
    await d.wait(1.5);
    gold.setPose('still');
    await d.say('P02');
    // 3. crane up over the sea of golden heads
    d.cam([-5, 13, -22], [0, 6, ROSTRUM_Z], 13, ease.inOut);
    await d.say('P03'); await d.say('P04');
    // 4. low on the speaker
    gold.setPose('raise');
    await d.cam([4.5, 2.6, ROSTRUM_Z + 13], [0, rostrumTop + 1.6, ROSTRUM_Z], 0);
    d.cam([3.0, 2.4, ROSTRUM_Z + 9], [0, rostrumTop + 1.4, ROSTRUM_Z], 9, ease.inOut);
    await d.say('P05');
    // 5. over his shoulder, down at them
    crowdFacing(true); gold.setPose('still');
    await d.cam([1.2, rostrumTop + 3.2, ROSTRUM_Z - 3], [2, 1.2, -24], 0);
    d.cam([0.6, rostrumTop + 2.6, ROSTRUM_Z - 1.6], [3, 1.4, -28], 10, ease.inOut);
    await d.say('P06');
    gold.setPose('raise');
    await d.say('P07');
    // 6. one face in the crowd
    darrow.setPose('front');
    await d.cam([dSpot.x - 1.4, 1.7, dSpot.z - 6], [dSpot.x, 1.55, dSpot.z], 0);
    audio.loopVolume('amb', 0.25, 2);
    d.cam([dSpot.x - 0.3, 1.72, dSpot.z - 2.6], [dSpot.x, 1.6, dSpot.z], 12, ease.inOut);
    await d.say('P08');
    await d.say('P09');
    await d.fov(32, 2.5);
    await d.say('P10', { gap: 0.1 });
    // hard cut to black and the title
    renderer.fx.fade.value = 1; renderer.fx.fadeColor.value.set(0x000000);
    audio.stopMusic(0.2); audio.stopAllLoops(0.2); audio.sfx('title_hit');
    ui.showCard('An unofficial fan game', 'Red Rising', 'Book One');
    await d.wait(4.2);
    ui.hideCard();
    await ui.fade(1, 0.01);
    renderer.fx.fade.value = 0;
    d.end();
    return 'flashback';
  }

  function dispose() { owned.forEach(o => o.dispose && o.dispose()); if (crowd) { crowd.mesh.geometry.dispose(); crowd.mat.dispose(); } }
  return { scene, camera, update, run, dispose };
}
