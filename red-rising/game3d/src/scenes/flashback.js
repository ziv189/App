// Flashback: the Common, ten years earlier. Darrow's father on the gallows, seen from a six-year-old's
// height. The hanging itself stays off-screen: we see the crowd, the family, the boots, a flower.
import * as THREE from 'three';
import { SpriteActor, Crowd } from '../engine/sprites.js';
import { ease } from '../engine/director.js';
import { glow, toonMat, rng, noise3 } from '../engine/fxkit.js';

const C = 'assets/chars/';
const PLAT_H = 1.05;          // the gallows platform: low enough for a child to reach the boots

export default async function (game) {
  const { assets, audio, ui, director, renderer } = game;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x080503);
  scene.fog = new THREE.FogExp2(0x1c120a, 0.016);
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 700);
  const R1 = rng(21);
  const owned = [];
  const [texDirt, texRock, texMetal, texConcrete] = await Promise.all([
    assets.texture('assets/tex/red_dirt.webp'), assets.texture('assets/tex/shaft_rock.webp'), assets.texture('assets/tex/worn_metal.webp'), assets.texture('assets/tex/concrete.webp')]);
  const tm = (tex, rep, col = 0xffffff, extra = {}) => { const m = toonMat(col, extra); if (tex) { m.map = tex.clone(); m.map.repeat.set(rep[0], rep[1]); m.map.needsUpdate = true; } return m; };

  // sodium-yellow light, rasping ventilators
  scene.add(new THREE.HemisphereLight(0xd8a060, 0x2a1408, 1.2));
  const key = new THREE.PointLight(0xffc070, 900, 90, 1.4); key.position.set(0, 30, 6); scene.add(key);
  const fill = new THREE.PointLight(0xff9a50, 120, 30, 1.5); fill.position.set(-6, 5, 10); scene.add(fill);

  // the plaza and the tiers of the Common
  {
    const g = new THREE.CircleGeometry(48, 64); const m = new THREE.Mesh(g, tm(texDirt, [14, 14], 0x8a6252)); m.rotation.x = -Math.PI / 2; scene.add(m); owned.push(g);
    for (let k = 0; k < 6; k++) {
      const r = 48 + k * 9, h = 7;
      const wall = new THREE.CylinderGeometry(r, r, h, 72, 3, true);
      const pos = wall.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const a = Math.atan2(v.z, v.x); const n = noise3(Math.cos(a) * 3, (v.y + k * 7) / 4, Math.sin(a) * 3) * 1.2; pos.setXYZ(i, Math.cos(a) * (r + n), v.y, Math.sin(a) * (r + n)); }
      wall.computeVertexNormals();
      const wm = new THREE.Mesh(wall, tm(texRock, [24, 1], 0xc08060, { side: THREE.BackSide })); wm.position.y = k * h + h / 2; scene.add(wm); owned.push(wall);
      const ledge = new THREE.RingGeometry(r, r + 9, 72, 1); const lm = new THREE.Mesh(ledge, tm(texConcrete, [30, 1], 0x9a8070, { side: THREE.DoubleSide }));
      lm.rotation.x = -Math.PI / 2; lm.position.y = (k + 1) * h; scene.add(lm); owned.push(ledge);
      // lit doorways and windows along each tier
      for (let i = 0; i < 40; i++) {
        if (R1() < 0.35) continue;
        const a = i / 40 * Math.PI * 2 + k * 0.13, rr = r - 0.1, y = k * h + 1.4 + R1() * 2.5;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.2 + R1(), 1.6 + R1() * 0.8), new THREE.MeshBasicMaterial({ color: R1() < 0.2 ? 0x6a8aa0 : 0xffb860 }));
        win.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); win.lookAt(0, y, 0); scene.add(win);
        if (R1() < 0.25) { const gl = glow(0xffa850, 3, 0.5); gl.position.copy(win.position).multiplyScalar(0.97); scene.add(gl); }
      }
    }
    // the sheer wall above and the ceiling with the Pot, the Grays' fortress
    const top = new THREE.CylinderGeometry(102, 102, 40, 72, 1, true); const tmesh = new THREE.Mesh(top, tm(texRock, [30, 4], 0x7a5040, { side: THREE.BackSide })); tmesh.position.y = 62; scene.add(tmesh); owned.push(top);
    const ceil = new THREE.CircleGeometry(104, 64); const cm = new THREE.Mesh(ceil, tm(texRock, [12, 12], 0x5a3a2a, { side: THREE.DoubleSide })); cm.rotation.x = Math.PI / 2; cm.position.y = 82; scene.add(cm); owned.push(ceil);
    const pot = new THREE.Mesh(new THREE.SphereGeometry(16, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), tm(texMetal, [4, 2], 0x8a8a90, { side: THREE.DoubleSide }));
    pot.position.set(0, 82, -12); scene.add(pot);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const w = glow(0x9ad0ff, 3.2, 0.7); w.position.set(Math.cos(a) * 12, 74, -12 + Math.sin(a) * 12); scene.add(w); }
  }
  // ventilators that rasp overhead
  const fans = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + 0.4;
    const f = await assets.model('vent_fan', { size: 7 });
    if (f) { f.position.set(Math.cos(a) * 99, 60, Math.sin(a) * 99); f.lookAt(0, 60, 0); scene.add(f); fans.push(f); }
  }
  // the holoCan hanging over the plaza, its four faces glowing
  const holo = await assets.model('holocan', { size: 11 });
  const holoGlow = glow(0x9ccfff, 26, 0.35); holoGlow.position.set(0, 34, -2); scene.add(holoGlow);
  if (holo) { holo.position.set(0, 29, -2); scene.add(holo); }
  // taverns on the lowest ring
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * 0.62 + i * 0.32;
    const t = await assets.model('tavern_front', { height: 7 });
    if (t) { t.position.set(Math.cos(a) * 46.5, 0, Math.sin(a) * 46.5); t.rotation.y = -a - Math.PI / 2; scene.add(t); }
  }

  // the gallows: built here, low steel platform, steps, crossbeam, a rope that the camera never follows
  const gal = new THREE.Group(); scene.add(gal);
  {
    const steel = tm(texMetal, [2, 2], 0x8a6a5a);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(5, 0.25, 3.4), steel); plat.position.y = PLAT_H - 0.12; gal.add(plat);
    for (const [x, z] of [[-2.3, -1.5], [2.3, -1.5], [-2.3, 1.5], [2.3, 1.5]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, PLAT_H, 0.2), steel); l.position.set(x, PLAT_H / 2, z); gal.add(l); }
    for (let s = 0; s < 4; s++) { const st = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 0.4), steel); st.position.set(3.2 + s * 0.4 * 0, PLAT_H - 0.25 - s * 0.26, -1 + s * 0.42); st.position.x = 3.1; gal.add(st); }
    for (const x of [-1.6, 1.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 6.2, 0.28), steel); p.position.set(x, PLAT_H + 3.1, -0.9); gal.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.3, 0.3), steel); beam.position.set(0, PLAT_H + 6.1, -0.9); gal.add(beam);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.8), steel); box.position.set(-1.6, PLAT_H + 0.4, 0.6); gal.add(box);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.2, 6), toonMat(0x6a5038)); rope.position.set(0, PLAT_H + 4.5, -0.4); gal.add(rope);
  }
  // the father: only his boots at the platform's edge, a flower in the left one later
  const boots = await new SpriteActor({ poses: { boots: C + 'father_boots_0.webp' }, height: 0.95, shadow: false }).load();
  boots.position.set(0, PLAT_H - 0.22, 1.55); scene.add(boots.group);

  // the crowd of Reds around the gallows
  const paths = [];
  for (let i = 0; i < 8; i++) paths.push(C + `reds_back_${i}.webp`);
  for (let i = 0; i < 8; i++) paths.push(C + `reds_front_${i}.webp`);
  const atlas = await assets.atlas(paths, 160);
  const people = [];
  let crowd = null;
  if (atlas) {
    for (let i = 0; i < 520; i++) {
      const a = (R1() * 1.55 + 0.22) * Math.PI, r = 7.5 + Math.sqrt(R1()) * 30;   // a horseshoe in front of the gallows
      const x = Math.cos(a) * r * 0.9, z = Math.sin(a) * r + 2.5;
      if (Math.hypot(x - 0.3, z - 9.3) < 3.2) continue;   // leave room for the family
      people.push({ x, z, h: 1.55 + R1() * 0.3, f: Math.floor(R1() * 8) });
    }
    crowd = new Crowd(atlas, people.length);
    people.forEach((p, i) => crowd.set(i, new THREE.Vector3(p.x, 0, p.z), p.h, p.f, 0.75 + R1() * 0.25));
    crowd.commit(); scene.add(crowd.mesh);
  }
  // people face the gallows: show their fronts when the camera stands between them and it
  function faceCrowd() {
    if (!crowd) return;
    const cp = camera.position;
    people.forEach((p, i) => {
      const toG = new THREE.Vector2(-p.x, -p.z).normalize(), toC = new THREE.Vector2(cp.x - p.x, cp.z - p.z).normalize();
      crowd.frame[i] = p.f + (toG.dot(toC) > 0.2 ? 8 : 0);
    });
    crowd.commit();
  }

  // the family
  const kidH = 1.12;
  const dar = await new SpriteActor({ poses: { front: C + 'kids_0.webp', back: C + 'kids_1.webp' }, height: kidH }).load();
  const eo = await new SpriteActor({ poses: { walk: C + 'kids_2.webp', give: C + 'kids_3.webp', run: C + 'kids_4.webp' }, height: 1.08 }).load();
  const kie = await new SpriteActor({ poses: { sob: C + 'kids_5.webp' }, height: 1.32 }).load();
  const lea = await new SpriteActor({ poses: { sing: C + 'family_0.webp', back: C + 'family_1.webp' }, height: 1.45 }).load();
  const mom = await new SpriteActor({ poses: { front: C + 'family_2.webp', back: C + 'family_3.webp' }, height: 1.74 }).load();
  dar.position.set(0, 0, 9); kie.position.set(0.85, 0, 9.25); mom.position.set(-0.75, 0, 9.7); lea.position.set(1.75, 0, 9.55);
  eo.position.set(4.2, 0, 12.5);
  for (const a of [dar, eo, kie, lea, mom]) scene.add(a.group);
  function familyFacing(front) { dar.setPose(front ? 'front' : 'back'); mom.setPose(front ? 'front' : 'back'); lea.setPose(front ? 'sing' : 'back'); }

  let flick = 1;
  function update(dt, t) {
    if (crowd) crowd.update(t);
    for (const a of [dar, eo, kie, lea, mom, boots]) a.update(dt);
    fans.forEach((f, i) => { f.children[0].rotation.z += dt * (1.5 + i * 0.2); });
    key.intensity = 900 * flick * (0.96 + 0.04 * Math.sin(t * 40));
  }

  async function run() {
    const d = director; d.begin();
    audio.loop('amb', 'amb_common', 0.7, { bus: 'amb' });
    audio.music(null);
    // 1. from behind the family, at a child's height
    familyFacing(false); eo.setPose('walk');
    await d.cam([0.6, 1.1, 16], [0, 2.2, 0], 0); faceCrowd();
    await d.wait(0.8);
    ui.fade(0, 2.5);
    d.cam([0.3, 1.1, 13], [0, 2.4, 0], 9, ease.inOut);
    await d.say('F01');
    // 2. up past the crowd to the holoCan and back down to the platform
    await d.cam([-5, 1.2, 12], [0, 6, 0], 0); faceCrowd();
    d.tween(k => { game.camLook.set(0, 6 + Math.sin(k * Math.PI) * 24, -1); camera.lookAt(game.camLook); }, 9);
    await d.say('F02');
    // 3. the family, from the front: a boy who does not cry
    familyFacing(true);
    await d.cam([0.25, 1.0, 5.2], [0.2, 0.95, 9.2], 0); faceCrowd();
    d.cam([0.1, 1.0, 6.2], [0.1, 0.9, 9.1], 8, ease.inOut);
    await d.say('F03');
    // 4. little Eo and the flower
    familyFacing(false);
    await d.cam([2.8, 0.85, 4.6], [0.2, 0.9, 1.8], 0); faceCrowd();
    eo.position.set(3.6, 0, 8.5); eo.setPose('walk'); eo.setFlip(true);
    d.tween(k => { eo.position.set(3.6 - k * 3.3, 0, 8.5 - k * 6.5); }, 4.5, ease.linear);
    const f04 = d.say('F04');
    await d.wait(4.6); eo.setPose('give'); eo.setFlip(false); audio.sfx('step_rock', { volume: 0.3 });
    await d.wait(2.0); eo.setPose('run'); eo.setFlip(false);
    d.tween(k => { eo.position.set(0.3 + k * 3.8, 0, 2 + k * 9); }, 3, ease.in);
    await f04;
    // 5. Leanna sings
    audio.music('mus_lament', { volume: 1.0, fade: 1.5, loop: false });
    familyFacing(true);
    await d.cam([2.6, 1.25, 6.4], [1.75, 1.15, 9.5], 0); faceCrowd();
    d.cam([2.2, 1.22, 7.1], [1.75, 1.15, 9.5], 9, ease.inOut);
    await d.say('F05', { gap: 2.2 });
    // 6. the boots, from below; the lights dip; we look away
    familyFacing(false);
    await d.cam([0.35, 0.95, 4.0], [0, PLAT_H + 0.3, 1.5], 0); faceCrowd();
    d.cam([0.3, 0.95, 3.4], [0, PLAT_H + 1.6, 1.3], 10, ease.inOut);
    const f06 = d.say('F06', { gap: 0.6 });
    await d.wait(3.2);
    d.tween(k => { flick = 1 - 0.75 * Math.sin(k * Math.PI); }, 1.2);
    await f06;
    await ui.fade(1, 0.25);
    // 7. a dry-eyed boy
    familyFacing(true);
    await d.cam([0.05, 0.98, 7.6], [0, 0.85, 9], 0); faceCrowd();
    await ui.fade(0, 1.2);
    await d.say('F07', { gap: 1.2 });
    audio.stopMusic(3); audio.stopAllLoops(3);
    await ui.fade(1, 2.5);
    d.end();
    return 'shaft';
  }

  function dispose() { owned.forEach(o => o.dispose && o.dispose()); if (crowd) { crowd.mesh.geometry.dispose(); crowd.mat.dispose(); } }
  return { scene, camera, update, run, dispose };
}
