// Chapter 1, "Helldiver": the playable shaft.
//   A. Drill: ten fingers on ten keys, free helium-3 veins without cracking them, beat Gamma's pace,
//      cut down pitvipers climbing the claw. The radio argument plays out, then the math.
//   B. The leap: 84 m down the gap between the drill and the wall in Mars gravity. Kick between
//      wall and drill to bleed speed, dodge viper nests, arrive slow enough to catch the gear.
//   C. The scan: lower yourself feet-first between the white-hot fingers to scan the gas pocket.
import * as THREE from 'three';
import { Body, Tube, Cylinder, MARS_G } from '../engine/physics.js';
import { SpriteActor } from '../engine/sprites.js';
import { ease } from '../engine/director.js';
import { glow, toonMat, Sparks, rng, noise3 } from '../engine/fxkit.js';

const R = 9;              // shaft radius (m)
const DRILL_R = 3;        // drill body radius
const SEAT_Y = 100;       // top of the claw, Darrow's seat
const ARM_Y0 = 14;        // bottom of the arm (top of the palm)
const PALM_Y = 8;         // palm block bottom, where the fingers start
const GEAR_Y = 16;        // ring of gears just above the palm
const CREW_Y = 600;       // the crew hangs half a kilometre up
const MOUTH_Y = 1000;
const FINGERS = 10;
const GAS = { angle: (6.5 / FINGERS) * Math.PI * 2, r: 5.4, y: 0.5 };   // between fingers 6 and 7
const KEYS = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'];
const KEYLABEL = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';'];
const TARGET = 156.5;     // Gamma's pace, kg/h

const P = 'assets/chars/';
const POSES = {
  sit: P + 'darrow_shaft_a_0.webp', fall: P + 'darrow_shaft_a_3.webp', flip: P + 'darrow_shaft_a_1.webp', kick: P + 'darrow_shaft_a_2.webp',
  hang: P + 'darrow_shaft_a_4.webp', blade: P + 'darrow_shaft_a_5.webp', front: P + 'darrow_shaft_b_0.webp', back: P + 'darrow_shaft_b_1.webp',
  crouch: P + 'darrow_shaft_b_4.webp', scan: P + 'darrow_shaft_b_5.webp',
};

