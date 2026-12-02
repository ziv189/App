// The Institute valley, in 3D and at real scale: 36 km by 45.6 km of the Valles Marineris, walled by
// cliffs 6-8 km high, with the castles of the twelve Houses, the rivers, the Greatwoods and Olympus
// floating overhead. Gold Darrow walks, runs and leaps through it in Mars gravity.
import * as THREE from 'three';
import { AtlasActor } from '../engine/sprites.js';
import { Body, HeightField } from '../engine/physics.js';
import { LAYER_SPRITES } from '../engine/renderer.js';
import { ValleyWorld, smooth, clamp } from '../valley/world.js';
import { Terrain, loadTerrainTextures, buildWater, col } from '../valley/terrain.js';
import { Places, Flora } from '../valley/props.js';
import { START, ZONE_NAMES, toWorld } from '../data/valley-data.js';

const WALK = 3.2, RUN = 7.0, WADE = 1.6, SWIM = 1.15, JUMP_V = 4.6, MAX_SLOPE = Math.cos(50 * Math.PI / 180);
const HAZE = 0xdcc29a;
const DEG = Math.PI / 180;

function makeSky(tex, sunDir) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { tSky: { value: tex }, hasTex: { value: tex ? 1 : 0 }, sunDir: { value: sunDir }, haze: { value: col(HAZE) }, zen: { value: col(0x7fa6c2) }, rot: { value: 0.32 } },
    vertexShader: /* glsl */`varying vec3 vDir;
      void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: /* glsl */`uniform sampler2D tSky; uniform float hasTex, rot; uniform vec3 sunDir, haze, zen; varying vec3 vDir;
      vec3 moon(vec3 d, vec3 at, float r, vec3 c, vec3 bg) { float a = acos(clamp(dot(d, normalize(at)), -1.0, 1.0)); return mix(bg, c, (1.0 - smoothstep(r * 0.85, r, a)) * 0.55); }
      void main() {
        vec3 d = normalize(vDir);
        float el = asin(clamp(d.y, -1.0, 1.0));
        vec3 c;
        if (hasTex > 0.5) { float u = abs(fract(atan(d.z, d.x) / 6.2831853 + 0.5 + rot) * 2.0 - 1.0); float v = 0.5 + max(el, 0.0) / 3.14159265; c = texture2D(tSky, vec2(u, clamp(v, 0.52, 0.995))).rgb; }
        else c = mix(haze, zen, smoothstep(0.0, 0.7, d.y));
        c = mix(haze, c, smoothstep(0.03, 0.34, d.y));
        c = moon(d, vec3(-0.32, 0.55, -0.77), 0.016, vec3(0.93, 0.9, 0.86), c);
        c = moon(d, vec3(0.55, 0.38, -0.74), 0.008, vec3(0.9, 0.9, 0.9), c);
        float s = dot(d, normalize(sunDir));
        c += vec3(1.0, 0.93, 0.78) * (smoothstep(0.99955, 0.9998, s) * 1.3 + pow(max(s, 0.0), 320.0) * 0.4);
        gl_FragColor = vec4(c, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  m.scale.setScalar(50000); m.frustumCulled = false; m.renderOrder = -10; m.layers.set(LAYER_SPRITES);
  return m;
}
function loadSky(path) {
  return new Promise(res => {
    const t = new THREE.TextureLoader().load(path, tx => { tx.colorSpace = THREE.NoColorSpace; tx.minFilter = THREE.LinearFilter; tx.generateMipmaps = false; res(tx); }, undefined, () => res(null));
    return t;
  });
}
const fmtDist = d => d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`;

export default async function (game) {
  const { input, audio, ui, assets } = game;
  const t0 = performance.now();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.5, 60000);
  camera.layers.enable(LAYER_SPRITES);

  // ---- the world --------------------------------------------------------------------------------
  const world = new ValleyWorld();
  const aniso = Math.min(8, game.renderer.r.capabilities.getMaxAnisotropy());
  const [tex, skyTex] = await Promise.all([loadTerrainTextures(aniso), loadSky(assets.url('assets/tex/sky_day.webp'))]);
  const terrain = new Terrain(world, tex);
  scene.add(terrain.group);
  const water = buildWater(world); scene.add(water);

  // light, haze, sky and sun
  const sunDir = new THREE.Vector3(0.42, 0.74, 0.52).normalize();
  const sun = new THREE.DirectionalLight(col(0xfff1dc), 2.35); sun.position.copy(sunDir).multiplyScalar(1000); scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(col(0xcfe0ee), col(0x9a8466), 1.45); scene.add(hemi);
  scene.fog = new THREE.FogExp2(col(HAZE), 5e-5);
  scene.background = col(HAZE);
  const sky = makeSky(skyTex, sunDir); scene.add(sky);

  const places = new Places(game, world, scene);
  const flora = new Flora(game, world, scene);
  const [sx, sz] = toWorld(START[0], START[1]);
  flora.keepClear = [sx, sz];
  await Promise.all([places.init(), flora.init()]);

  // ---- the player ------------------------------------------------------------------------------
  const meta = await assets.json('assets/chars/player.json', null);
  const actor = new AtlasActor({ path: 'assets/chars/player.webp', meta, height: 1.85 });
  if (meta) await actor.load();
  if (actor.tex) { actor.tex.colorSpace = THREE.NoColorSpace; actor.tex.needsUpdate = true; }
  scene.add(actor.group);
  terrain.update(sx, sz, true);
  const body = new Body({ radius: 0.32, height: 1.85, position: new THREE.Vector3(sx, terrain.heightAt(sx, sz) + 0.05, sz) });
  body.groundFriction = 0;
  const ground = new HeightField((x, z) => terrain.heightAt(x, z), { eps: 0.6 });
  game.physics.add(ground);
  flora.update(sx, sz, true);
  places.update(sx, body.p.y, sz, new THREE.Vector3(sx, body.p.y + 10, sz), 0);

  // ---- state -------------------------------------------------------------------------------------
  const st = {
    grounded: true, wasGrounded: true, coyote: 0, jumpBuf: 0, stagger: 0, swimming: false, wading: 0, slide: false,
    face: 'down', stepAcc: 0, zone: '', hudT: 0, audT: 0, done: false, frames: 0, ms: 0, fps: 0, lastNow: performance.now(), tris: 0,
    intro: 1,
  };
  const cam = { yaw: 0, mapYaw: 0, pitchOff: 0, dist: 14, target: body.p.clone().add(new THREE.Vector3(0, 1.2, 0)), map: 0, mapOn: false, mapAlt: 6000, shake: 0, drag: null };
  const v3 = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), wish = new THREE.Vector3();

  // right-mouse drag turns the camera
  const canvas = game.renderer.r.domElement;
  const onDown = e => { if (e.button === 2) cam.drag = [e.clientX, e.clientY]; };
  const onMove = e => { if (!cam.drag) return; cam.yaw -= (e.clientX - cam.drag[0]) * 0.006; cam.pitchOff = clamp(cam.pitchOff + (e.clientY - cam.drag[1]) * 0.004, -0.9, 0.6); cam.drag = [e.clientX, e.clientY]; };
  const onUp = e => { if (e.button === 2) cam.drag = null; };
  const noMenu = e => e.preventDefault();
  canvas.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); canvas.addEventListener('contextmenu', noMenu);

  // map labels (shown in the map view)
  const app = document.getElementById('app'), labels = document.createElement('div');
  labels.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;opacity:0;transition:none';
  app.insertBefore(labels, document.getElementById('fade'));
  const tags = places.list.filter(e => !['argos'].includes(e.id) || true).map(e => {
    const el = document.createElement('div');
    el.textContent = e.name;
    el.style.cssText = 'position:absolute;left:0;top:0;transform:translate(-50%,-100%);white-space:nowrap;font:600 13px/1.1 var(--label, sans-serif);letter-spacing:.04em;color:#15110e;background:#f1e9d8;border:2px solid #15110e;padding:2px 6px;border-radius:2px;box-shadow:2px 2px 0 #27b9cc';
    labels.appendChild(el); return { el, e };
  });
  const youTag = document.createElement('div');
  youTag.textContent = '▼ Darrow';
  youTag.style.cssText = 'position:absolute;left:0;top:0;transform:translate(-50%,-100%);font:600 14px/1 var(--label, sans-serif);color:#e0a22a;text-shadow:0 0 3px #000,0 0 3px #000';
  labels.appendChild(youTag);

  // triangle counting across the renderer's passes
  const info = game.renderer.r.info; const prevAutoReset = info.autoReset; info.autoReset = false;

  let resolveRun = null;

  function groundAt(x, z, y) {
    let g = terrain.heightAt(x, z);
    for (const e of places.list) if (e.collider) { const f = e.collider.floorAt(x, z, y); if (f > g) g = f; }
    return g;
  }

  // ---- movement --------------------------------------------------------------------------------------
  function control(dt) {
    const ax = st.done || st.intro > 0.6 ? { x: 0, y: 0 } : input.axis();
    fwd.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)); right.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
    wish.copy(right).multiplyScalar(ax.x).addScaledVector(fwd, -ax.y);
    if (wish.lengthSq() > 1) wish.normalize();
    const running = input.down('ShiftLeft', 'ShiftRight');
    let speed = running ? RUN : WALK;
    if (st.wading > 0) speed = Math.min(speed, WALK + (WADE - WALK) * clamp(st.wading, 0, 1));
    if (st.swimming) speed = SWIM;
    if (st.stagger > 0) speed *= 0.3;
    // ground slope under the feet
    const n = ground.normalAt(body.p.x, body.p.z);
    st.slide = st.grounded && n.y < MAX_SLOPE;
    const onGround = st.grounded || st.swimming;
    if (st.slide) {
      // too steep: slide down, no footing
      v3.set(n.x, 0, n.z).normalize();
      body.v.x += v3.x * 3.71 * 0.9 * dt; body.v.z += v3.z * 3.71 * 0.9 * dt;
    } else {
      const tx = wish.x * speed, tz = wish.z * speed;
      let dx = tx - body.v.x, dz = tz - body.v.z;
      const speeding = tx * tx + tz * tz > body.v.x * body.v.x + body.v.z * body.v.z;
      const a = onGround ? (speeding ? 9 : 7.5) : 1.1;
      const L = Math.hypot(dx, dz), m = a * dt;
      if (L > m) { dx *= m / L; dz *= m / L; }
      body.v.x += dx; body.v.z += dz;
    }
    // jumping, with a little forgiveness on both sides of the press
    if (input.pressed('Space')) st.jumpBuf = 0.15;
    st.jumpBuf -= dt; st.coyote = st.grounded ? 0.12 : st.coyote - dt;
    if (st.jumpBuf > 0 && st.coyote > 0 && !st.swimming && !st.slide && st.stagger <= 0 && !st.done) {
      body.v.y = JUMP_V; st.jumpBuf = 0; st.coyote = 0; st.grounded = false; st.jumped = true;
    }
  }

  function afterStep(dt, vyBefore) {
    const p = body.p;
    // keep inside the valley
    const b = world.bounds(); p.x = clamp(p.x, b.x0, b.x1); p.z = clamp(p.z, b.z0, b.z1);
    let grounded = body.grounded;
    // follow the ground down slopes instead of skipping off them
    if (!grounded && st.wasGrounded && !st.jumped && body.v.y <= 0.3 && !st.swimming) {
      const g = groundAt(p.x, p.z, p.y);
      if (p.y - g < 0.25 + Math.hypot(body.v.x, body.v.z) * dt * 1.6 && p.y >= g - 0.01) { p.y = g; body.v.y = 0; grounded = true; }
    }
    // water: wade in the shallows, float in the deep
    const wl = world.waterLevel(p.x, p.z), depth = wl - p.y;
    st.swimming = depth > 1.35;
    st.wading = depth > 0.25 ? clamp((depth - 0.25) / 1.1, 0, 1) : 0;
    if (st.swimming) {
      body.gravityScale = 0;
      body.v.y += ((wl - 1.3) - p.y) * 5 * dt - body.v.y * 2.5 * dt;
      body.v.x *= 1 - 1.5 * dt; body.v.z *= 1 - 1.5 * dt;
      grounded = false;
    } else body.gravityScale = 1;
    // landing
    if (grounded && !st.wasGrounded) {
      const impact = -vyBefore;
      if (impact > 5.5) { audio.sfx('jump_land', { volume: clamp(impact / 12, 0.4, 1), rate: 1 - clamp((impact - 5) / 40, 0, 0.25) }); cam.shake = Math.min(1, impact / 18); }
      else if (impact > 1.5) step(0.55);
      if (impact > 13) st.stagger = 0.5;
    }
    if (grounded) st.jumped = false;
    st.wasGrounded = grounded; st.grounded = grounded;
    st.stagger = Math.max(0, st.stagger - dt);
  }

  function step(vol = 0.6) {
    const rocky = places.list.some(e => e.collider && Math.hypot(body.p.x - e.x, body.p.z - e.z) < e.radius) || world.zone(body.p.x, body.p.z).endsWith('wall');
    const id = rocky && audio.has('sfx', 'step_rock') ? 'step_rock' : 'step_grass';
    audio.sfx(id, { volume: vol * (0.85 + Math.random() * 0.3), rate: 0.9 + Math.random() * 0.2 });
  }

  // ---- the player sprite -----------------------------------------------------------------------------
  const qTmp = new THREE.Quaternion(), qFlat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), upV = new THREE.Vector3(0, 1, 0);
  function animate(dt) {
    actor.group.position.copy(body.p);
    const spd = Math.hypot(body.v.x, body.v.z);
    const sx = body.v.x * right.x + body.v.z * right.z, sz = body.v.x * fwd.x + body.v.z * fwd.z;
    const airborne = !st.grounded && !st.swimming;
    if (spd > 0.35 && !st.slide) {
      if (Math.abs(sx) > Math.abs(sz) * 0.9) { st.face = 'side'; actor.setFlip(sx > 0); } else { st.face = sz > 0 ? 'up' : 'down'; actor.setFlip(false); }
    }
    const walkAnim = st.face === 'side' ? 'walk_side' : st.face === 'up' ? 'walk_up' : 'walk_down';
    if (airborne) { actor.play(walkAnim, 1e-4); actor.t = 2; }
    else if (spd > 0.35) actor.play(walkAnim, 9 * Math.pow(spd / WALK, 0.6) * (st.swimming ? 0.5 : 1));
    else if (st.face === 'down') actor.play('idle_down', 1);
    else { actor.play(walkAnim, 1e-4); actor.t = st.face === 'up' ? 3 : 1; }
    actor.update(dt);
    // shadow on the ground below, tilted to it
    const g = groundAt(body.p.x, body.p.z, body.p.y + 0.3), hAbove = Math.max(0, body.p.y - g);
    const sh = actor.shadow;
    sh.position.y = g - body.p.y + 0.06;
    const n = ground.normalAt(body.p.x, body.p.z);
    qTmp.setFromUnitVectors(upV, n); sh.quaternion.copy(qTmp).multiply(qFlat);
    sh.scale.setScalar(1 / (1 + hAbove * 0.12)); sh.material.opacity = 1 / (1 + hAbove * 0.25);
    sh.visible = !st.swimming;
    // footsteps
    if (st.grounded && !st.swimming && spd > 0.5) {
      st.stepAcc += spd * dt;
      const stride = spd > 5 ? 1.55 : 0.85;
      if (st.stepAcc > stride) { st.stepAcc = 0; step(spd > 5 ? 0.7 : 0.5); }
    }
  }

  // ---- the camera ------------------------------------------------------------------------------------
  const camPos = new THREE.Vector3(), mapPos = new THREE.Vector3(), mapLook = new THREE.Vector3(), lookAt = new THREE.Vector3(), off = new THREE.Vector3();
  function basePitch(d) { return (5 + 47 * smooth((d - 6) / 8) + 10 * smooth((d - 30) / 300)) * DEG; }
  function updateCamera(dt) {
    if (!st.done) {
      const turn = (input.down('KeyQ') ? 1 : 0) - (input.down('KeyE') ? 1 : 0);
      if (cam.mapOn) cam.mapYaw += turn * 0.9 * dt; else cam.yaw += turn * 1.7 * dt;
      if (input.down('KeyR')) cam.pitchOff = clamp(cam.pitchOff + 0.8 * dt, -0.9, 0.6);
      if (input.down('KeyF')) cam.pitchOff = clamp(cam.pitchOff - 0.8 * dt, -0.9, 0.6);
      const w = input.mouse.wheel;
      if (w) { if (cam.mapOn) cam.mapAlt = clamp(cam.mapAlt * Math.pow(1.15, w), 1500, 24000); else cam.dist = clamp(cam.dist * Math.pow(1.15, w), 6, 400); }
      if (input.pressed('Tab')) {
        cam.mapOn = !cam.mapOn;
        if (cam.mapOn) cam.mapYaw = Math.hypot(body.p.x, body.p.z) > 6000 ? Math.atan2(body.p.x, body.p.z) : cam.yaw;
      }
    }
    cam.map += ((cam.mapOn ? 1 : 0) - cam.map) * (1 - Math.exp(-2.2 * dt));
    const m = smooth(cam.map);
    // intro: from a wide view of the valley down to the player
    st.intro = Math.max(0, st.intro - dt / 4.5);
    const it = smooth(st.intro);
    const look = v3.copy(body.p); look.y += 1.2;
    cam.target.lerp(look, 1 - Math.exp(-10 * dt));
    if (cam.target.distanceTo(look) > 30) cam.target.copy(look);
    const dist = cam.dist + it * 120;
    const rawPitch = basePitch(cam.dist) + cam.pitchOff;
    const pitch = clamp(rawPitch, -6 * DEG, 85 * DEG) * (1 - it) + 14 * DEG * it;
    off.set(Math.sin(cam.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(cam.yaw) * Math.cos(pitch)).multiplyScalar(dist);
    camPos.copy(cam.target).add(off);
    for (let k = 0; k < 6 && flora.inCrown(camPos); k++) { off.multiplyScalar(0.72); camPos.copy(cam.target).add(off); }
    // never under the ground, and lift over hills between the camera and the player
    let lift = 0;
    for (let k = 1; k <= 6; k++) {
      const f = k / 6, x = cam.target.x + off.x * f, z = cam.target.z + off.z * f, need = groundAt(x, z, 1e5) + (k === 6 ? 0.6 : 0.35) - (cam.target.y + off.y * f);
      if (need > 0) lift = Math.max(lift, need / f);
    }
    camPos.y += lift;
    // the map: rise about 6 km over the player and look down the valley
    const alt = cam.mapAlt, my = cam.mapYaw;
    mapPos.set(body.p.x + Math.sin(my) * alt * 0.9, body.p.y + alt, body.p.z + Math.cos(my) * alt * 0.9);
    mapLook.set(body.p.x - Math.sin(my) * alt * 1.1, body.p.y, body.p.z - Math.cos(my) * alt * 1.1);
    camera.position.lerpVectors(camPos, mapPos, m);
    const gy = Math.max(groundAt(camera.position.x, camera.position.z, 1e5), world.waterLevel(camera.position.x, camera.position.z)) + 0.6;
    if (camera.position.y < gy) camera.position.y = gy;
    lookAt.lerpVectors(cam.target, mapLook, m);
    if (cam.shake > 0) { camera.position.y += Math.sin(game.t * 60) * cam.shake * 0.15; cam.shake = Math.max(0, cam.shake - dt * 2.5); }
    camera.lookAt(lookAt);
    // tilting further up than the camera can go low: turn the view up, the player drops to the bottom
    const tilt = clamp(-rawPitch - 6 * DEG, 0, 24 * DEG) * (1 - it) * (1 - m);
    if (tilt > 0) camera.rotateX(tilt);
    game.camLook.copy(lookAt);
    // depth range: tighter near plane when far out keeps the depth buffer precise
    const camDist = camera.position.distanceTo(lookAt);
    const near = clamp(camDist * 0.06, 0.5, 40), far = 60000;
    if (Math.abs(camera.near - near) > 0.01 || camera.far !== far) { camera.near = near; camera.far = far; camera.updateProjectionMatrix(); }
    scene.fog.density = 5e-5 * (1 - m * 0.75);
    sky.position.copy(camera.position);
    // labels
    labels.style.opacity = m > 0.05 ? String(m) : '0';
    if (m > 0.05) {
      const W = innerWidth, H = innerHeight;
      for (const t of tags) {
        v3.set(t.e.x, (t.e.y || 0) + (t.e.height || 30) + 20, t.e.z).project(camera);
        const vis = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
        t.el.style.display = vis ? '' : 'none';
        if (vis) t.el.style.transform = `translate(${(v3.x * 0.5 + 0.5) * W}px, ${(-v3.y * 0.5 + 0.5) * H}px) translate(-50%, -100%)`;
      }
      v3.copy(body.p).project(camera);
      youTag.style.transform = `translate(${(v3.x * 0.5 + 0.5) * W}px, ${(-v3.y * 0.5 + 0.5) * H}px) translate(-50%, -100%)`;
    }
  }

  // ---- HUD and sound -----------------------------------------------------------------------------------
  function hud() {
    const z = world.zone(body.p.x, body.p.z), name = ZONE_NAMES[z] || 'The Valley';
    if (name !== st.zone) { const first = !st.zone; st.zone = name; if (!first) ui.toast(name); }
    ui.meter('zone', 'Zone', name);
    const nn = places.nearest(body.p.x, body.p.z);
    if (nn) ui.meter('near', 'Nearest', `${nn.name} · ${fmtDist(nn.d)}`);
    ui.meter('alt', 'Altitude', `${Math.round(body.p.y)} m`);
  }
  function sounds() {
    const x = body.p.x, z = body.p.z;
    const woods = smooth((world.sd.greatwoods.sample(x, z) + 150) / 450);
    audio.loopVolume('forest', woods * 0.8, 0.4);
    const q = world.riverAt(x, z);
    let wv = q ? clamp(1 - (q.d - q.hw) / 380, 0, 1) : 0;
    wv = Math.max(wv, clamp(1 - (world.seaEdge.at(x) - z) / 900, 0, 1) * 0.8);
    audio.loopVolume('river', wv * 0.85, 0.4);
  }

  // ---- per frame -------------------------------------------------------------------------------------------
  function update(dt, t) {
    const now = performance.now(); st.frames++; st.ms = st.ms * 0.95 + (now - st.lastNow) * 0.05; st.lastNow = now;
    if (info.render.triangles > 0) { st.tris = info.render.triangles; info.reset(); }
    if (!st.done && input.pressed('Escape')) { st.done = true; ui.showHud(false); ui.setHelp(null); if (resolveRun) resolveRun('title'); }
    const vyBefore = body.v.y;
    control(dt);
    game.physics.step(body, dt);
    afterStep(dt, vyBefore);
    animate(dt);
    // streaming: terrain rings, trees, castle colliders
    terrain.update(body.p.x, body.p.z);
    flora.update(body.p.x, body.p.z, false, cam.map > 0.5);
    places.update(body.p.x, body.p.y, body.p.z, camera.position, t);
    updateCamera(dt);
    for (const m of water.userData.mats) m.uniforms.time.value = t;
    st.hudT -= dt; if (st.hudT <= 0 && !st.done) { st.hudT = 0.25; hud(); }
    st.audT -= dt; if (st.audT <= 0 && !st.done) { st.audT = 0.3; sounds(); }
  }

  function run() {
    return new Promise(resolve => {
      resolveRun = resolve;
      audio.music('mus_valley', { fade: 3 });
      audio.loop('amb', 'amb_valley', 0.7, { bus: 'amb' });
      audio.loop('forest', 'amb_forest', 0, { bus: 'amb' });
      audio.loop('river', 'water_river', 0, { bus: 'amb' });
      ui.showHud(true); hud();
      ui.setHelp('<b>WASD</b> walk · <b>Shift</b> run · <b>Space</b> jump · <b>Q</b>/<b>E</b> or right-drag turn · <b>R</b>/<b>F</b> tilt · <b>Wheel</b> zoom · <b>Tab</b> map · <b>M</b> mute · <b>Esc</b> title');
      ui.fade(0, 1.2);
      setTimeout(() => { if (!st.done) ui.toast('The Institute · Valles Marineris'); }, 900);
    });
  }

  function dispose() {
    canvas.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); canvas.removeEventListener('contextmenu', noMenu);
    labels.remove();
    info.autoReset = prevAutoReset;
    flora.dispose(); places.dispose(); terrain.dispose();
    water.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); for (const m of water.userData.mats) m.dispose();
    for (const k in tex) tex[k].dispose(); if (skyTex) skyTex.dispose();
    sky.geometry.dispose(); sky.material.dispose();
    scene.remove(actor.group); actor.mat.dispose(); actor.shadow.geometry.dispose(); actor.shadow.material.dispose();
    ui.setHelp(null);
  }

  const loadMs = performance.now() - t0;
  // for automated checks: state, and a way to move around without a keyboard
  const debug = {
    state: () => ({
      pos: body.p.toArray().map(v => +v.toFixed(2)), vel: body.v.toArray().map(v => +v.toFixed(2)), grounded: st.grounded, swimming: st.swimming, wading: st.wading,
      zone: st.zone, cam: { yaw: +cam.yaw.toFixed(2), dist: cam.dist, map: +cam.map.toFixed(2), pos: camera.position.toArray().map(v => Math.round(v)) },
      tris: st.tris, frameMs: +st.ms.toFixed(1), loadMs: Math.round(loadMs), worldMs: Math.round(world.buildMs),
      flora: flora.counts, floraTris: flora.triangles, terrainTris: terrain.triangles, evals: terrain.near.evals + terrain.mid.evals,
      models: places.stats.models.length, fallbacks: places.stats.fallbacks, floraModels: flora.stats.models, floraFallbacks: flora.stats.fallbacks,
      colliders: game.physics.colliders.length, textures: Object.fromEntries(Object.entries(tex).map(([k, v]) => [k, !!v.userData.ok])), sky: !!skyTex,
    }),
    teleport(px, py) { const [x, z] = toWorld(px, py); terrain.update(x, z, true); body.p.set(x, terrain.heightAt(x, z) + 0.05, z); body.v.set(0, 0, 0); cam.target.copy(body.p); flora.update(x, z, true); st.intro = 0; },
    camera(o) { Object.assign(cam, o); if (o.intro === 0) st.intro = 0; },
    skipIntro() { st.intro = 0; },
    look(px, py) { const [x, z] = toWorld(px, py); cam.yaw = Math.atan2(body.p.x - x, body.p.z - z); },
  };

  return { scene, camera, update, run, dispose, debug, world, terrain, places, flora, body };
}