export default async function (game) {
  const { assets, audio, ui, director, input, renderer } = game;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050302);
  scene.fog = new THREE.FogExp2(0x160a04, 0.0055);
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1600);
  game.camLook.set(0, 60, 0);
  const R1 = rng(7);
  const disposables = [];

  // ---------------------------------------------------------------- textures
  const [texRock, texHot, texMetal, texVein] = await Promise.all([
    assets.texture('assets/tex/shaft_rock.webp'), assets.texture('assets/tex/shaft_rock_hot.webp'),
    assets.texture('assets/tex/worn_metal.webp'), assets.texture('assets/tex/he3_vein.webp'),
  ]);

  // ---------------------------------------------------------------- lights
  scene.add(new THREE.HemisphereLight(0xa0684a, 0x2a120a, 1.5));
  const camLamp = new THREE.PointLight(0xffe2c4, 90, 42, 1.3); camera.add(camLamp); scene.add(camera);   // a fill light that travels with the view
  const hotLight = new THREE.PointLight(0xffa040, 520, 120, 1.35); hotLight.position.set(0, 4, 0); scene.add(hotLight);
  const seatLightA = new THREE.PointLight(0xffd040, 55, 30, 1.7); seatLightA.position.set(3.2, SEAT_Y + 1.0, 3.2); scene.add(seatLightA);
  const seatLightB = new THREE.PointLight(0xffd040, 55, 30, 1.7); seatLightB.position.set(-3.2, SEAT_Y + 1.0, -3.2); scene.add(seatLightB);
  const scanLight = new THREE.PointLight(0xd8f0ff, 0, 6, 2); scene.add(scanLight);

  // ---------------------------------------------------------------- the shaft wall (rough, displaced outward)
  function shaftWall(y0, y1, tex, repV, emissive = 0x000000, emissiveIntensity = 0) {
    const h = y1 - y0, seg = Math.max(8, Math.round(h / 6));
    const g = new THREE.CylinderGeometry(R, R, h, 72, seg, true);
    const pos = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const a = Math.atan2(v.z, v.x), y = v.y + (y0 + y1) / 2;
      const n = noise3(Math.cos(a) * 2.2, y / 7, Math.sin(a) * 2.2) * 0.9 + noise3(Math.cos(a) * 7, y / 2.2, Math.sin(a) * 7) * 0.35;
      const r = R + 0.15 + n * 1.1;
      pos.setXYZ(i, Math.cos(a) * r, v.y, Math.sin(a) * r);
    }
    g.computeVertexNormals();
    if (tex) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; }
    const mat = toonMat(0xffffff, { map: tex ? tex.clone() : null, side: THREE.BackSide, emissive, emissiveIntensity });
    if (mat.map) { mat.map.repeat.set(5, h / repV); mat.map.needsUpdate = true; }
    if (!tex) mat.color.set(0x6b2a18);
    const m = new THREE.Mesh(g, mat); m.position.y = (y0 + y1) / 2; scene.add(m); disposables.push(g, mat);
    return m;
  }
  shaftWall(0, 22, texHot || texRock, 11, 0xff5a1a, texHot ? 0.22 : 0.15);
  shaftWall(22, MOUTH_Y, texRock, 11);

  // the rock face at the bottom, glowing where the fingers melt it
  {
    const g = new THREE.CircleGeometry(R + 1.2, 64);
    const mat = toonMat(0xffffff, { map: texHot ? texHot.clone() : null, emissive: 0xff5a10, emissiveIntensity: 0.35 });
    if (mat.map) { mat.map.repeat.set(2, 2); mat.map.needsUpdate = true; } else mat.color.set(0xb04010);
    const m = new THREE.Mesh(g, mat); m.rotation.x = -Math.PI / 2; m.position.y = 0; scene.add(m); disposables.push(g, mat);
  }

  // helium-3 veins glinting in the wall above
  const veinGlints = [];
  {
    const mat = new THREE.MeshBasicMaterial({ color: 0xdfe8f0, map: texVein || null, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
    for (let i = 0; i < 160; i++) {
      const a = R1() * Math.PI * 2, y = 24 + Math.pow(R1(), 1.6) * 520, len = 1.5 + R1() * 4;
      const g = new THREE.PlaneGeometry(len, 0.12 + R1() * 0.25);
      const m = new THREE.Mesh(g, mat.clone());
      m.position.set(Math.cos(a) * (R - 0.25), y, Math.sin(a) * (R - 0.25));
      m.lookAt(0, y, 0); m.rotateZ((R1() - 0.5) * 1.4);
      m.userData.ph = R1() * 10; scene.add(m); veinGlints.push(m); disposables.push(g);
    }
  }

  // work lamps bolted to the wall all the way up: they show how deep the shaft is
  for (let y = 30, k = 0; y < CREW_Y - 40; y += 24, k++) {
    for (const off of [0, Math.PI]) {
      const a = k * 0.9 + off, gl = glow(0xffc66a, 2.4, 0.85);
      gl.position.set(Math.cos(a) * (R - 0.35), y, Math.sin(a) * (R - 0.35)); scene.add(gl);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }));
      lamp.position.copy(gl.position); scene.add(lamp);
    }
  }

  // the crew, half a kilometre up: lamps on lines
  {
    const pts = [], lines = [];
    for (let i = 0; i < 46; i++) {
      const a = R1() * Math.PI * 2, r = 6 + R1() * 2.3, y = CREW_Y - 30 + R1() * 70;
      pts.push(Math.cos(a) * r, y, Math.sin(a) * r);
      lines.push(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) * (r + 0.4), MOUTH_Y, Math.sin(a) * (r + 0.4));
    }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const pm = new THREE.PointsMaterial({ color: 0xffe08a, size: 2.6, map: glow().material.map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const p = new THREE.Points(pg, pm); p.layers.set(1); scene.add(p);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    const l = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a1a12 })); scene.add(l);
    disposables.push(pg, pm, lg);
  }

  // ---------------------------------------------------------------- the clawDrill
  const drill = new THREE.Group(); scene.add(drill);
  const metal = toonMat(0xffffff, { map: texMetal || null }); if (texMetal) { metal.map = texMetal.clone(); metal.map.repeat.set(3, 6); metal.map.needsUpdate = true; } else metal.color.set(0x7a2a1a);
  // arm: stacked Tripo sections, or a ribbed cylinder
  const armSection = await assets.model('clawdrill_arm', { height: 12 });
  const armH = SEAT_Y - 2 - ARM_Y0;
  if (armSection) {
    const n = Math.ceil(armH / 12);
    for (let i = 0; i < n; i++) {
      const s = i === 0 ? armSection : armSection.clone(true);
      const k = 6.2 / Math.max(s.userData.size.x, s.userData.size.z);
      s.scale.set(k, 1, k);
      s.position.y = ARM_Y0 + i * 12; s.rotation.y = i * 0.9; drill.add(s);
    }
  } else {
    const g = new THREE.CylinderGeometry(DRILL_R, DRILL_R, armH, 32, 1); const m = new THREE.Mesh(g, metal); m.position.y = ARM_Y0 + armH / 2; drill.add(m);
    for (let y = ARM_Y0 + 3; y < SEAT_Y - 3; y += 6) { const rg = new THREE.TorusGeometry(DRILL_R + 0.05, 0.22, 6, 32); const r = new THREE.Mesh(rg, metal); r.rotation.x = Math.PI / 2; r.position.y = y; drill.add(r); }
  }
  // palm
  const palm = null;   // the Tripo palm came out as a tilted fist; the palm is built here instead
  if (palm) { palm.position.y = PALM_Y - 0.6; palm.rotation.x = 0; drill.add(palm); }
  else { const g = new THREE.CylinderGeometry(DRILL_R + 1.2, DRILL_R + 0.6, ARM_Y0 - PALM_Y, 24); const m = new THREE.Mesh(g, metal); m.position.y = (PALM_Y + ARM_Y0) / 2; drill.add(m); }
  // seat
  const seat = await assets.model('clawdrill_seat', { size: 6 });
  if (seat) { seat.position.y = SEAT_Y - 0.15 - seat.userData.size.y; drill.add(seat); }
  else {
    const g = new THREE.CylinderGeometry(DRILL_R + 0.4, DRILL_R, 2.4, 24); const m = new THREE.Mesh(g, metal); m.position.y = SEAT_Y - 1; drill.add(m);
    const sg = new THREE.BoxGeometry(1.2, 0.3, 1.2); const s = new THREE.Mesh(sg, toonMat(0x3a2a20)); s.position.set(0, SEAT_Y + 0.4, 0.4); s.rotation.x = -0.4; drill.add(s);
  }
  // the ring of sulfur lamps round the seat
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, x = Math.cos(a) * (DRILL_R + 0.5), z = Math.sin(a) * (DRILL_R + 0.5);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
    lamp.position.set(x, SEAT_Y - 0.3, z); drill.add(lamp);
    const gl = glow(0xffcf40, 1.4, 0.7); gl.position.copy(lamp.position); drill.add(gl);
  }
  // gears just above the fingers: the handholds of phase C
  const gearModel = await assets.model('drill_gear', { size: 2.2 });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.2;
    let gm;
    if (gearModel) { gm = i === 0 ? gearModel : gearModel.clone(true); }
    else { gm = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.28, 6, 14), metal); }
    gm.position.set(Math.cos(a) * (DRILL_R + 0.55), GEAR_Y, Math.sin(a) * (DRILL_R + 0.55));
    gm.lookAt(0, GEAR_Y, 0); drill.add(gm);
  }

  // ten tentacle fingers: jointed chains reaching from the palm to the rock face, tips white-hot
  const fingers = [];
  const fingerMat = toonMat(0x8a7064, { map: metal.map || null }); if (!metal.map) fingerMat.color.set(0x5a2418);
  for (let i = 0; i < FINGERS; i++) {
    const a = i / FINGERS * Math.PI * 2;
    const pivot = new THREE.Group(); pivot.position.set(Math.cos(a) * (DRILL_R + 0.6), PALM_Y, Math.sin(a) * (DRILL_R + 0.6));
    pivot.rotation.y = -a; drill.add(pivot);
    const reach = 1.6 + (i % 3) * 0.7;   // how far out the tip sits
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(reach * 0.35, -2.6, 0), new THREE.Vector3(reach * 0.8, -5.2, 0), new THREE.Vector3(reach, -7.4, 0)]);
    const tg = new THREE.TubeGeometry(curve, 24, 0.42, 10, false);
    const r = tg.attributes.position, v = new THREE.Vector3();
    for (let k = 0; k < r.count; k++) { v.fromBufferAttribute(r, k); }   // keep as is
    const tube = new THREE.Mesh(tg, fingerMat); pivot.add(tube);
    // joints
    for (let k = 1; k < 4; k++) { const p = curve.getPoint(k / 4); const j = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), fingerMat); j.position.copy(p); pivot.add(j); }
    const tipPos = curve.getPoint(1);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 10), new THREE.MeshBasicMaterial({ color: 0xfff6d0 }));
    tip.position.copy(tipPos).add(new THREE.Vector3(0, -0.3, 0)); tip.rotation.z = Math.PI; pivot.add(tip);
    const tg2 = glow(0xffb050, 5, 0.95); tg2.position.copy(tip.position); pivot.add(tg2);
    fingers.push({ pivot, a, tip, glow: tg2, dip: 0, phase: R1() * 6, reach });
  }
  function fingerTipWorld(i, out = new THREE.Vector3()) { return fingers[i].tip.getWorldPosition(out); }

  // pitviper nests on the walls, for the leap
  const nests = [];
  const nestModel = await assets.model('pitviper_nest', { size: 1.6 });
  for (let i = 0; i < 9; i++) {
    const a = (i * 2.39996) % (Math.PI * 2), y = 26 + i * 7.6 + R1() * 3, onDrill = i % 3 === 2;
    const rr = onDrill ? DRILL_R + 0.4 : R - 0.5;
    let n = nestModel ? (i === 0 ? nestModel : nestModel.clone(true)) : new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), toonMat(0x15100d));
    n.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); n.lookAt(0, y, 0);
    scene.add(n);
    const eye = glow(0x9cff6a, 0.6, 0.7); eye.position.copy(n.position).multiplyScalar(onDrill ? 1.12 : 0.97); eye.position.y = y + 0.3; scene.add(eye);
    nests.push({ p: n.position.clone(), alive: true, mesh: n });
  }

  // the gas pocket: a dark, shimmering hollow in the rock face between two fingers
  const gasP = new THREE.Vector3(Math.cos(GAS.angle) * GAS.r, GAS.y, Math.sin(GAS.angle) * GAS.r);
  const gasGlow = glow(0x6ab0ff, 3.2, 0.5); gasGlow.position.copy(gasP).add(new THREE.Vector3(0, 0.6, 0)); scene.add(gasGlow);
  {
    const g = new THREE.CircleGeometry(1.4, 32); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x1a2440 }));
    m.rotation.x = -Math.PI / 2; m.position.copy(gasP).add(new THREE.Vector3(0, 0.05, 0)); scene.add(m); disposables.push(g);
  }

  const sparks = new Sparks(scene, 400, 0xffc860);

  // ---------------------------------------------------------------- Darrow
  const darrow = await new SpriteActor({ poses: POSES, height: 1.8, shadow: false }).load();
  scene.add(darrow.group);
  const seatSpot = new THREE.Vector3(0, SEAT_Y + 0.15, 0.35);
  darrow.position.copy(seatSpot); darrow.setPose('sit');

  // ---------------------------------------------------------------- pitvipers (procedural: a chain of shiny black segments)
  class Viper {
    constructor(startAngle, startY) {
      this.g = new THREE.Group(); scene.add(this.g); this.segs = []; this.hist = [];
      const mat = toonMat(0x0b0908, { emissive: 0x0a0a0a });
      for (let k = 0; k < 18; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.34 * (1 - k / 24), 10, 8), mat); s.scale.set(1, 0.75, 1.25);
        this.g.add(s); this.segs.push(s);
      }
      this.eyes = glow(0xa0ff70, 0.5, 0.9); this.g.add(this.eyes);
      this.a = startAngle; this.y = startY; this.alive = true; this.dead = false; this.vy = 0; this.spin = 0; this.t = 0;
      audio.loop('viper', 'viper_slither', 0.5);
    }
    head() { return new THREE.Vector3(Math.cos(this.a) * (DRILL_R + 0.35), this.y, Math.sin(this.a) * (DRILL_R + 0.35)); }
    update(dt) {
      this.t += dt;
      if (this.alive) { this.y += dt * 2.0; this.a += dt * 0.55 + Math.sin(this.t * 3) * dt * 0.8; }
      else { this.vy -= MARS_G * dt; this.y += this.vy * dt; this.spin += dt * 4; }
      const h = this.head(); this.hist.unshift(h); if (this.hist.length > 90) this.hist.pop();
      this.segs.forEach((s, k) => { const p = this.hist[Math.min(this.hist.length - 1, k * 4)]; s.position.copy(p); if (!this.alive) s.position.x += Math.sin(this.spin + k) * 0.3; });
      this.eyes.position.copy(h).add(new THREE.Vector3(0, 0.15, 0));
      if (this.y < -5) this.remove();
    }
    remove() { this.dead = true; scene.remove(this.g); this.segs.forEach(s => s.geometry.dispose()); }
  }
  let vipers = [];

  // ---------------------------------------------------------------- the drill game
  const S = game.stats = { kg: 0, bestRate: 0, vipers: 0, kicks: 0, cracked: 0 };
  const cols = [];
  const R2 = rng(11);
  function cell() { const r = R2(); return r < 0.25 ? { t: 'v', kg: 2.6 + R2() * 1.4 } : r < 0.37 ? { t: 'h', hp: 2 } : { t: 'r', hp: 1 }; }
  for (let i = 0; i < FINGERS; i++) { cols.push([]); for (let k = 0; k < 6; k++) cols[i].push(cell()); }
  const drillState = { on: false, heat: 0, stall: 0, clock: 0, flashes: [], streak: [], halted: false, lastBark: {}, notice: '' };
  const panel = ui.panel; const pctx = panel.getContext('2d');
  function sizePanel() { const w = Math.min(760, innerWidth - 24), h = Math.round(w * 0.28); const dpr = Math.min(2, devicePixelRatio || 1); panel.width = w * dpr; panel.height = h * dpr; panel.style.height = h + 'px'; pctx.setTransform(dpr, 0, 0, dpr, 0, 0); drillState.pw = w; drillState.ph = h; }
  sizePanel();
  panel.style.pointerEvents = 'auto';
  panel.onpointerdown = e => { if (!drillState.on) return; const r = panel.getBoundingClientRect(); const lane = Math.floor((e.clientX - r.left) / r.width * FINGERS); pressLane(Math.max(0, Math.min(FINGERS - 1, lane))); };

  function bark(id, cool = 15) { const now = game.t; if ((drillState.lastBark[id] || -99) + cool > now || director.active) return; drillState.lastBark[id] = now; director.say(id, { wait: false }); }
  function pressLane(i) {
    const D = drillState; if (!D.on || D.halted) return;
    if (D.stall > 0) { audio.sfx('heat_alarm', { volume: 0.25 }); return; }
    const col = cols[i], c = col[0], f = fingers[i];
    f.dip = 1;
    const tipW = fingerTipWorld(i);
    if (c.t === 'v') {                    // cracked a vein
      col.shift(); col.push(cell()); D.heat += 16; S.cracked++;
      D.flashes.push({ lane: i, t: 0.5, color: '#ff4a3a', text: 'CRACKED' });
      audio.sfx('vein_crack', { volume: 0.9 }); sparks.burst(tipW, 26, 5, 3); bark('B03', 14);
      checkVeins();
      return;
    }
    c.hp--; D.heat += c.t === 'h' ? 4 : 5.5;
    audio.sfx('finger_melt', { volume: 0.35, rate: 0.9 + Math.random() * 0.3 });
    sparks.burst(tipW, 10, 3, 2);
    if (c.hp <= 0) {
      col.shift(); col.push(cell());
      for (const j of [i - 1, i + 1]) { const n = cols[j]; if (n && n[0].t === 'v') n[0][j < i ? 'R' : 'L'] = true; }
      checkVeins();
    }
  }
  function checkVeins() {
    for (let j = 0; j < FINGERS; j++) {
      const c = cols[j][0];
      if (c.t !== 'v') continue;
      if ((c.L || j === 0) && (c.R || j === FINGERS - 1)) {
        cols[j].shift(); cols[j].push(cell());
        S.kg += c.kg; drillState.flashes.push({ lane: j, t: 0.8, color: '#e8f4ff', text: '+' + c.kg.toFixed(1) + ' kg' });
        audio.sfx('vein_pull', { volume: 0.7 }); sparks.burst(fingerTipWorld(j), 18, 2.5, 3.5);
        drillState.streak.push(game.t); drillState.streak = drillState.streak.filter(t => game.t - t < 5);
        if (drillState.streak.length >= 4) bark('B01', 22);
        if (S.kg > 30 && Math.random() < 0.15) bark('B08', 40);
        j = -1;   // re-check from the start: the lane's new bottom may be a vein too
      }
    }
  }
  function rate() { const hours = drillState.clock / 3600; return hours > 0.05 ? S.kg / hours : 0; }
  function clockText() { const left = Math.max(0, 8 * 3600 - drillState.clock); const h = Math.floor(left / 3600), m = Math.floor(left % 3600 / 60); return `${h}:${String(m).padStart(2, '0')}`; }

  function drawPanel() {
    const D = drillState, w = D.pw, h = D.ph, g = pctx;
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(21,17,14,0.86)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f1e9d8'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
    const cw = w / FINGERS, rows = 4, top = 26, labelH = 22, ch = (h - top - labelH - 6) / rows;
    g.font = '600 13px "Barlow Condensed", sans-serif'; g.fillStyle = '#d9cdb4'; g.textAlign = 'left';
    g.fillText('Press the key under a column to melt its bottom block · free a VEIN by melting the blocks beside it · never hit a vein', 10, 17);
    for (let i = 0; i < FINGERS; i++) {
      const x = i * cw;
      for (let k = 0; k < rows; k++) {
        const c = cols[i][k]; const y = top + (rows - 1 - k) * ch;
        const pad = 3;
        if (c.t === 'v') {
          const gr = g.createLinearGradient(x, y, x + cw, y + ch); gr.addColorStop(0, '#9aa6b0'); gr.addColorStop(0.5, '#f4fbff'); gr.addColorStop(1, '#8a96a2');
          g.fillStyle = gr;
        } else g.fillStyle = c.t === 'h' ? '#4b3630' : '#7e3420';
        g.fillRect(x + pad, y + pad, cw - pad * 2, ch - pad * 2);
        if (c.t === 'h' && c.hp > 1) { g.fillStyle = '#2a1c18'; g.fillRect(x + cw / 2 - 6, y + ch / 2 - 2, 12, 4); }
        if (k === 0 && c.t === 'v') {
          const ready = (c.L || i === 0) + (c.R || i === FINGERS - 1);
          g.strokeStyle = ready === 1 ? '#9be07a' : '#e0a22a'; g.lineWidth = 2.5; g.strokeRect(x + pad + 1, y + pad + 1, cw - pad * 2 - 2, ch - pad * 2 - 2);
          g.fillStyle = '#15110e'; g.textAlign = 'center'; g.fillText(ready === 1 ? 'HALF' : 'VEIN', x + cw / 2, y + ch / 2 + 4);
        }
      }
      // key label (the melt line)
      g.fillStyle = cols[i][0].t === 'v' ? '#e0a22a' : '#f1e9d8';
      g.font = '22px Anton, Impact, sans-serif'; g.textAlign = 'center';
      g.fillText(KEYLABEL[i], x + cw / 2, h - 7);
      g.font = '600 13px "Barlow Condensed", sans-serif';
    }
    for (const f of D.flashes) { g.fillStyle = f.color; g.globalAlpha = Math.min(1, f.t * 2); g.font = '18px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.fillText(f.text, (f.lane + 0.5) * cw, top + 16 - (0.8 - f.t) * 20); g.globalAlpha = 1; }
    if (D.stall > 0 || D.halted) {
      g.fillStyle = 'rgba(168,40,28,0.82)'; g.fillRect(0, top, w, h - top - labelH);
      g.fillStyle = '#f1e9d8'; g.font = '30px Anton, Impact, sans-serif'; g.textAlign = 'center';
      g.fillText(D.halted ? (D.notice || 'DRILL HALTED') : 'OVERHEAT', w / 2, top + (h - top - labelH) / 2 + 10);
    }
  }
  const schedule = [[9, 'S03'], [21, 'S04'], [34, 'S05'], [47, 'S06']], viperTimes = [26, 52, 70];
  function drillTimeline(dt) {
    const D = drillState; D.elapsed = (D.elapsed || 0) + dt; D.si = D.si || 0; D.vi = D.vi || 0;
    if (D.si < schedule.length && D.elapsed > schedule[D.si][0] && !director.active) director.say(schedule[D.si++][1], { wait: false });
    if (D.vi < viperTimes.length && D.elapsed > viperTimes[D.vi]) { D.vi++; spawnViper(); }
    if (D.done && !D.halted && (D.elapsed > 85 || (D.elapsed > 50 && S.kg > 110)) && !vipers.some(v => v.alive)) { const r = D.done; D.done = null; r(); }
  }
  function updateDrill(dt) {
    const D = drillState;
    if (!D.on) return;
    drillTimeline(dt);
    if (!D.halted) D.clock += dt * 60;
    for (let i = 0; i < FINGERS; i++) if (input.pressed(KEYS[i])) pressLane(i);
    D.heat = Math.max(0, D.heat - dt * 14);
    if (D.stall > 0) { D.stall -= dt; if (D.stall <= 0) { audio.stopLoop('alarm'); D.heat = 55; } }
    else if (D.heat >= 100) { D.stall = 2.4; audio.loop('alarm', 'heat_alarm', 0.5); ui.toast('Overheat'); }
    if (D.heat > 85) bark('B02', 18);
    const r = rate(); S.bestRate = Math.max(S.bestRate, D.clock > 600 ? r : 0);
    if (D.clock > 1800 && r < TARGET * 0.75) bark('B04', 24);
    D.flashes = D.flashes.filter(f => (f.t -= dt) > 0);
    ui.meter('clock', 'Shift left', clockText());
    ui.meter('kg', 'Helium-3', S.kg.toFixed(1) + ' kg');
    ui.meter('rate', `Pace (Gamma ${TARGET})`, D.clock > 300 ? Math.round(r) + ' kg/h' : '…', D.clock > 300 ? r / (TARGET * 1.4) : 0, D.clock > 300 ? (r >= TARGET ? 'good' : 'bad') : '');
    ui.meter('heat', 'Drill heat', Math.round(Math.min(100, D.heat)) + '%', D.heat / 100, D.heat > 75 ? 'hot' : '');
    audio.loopVolume('drill', D.stall > 0 || D.halted ? 0.25 : 0.75);
    drawPanel();
  }

  // ---------------------------------------------------------------- per-frame
  const tmpV = new THREE.Vector3();
  let phase = 'intro';
  let camShake = 0;
  const leap = { body: null, kickCd: 0, integrity: 3, start: null, poseT: 0, failed: false, done: false, catchAngle: 0 };
  const scan = { a: 0, y: GEAR_Y - 1.2, heat: 0, prog: 0, done: false, failed: false };

  function update(dt, t) {
    // fingers: sway and claw, dip when pressed
    fingers.forEach((f, i) => {
      f.dip = Math.max(0, f.dip - dt * 5);
      const sway = (phase === 'scan' ? 0.16 : 0.07) * Math.sin(t * (phase === 'scan' ? 0.9 : 2.2) + f.phase);
      f.pivot.rotation.z = -0.05 - f.dip * 0.12 + sway;
      f.glow.material.opacity = 0.8 + 0.2 * Math.sin(t * 20 + i) + f.dip * 0.5;
      f.glow.scale.setScalar(5 + f.dip * 3);
    });
    hotLight.intensity = 480 + Math.sin(t * 13) * 40 + Math.sin(t * 7.1) * 30;
    for (const v of veinGlints) v.material.opacity = 0.35 + 0.55 * Math.max(0, Math.sin(t * 1.3 + v.userData.ph));
    gasGlow.material.opacity = 0.35 + 0.2 * Math.sin(t * 2.2);
    sparks.update(dt);
    darrow.update(dt);
    // drill vibration
    const vib = (phase === 'drill' && !drillState.halted && drillState.stall <= 0) ? 0.03 : 0.01;
    drill.position.x = (Math.random() - 0.5) * vib; drill.position.z = (Math.random() - 0.5) * vib;

    if (phase === 'drill') { updateDrill(dt); updateVipers(dt); }
    if (waitUnbuckle && (input.pressed('KeyE') || input.pressed('Enter') || input.mouse.clicked)) { const r = waitUnbuckle; waitUnbuckle = null; r(); }
    if (phase === 'leap') updateLeap(dt, t);
    if (phase === 'scan') updateScan(dt, t);

    // camera shake
    if (camShake > 0) { camShake = Math.max(0, camShake - dt * 2); camera.position.x += (Math.random() - 0.5) * camShake * 0.3; camera.position.y += (Math.random() - 0.5) * camShake * 0.3; }
  }

  // ---------------------------------------------------------------- vipers during the drilling
  function spawnViper() { vipers.push(new Viper(R1() * Math.PI * 2, SEAT_Y - 34)); bark('B05', 8); }
  let bladeT = 0;
  function updateVipers(dt) {
    bladeT = Math.max(0, bladeT - dt);
    if (bladeT <= 0 && darrow.pose === 'blade') darrow.setPose('sit');
    let near = null;
    for (const v of vipers) {
      v.update(dt);
      if (v.alive && v.y > SEAT_Y - 9) near = v;
      if (v.alive && v.y > SEAT_Y - 0.8) {       // bite
        v.alive = false; v.vy = 2; drillState.heat += 35; drillState.stall = Math.max(drillState.stall, 1.6);
        audio.sfx('viper_bite'); ui.toast('Bitten!'); renderer.fx.fade.value = 0; flashRed(); camShake = 1;
      }
    }
    vipers = vipers.filter(v => !v.dead);
    if (!vipers.some(v => v.alive)) audio.stopLoop('viper', 0.6);
    ui.setPrompt(near ? '<kbd>Space</kbd> swing the slingBlade' : null);
    if (input.pressed('Space') && !director.active && bladeT <= 0) {
      darrow.setPose('blade'); bladeT = 0.4; audio.sfx('blade_swing');
      if (near) { near.alive = false; near.vy = 3; S.vipers++; audio.sfx('blade_hit'); audio.sfx('viper_hiss', { volume: 0.6 }); sparks.burst(near.head(), 14, 3, 2); camShake = 0.6; }
    }
  }
  let redT = 0;
  function flashRed() { renderer.fx.fadeColor.value.set(0x8a0a00); renderer.fx.fade.value = 0.45; redT = 0.45; }
  const _baseUpdate = update;

  // ---------------------------------------------------------------- the leap
  const leapColliders = [new Tube(0, 0, R - 0.25, -10, MOUTH_Y, 'wall'), new Cylinder(0, 0, DRILL_R + 0.1, ARM_Y0 + 1, SEAT_Y - 1.5, 'drill')];
  function startLeap() {
    game.physics.clear(); for (const c of leapColliders) game.physics.add(c);
    const a = 1.2;
    const b = leap.body = new Body({ radius: 0.36, height: 1.6, position: new THREE.Vector3(Math.cos(a) * (DRILL_R + 0.8), SEAT_Y - 0.5, Math.sin(a) * (DRILL_R + 0.8)) });
    b.v.set(Math.cos(a) * 1.8, 1.6, Math.sin(a) * 1.8); b.groundFriction = 0;
    leap.integrity = 3; leap.kickCd = 0; leap.failed = false; leap.done = false; leap.poseT = 0;
    nests.forEach(n => n.alive = true);
    darrow.setPose('fall'); darrow.setFlip(false);
    phase = 'leap';
    audio.loop('wind', 'wind_fall', 0.1);
    ui.setHelp('<kbd>WASD</kbd> steer · <kbd>Space</kbd> kick off the wall or the drill to slow down · arrive under <b>10 m/s</b> next to the drill to catch the gear');
  }
  function leapCam(dt, b, snap = false) {
    const sp = b.v.length();
    const want = new THREE.Vector3(b.p.x * 0.35, b.p.y + 9 + sp * 0.18, b.p.z * 0.35 + 0.001);
    const look = new THREE.Vector3(b.p.x * 0.85, b.p.y - 16, b.p.z * 0.85);
    if (snap) camera.position.copy(want); else camera.position.lerp(want, 1 - Math.exp(-dt * 6));
    game.camLook.lerp(look, snap ? 1 : 1 - Math.exp(-dt * 8)); camera.up.set(0, 0, -1); camera.lookAt(game.camLook);
  }
  function updateLeap(dt) {
    const b = leap.body; if (!b || leap.done) return;
    // air control, relative to the downward camera (screen up = -z)
    const ax = input.axis();
    b.v.x += ax.x * 5.5 * dt; b.v.z += ax.y * 5.5 * dt;
    // kicks
    leap.kickCd -= dt;
    const r = Math.hypot(b.p.x, b.p.z);
    const nearWall = r > R - 0.25 - b.radius - 1.0, nearDrill = r < DRILL_R + 0.1 + b.radius + 1.0 && b.p.y > ARM_Y0 + 1;
    const canKick = (nearWall || nearDrill) && leap.kickCd <= 0 && b.p.y > GEAR_Y + 2;
    if (canKick && input.pressed('Space')) {
      const n = new THREE.Vector3(b.p.x, 0, b.p.z).normalize().multiplyScalar(nearWall ? -1 : 1);   // away from the surface
      const tang = new THREE.Vector3(-n.z, 0, n.x).multiplyScalar(ax.x * 1.5);
      b.v.x = n.x * 5.6 + tang.x; b.v.z = n.z * 5.6 + tang.z;
      if (b.v.y < 0) b.v.y *= 0.5;
      leap.kickCd = 0.3; leap.poseT = 0.45; darrow.setPose('kick'); S.kicks++;
      audio.sfx(nearWall ? 'kick_rock' : 'kick_metal', { volume: 0.9 }); camShake = 0.5;
      sparks.burst(b.p.clone().add(new THREE.Vector3(0, 0.3, 0)), 8, 2, 1);
    }
    game.physics.step(b, dt);
    // scraping along the rock or the drill's skin bleeds a little speed
    if (b.contacts.some(c => c.kind === 'wall' || c.kind === 'drill') && b.v.y < 0) b.v.y *= Math.max(0, 1 - 1.1 * dt);
    if (leap.poseT > 0) { leap.poseT -= dt; if (leap.poseT <= 0) darrow.setPose('fall'); }
    darrow.position.copy(b.p);
    const sp = -b.v.y;
    // nests
    for (const n of nests) {
      if (!n.alive) continue;
      if (n.p.distanceTo(tmpV.copy(b.p).add(new THREE.Vector3(0, 0.8, 0))) < 1.7) {
        n.alive = false; leap.integrity--; audio.sfx('viper_bite'); audio.sfx('viper_hiss'); flashRed(); camShake = 1;
        b.v.multiplyScalar(0.6); b.v.add(new THREE.Vector3(-n.p.x, 0, -n.p.z).normalize().multiplyScalar(3));
        ui.toast(leap.integrity > 0 ? 'Viper bite!' : 'The suit is torn');
        if (leap.integrity <= 0) return failLeap('A viper tore your suit open.');
      }
    }
    audio.loopVolume('wind', Math.min(1, Math.abs(sp) / 22), 0.1);
    const toGear = Math.max(0, b.p.y - GEAR_Y);
    ui.meter('depth', 'Gear below', toGear.toFixed(0) + ' m', 1 - toGear / (SEAT_Y - GEAR_Y));
    ui.meter('speed', 'Falling', Math.max(0, sp).toFixed(1) + ' m/s', Math.min(1, Math.max(0, sp) / 27), sp > 10 ? 'bad' : 'good');
    ui.meter('suit', 'Suit', '■'.repeat(leap.integrity) + '□'.repeat(3 - leap.integrity));
    ui.setPrompt(canKick ? '<kbd>Space</kbd> kick!' : null);
    // arrival at the gear ring
    if (b.p.y <= GEAR_Y + 1.2) {
      const rr = Math.hypot(b.p.x, b.p.z);
      if (rr > DRILL_R + 1.9) return failLeap('Too far from the drill. You missed the gear.');
      if (sp > 10) return failLeap(`Too fast (${sp.toFixed(0)} m/s). The gear tears out of your hands.`);
      leap.done = true; leap.catchAngle = Math.atan2(b.p.z, b.p.x);
      audio.sfx('gear_grab'); camShake = 0.8; audio.stopLoop('wind', 0.3);
      return startScan();
    }
    leapCam(dt, b);
  }
  async function failLeap(why) {
    if (leap.failed) return; leap.failed = true; leap.done = true;
    audio.stopLoop('wind', 0.2); audio.sfx('heat_alarm', { volume: 0.4 });
    director.say('B07', { wait: false });
    ui.setPrompt(null); ui.toast('Fallen'); await ui.fade(1, 0.8, '#3a0600');
    ui.say('', why + ' Try again: kick more, and stay close to the drill at the bottom.', { narration: true });
    await director.wait(2.2); ui.unsay();
    startLeap(); leapCam(0, leap.body, true); await ui.fade(0, 0.6);
  }

  // ---------------------------------------------------------------- the scan
  function startScan() {
    phase = 'scan'; game.physics.clear();
    scan.a = leap.catchAngle; scan.y = GEAR_Y - 1.0; scan.heat = 12; scan.prog = 0; scan.done = false; scan.failed = false;
    darrow.setPose('hang'); ui.clearMeters(); ui.setPrompt(null);
    ui.setHelp('<kbd>S</kbd> lower yourself · <kbd>W</kbd> climb · <kbd>A</kbd>/<kbd>D</kbd> move round the drill · keep clear of the white-hot fingers · hold <kbd>E</kbd> near the blue gas pocket to scan it');
    audio.loop('bubble', 'suit_bubble', 0); audio.loop('heart', 'heartbeat', 0);
    director.say('S24', { wait: false });
    audio.music('mus_shaft', { volume: 0.7, fade: 1 });
  }
  function scanPos(out = new THREE.Vector3()) {
    const depth = (GEAR_Y - scan.y) / GEAR_Y;           // 0 at the gear, 1 at the floor
    const rr = DRILL_R + 0.9 + depth * 2.5;
    return out.set(Math.cos(scan.a) * rr, scan.y, Math.sin(scan.a) * rr);
  }
  function updateScan(dt, t) {
    if (scan.done) return;
    const ax = input.axis();
    scan.y = THREE.MathUtils.clamp(scan.y + (ax.y > 0 ? -1.3 * ax.y : -1.0 * ax.y) * dt * (ax.y > 0 ? 1 : 1), 1.6, GEAR_Y - 0.6);
    scan.a += ax.x * 0.32 * dt;
    const p = scanPos(); darrow.position.copy(p).add(new THREE.Vector3(0, -0.9, 0));
    // heat from depth and from nearby fingers
    let heatRate = 1.5 + (GEAR_Y - scan.y) * 0.75;
    let touching = false;
    const feet = p.clone().add(new THREE.Vector3(0, -1.4, 0));
    for (let i = 0; i < FINGERS; i++) {
      const tp = fingerTipWorld(i, tmpV);
      // distance from the feet to the finger's line (palm socket to tip)
      const sock = fingers[i].pivot.getWorldPosition(new THREE.Vector3());
      const seg = new THREE.Line3(sock, tp.clone()); const cp = seg.closestPointToPoint(feet, true, new THREE.Vector3());
      const d = cp.distanceTo(feet);
      if (d < 2.4) heatRate += (2.4 - d) * 17;
      if (d < 0.9) { touching = true; heatRate += 40; }
    }
    if (scan.y > GEAR_Y - 2.5) heatRate -= 4;
    scan.heat = THREE.MathUtils.clamp(scan.heat + heatRate * dt * 0.55, 0, 100);
    if (touching && Math.random() < dt * 8) { sparks.burst(feet, 6, 2, 1); audio.sfx('finger_melt', { volume: 0.5 }); }
    renderer.fx.heat.value = scan.heat / 100;
    renderer.fx.blurEdge.value = Math.max(0, (scan.heat - 30) / 70) * 0.9;
    audio.loopVolume('bubble', Math.max(0, (scan.heat - 35) / 65));
    audio.loopVolume('heart', Math.max(0, (scan.heat - 55) / 45) * 0.8);
    // the scan
    const d = feet.distanceTo(gasP);
    const inRange = d < 2.6;
    if (inRange && input.down('KeyE')) { scan.prog += dt / 3; scanLight.intensity = 30 + Math.sin(t * 30) * 10; if (Math.random() < dt * 3) audio.sfx('radio_on', { volume: 0.25, rate: 2 }); }
    else { scan.prog = Math.max(0, scan.prog - dt * 0.25); scanLight.intensity = 0; }
    scanLight.position.copy(feet);
    ui.meter('suitheat', 'Suit heat', Math.round(scan.heat) + '%', scan.heat / 100, scan.heat > 70 ? 'hot' : '');
    ui.meter('pocket', 'Gas pocket', d < 2.6 ? 'in range' : d.toFixed(1) + ' m', inRange ? 1 : Math.max(0, 1 - (d - 2.6) / 14), inRange ? 'good' : '');
    ui.meter('scanprog', 'Scan', Math.round(scan.prog * 100) + '%', scan.prog);
    ui.setPrompt(inRange ? '<kbd>Hold E</kbd> scan the pocket' : null);
    // camera: from out by the wall, a little above, looking down past him at the fingers
    const ca = scan.a + 0.32;
    const want = new THREE.Vector3(Math.cos(ca) * (R - 1.3), scan.y + 3.8, Math.sin(ca) * (R - 1.3));
    camera.position.lerp(want, 1 - Math.exp(-dt * 4)); camera.up.set(0, 1, 0);
    game.camLook.lerp(p.clone().add(new THREE.Vector3(0, -2.4, 0)), 1 - Math.exp(-dt * 6)); camera.lookAt(game.camLook);
    if (scan.heat >= 100) return failScan();
    if (scan.prog >= 1) return finishScan();
  }
  async function failScan() {
    if (scan.failed) return; scan.failed = true; scan.done = true;
    ui.setPrompt(null); await ui.fade(1, 1.2, '#2a0400');
    ui.say('', 'The heat takes you. Try again: move around the fingers, and climb up a little to cool down.', { narration: true });
    await director.wait(2.4); ui.unsay();
    scan.a = leap.catchAngle; scan.y = GEAR_Y - 1; scan.heat = 15; scan.prog = 0; scan.done = false; scan.failed = false;
    renderer.fx.heat.value = 0; renderer.fx.blurEdge.value = 0; await ui.fade(0, 0.8);
  }
  let finishResolve, waitUnbuckle = null;
  async function finishScan() {
    scan.done = true; ui.setPrompt(null); ui.setHelp(null); ui.clearMeters();
    // the scanner flashes silver
    renderer.fx.fadeColor.value.set(0xe8f4ff); renderer.fx.fade.value = 0.9;
    await director.tween(k => { renderer.fx.fade.value = 0.9 * (1 - k); }, 0.6);
    audio.loopVolume('bubble', 1, 0.5);
    director.begin();
    await director.say('S25');
    await director.say('S26', { gap: 0.2 });
    audio.stopMusic(1.5); audio.stopAllLoops(2.5);
    await ui.fade(1, 2.6);
    director.end();
    renderer.fx.heat.value = 0; renderer.fx.blurEdge.value = 0;
    finishResolve && finishResolve('end');
  }

  // ---------------------------------------------------------------- the whole sequence
  async function run() {
    const start = (location.hash.match(/start=(\w+)/) || [])[1];
    if (start === 'leap' || start === 'scan') {
      audio.loop('amb', 'amb_shaft', 0.9, { bus: 'amb' }); audio.loop('drill', 'drill_loop', 0.3);
      ui.showHud(true); startLeap(); leapCam(0, leap.body, true); ui.fade(0, 0.5);
      if (start === 'scan') { leap.done = true; leap.catchAngle = GAS.angle - 0.5; startScan(); }
      return new Promise(res => { finishResolve = res; });
    }
    audio.music('mus_shaft', { volume: 0.9, fade: 3 });
    audio.loop('amb', 'amb_shaft', 0.9, { bus: 'amb' });
    audio.loop('drill', 'drill_loop', 0.0);
    // the descent from the crew to the claw: half a kilometre of shaft
    director.begin();
    camera.up.set(0, 1, 0);
    await director.cam([1.5, CREW_Y + 20, 4.5], [0, CREW_Y - 100, 0], 0);
    ui.fade(0, 1.6);
    ui.showCard('Lykos · ten years later', 'Helldiver', 'Chapter 1');
    await director.wait(2.6); ui.hideCard();
    audio.loopVolume('drill', 0.6, 4);
    await director.cam([1.0, SEAT_Y + 14, 6.5], [0, SEAT_Y - 30, 0], 7.5, ease.inOut3);
    camera.up.set(0, 0, -1);
    await director.cam([0, SEAT_Y + 5.5, 1.2], [0, SEAT_Y - 60, -3.2], 2.4, ease.inOut);
    director.end();
    // A. the drill
    phase = 'drill'; ui.showHud(true); ui.showPanel(true); drillState.on = true;

    director.say('S02', { wait: false });
    await new Promise(res => { drillState.done = res; });
    // the gas pocket and the argument
    drillState.halted = true; drillState.notice = 'GAS POCKET AHEAD · DRILL HALTED';
    audio.loopVolume('drill', 0.2, 1.5); audio.music('mus_shaft', { volume: 0.5 });
    director.begin(); ui.setHelp(null); ui.setPrompt(null);
    camera.up.set(0, 1, 0);
    await director.cam([0.6, SEAT_Y + 3.2, 4.2], [0, SEAT_Y - 6, -1], 2.5);
    for (const id of ['S07', 'S08', 'S09', 'S10']) await director.say(id);
    await director.say('S11'); audio.sfx('crew_laugh', { volume: 0.7 });
    await director.wait(1.4);
    await director.say('S12');
    await director.say('S13', { gap: 0.2 });
    audio.loopVolume('amb', 0.3, 0.5); await director.wait(2.2); audio.loopVolume('amb', 0.9, 2);
    for (const id of ['S14', 'S15', 'S16']) await director.say(id);
    ui.showCard('The math', '156.5 kg/h', 'for eight hours to beat Gamma · wait 2.5 hours for a scan and it is 227.6 kg/h');
    await director.say('S17'); ui.hideCard();
    await director.cam([1.4, SEAT_Y + 1.6, 2.4], [0, SEAT_Y + 0.6, 0], 2.2);
    await director.say('S18');
    await director.say('S19');
    director.end();
    ui.showPanel(false); drillState.on = false; ui.clearMeters();
    // the choice that is not a choice
    ui.setPrompt('<kbd>E</kbd> unbuckle the harness');
    await new Promise(res => { waitUnbuckle = res; });
    ui.setPrompt(null);
    audio.sfx('harness_unbuckle');
    darrow.setPose('back'); darrow.position.set(Math.cos(1.2) * (DRILL_R + 0.2), SEAT_Y + 0.1, Math.sin(1.2) * (DRILL_R + 0.2));
    director.say('S20', { wait: false });
    audio.music('mus_leap', { volume: 1, fade: 0.5 });
    await director.cam([Math.cos(1.2) * 6.5, SEAT_Y + 6, Math.sin(1.2) * 6.5 + 0.01], [Math.cos(1.2) * 4, SEAT_Y - 20, Math.sin(1.2) * 4], 1.2);
    setTimeout(() => director.say('S21', { wait: false }), 1800);
    setTimeout(() => director.say('S22', { wait: false }), 3600);
    setTimeout(() => director.say('S23', { wait: false }), 5400);
    // B. the leap
    startLeap(); leapCam(0, leap.body, true);
    ui.showHud(true);
    // C (the scan) starts from updateLeap; the chapter ends in finishScan
    return new Promise(res => { finishResolve = res; });
  }

  function dispose() {
    audio.stopAllLoops(0.5);
    panel.onpointerdown = null; panel.style.pointerEvents = 'none';
    for (const v of vipers) if (!v.dead) v.remove();
    disposables.forEach(d => d.dispose && d.dispose());
    scene.traverse(o => { if (o.geometry && !disposables.includes(o.geometry)) o.geometry.dispose(); });
  }
  function frame(dt, t) {
    _baseUpdate(dt, t);
    if (redT > 0) { redT -= dt; renderer.fx.fade.value = Math.max(0, redT); if (redT <= 0) renderer.fx.fadeColor.value.set(0x000000); }
  }
  addEventListener('resize', sizePanel);
  const debug = { get phase() { return phase; }, leap, scan, drillState, darrow, get body() { return leap.body; } };
  return { scene, camera, update: frame, run, debug, dispose: () => { removeEventListener('resize', sizePanel); dispose(); } };
}
