// The part of sheet.mjs that runs inside the page: the character in a white studio, standing like on the sheet, seen from the
// cameras of the sheet. It uses the same code that puts the skier into the game (src/view/body.js) and adds only a pose,
// a light and cameras. The camera and the light stand still and the character turns, like on a turntable.

import * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { makeShot } from '../src/sim/shot.js';
import { makeBody } from '../src/view/body.js';
import { BONE, BONES, PLACES, SIZE } from '../src/view/body/skeleton.js';
import { makeSky, seen } from '../src/view/real/sky.js';
import { usePress } from '../src/view/real/press.js';
import { readSky } from '../src/view/spray/light.js';

const DEG = Math.PI / 180;
const STEP = 1 / 60;

/** White walls, a large soft light overhead and in front, and a light floor: what the character is lit by and what shines in the helmet. */
function studioLight(light) {
  const w = 128, h = 64;
  const data = new Uint16Array(w * h * 4);
  const half = THREE.DataUtils.toHalfFloat;
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) {
    const up = ((j + 0.5) / h - 0.5) * Math.PI;
    const turn = ((i + 0.5) / w - 0.5) * 2 * Math.PI;
    const d = [Math.cos(turn) * Math.cos(up), Math.sin(up), Math.sin(turn) * Math.cos(up)];
    const c = light(d);
    for (let n = 0; n < 3; n++) data[k + n] = half(c[n]);
    data[k + 3] = half(1);
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Joint by joint, away from standing straight with hanging arms: turns in degrees, moves in meters. */
function makePose(pose) {
  const rest = BONES.map((_, i) => new THREE.Vector3(PLACES[i].x, PLACES[i].y, PLACES[i].z));
  const turns = BONES.map(() => new THREE.Quaternion());
  const at = rest.map((p) => p.clone());
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const spin = (x = 0, y = 0, z = 0) => q.setFromEuler(e.set(x * DEG, y * DEG, z * DEG, 'YXZ')).clone();
  /** Hangs a bone on another one: it goes where that one carries it and turns with it, and then some. */
  const hang = (name, on, more) => {
    const i = BONE[name];
    const o = BONE[on];
    at[i].copy(v.copy(rest[i]).sub(rest[o]).applyQuaternion(turns[o]).add(at[o]));
    turns[i].copy(turns[o]);
    if (more) turns[i].multiply(more);
  };
  const half = (name, a, b) => turns[BONE[name]].copy(turns[BONE[a]]).slerp(turns[BONE[b]], 0.5);
  const p = pose;
  // forward is -z. A turn about x by a positive angle tips the top of something back.
  turns[BONE.pelvis].copy(spin(p.hips.tip));
  at[BONE.pelvis].add(v.set(0, p.hips.up, -p.hips.ahead));
  hang('belly', 'pelvis', spin(p.belly));
  hang('chest', 'pelvis', spin(p.chest));
  turns[BONE.belly].copy(turns[BONE.pelvis]).slerp(turns[BONE.chest], 0.5);
  hang('neck', 'chest', spin(p.neck));
  hang('head', 'neck');
  turns[BONE.head].copy(spin(p.head.tip, p.head.turn, p.head.lean ?? 0));
  hang('hoodDown', 'chest');
  hang('chain', 'chest');
  for (const k of ['hemFront', 'hemBack', 'hemL', 'hemR']) hang(k, 'pelvis');
  for (const [s, m] of [['L', -1], ['R', 1]]) {
    const a = p.arm;
    hang(`upperArm${s}`, 'chest');
    turns[BONE[`upperArm${s}`]].copy(spin(a.ahead, 0, m * a.out)).multiply(spin(0, m * a.twist, 0));
    hang(`forearm${s}`, `upperArm${s}`, spin(a.bend, 0, -m * a.inward));
    hang(`elbow${s}`, `upperArm${s}`);
    half(`elbow${s}`, `upperArm${s}`, `forearm${s}`);
    hang(`hand${s}`, `forearm${s}`, spin(a.hand, m * a.roll, 0));
    hang(`pole${s}`, `hand${s}`);
    const l = p.leg;
    hang(`thigh${s}`, 'pelvis');
    // The ankle stands where the sheet has it. The knee lies between, a little ahead.
    const hip = at[BONE[`thigh${s}`]];
    const foot = new THREE.Vector3(m * l.apart + (l.side ?? 0), 0, -l.ahead);
    const ankle = foot.clone().add(new THREE.Vector3(0, SIZE.ankle, 0));
    const way = ankle.clone().sub(hip);
    const long = Math.min(way.length(), SIZE.thigh + SIZE.shin - 1e-4);
    const bend = Math.acos((SIZE.thigh ** 2 + long ** 2 - SIZE.shin ** 2) / (2 * SIZE.thigh * long));
    way.normalize();
    const out = new THREE.Vector3(m * Math.sin(l.toes * DEG), 0, -Math.cos(l.toes * DEG));
    out.addScaledVector(way, -out.dot(way)).normalize();
    const knee = hip.clone().addScaledVector(way, Math.cos(bend) * SIZE.thigh).addScaledVector(out, Math.sin(bend) * SIZE.thigh);
    const stand = (from, to) => {
      const u = from.clone().sub(to).normalize();
      const r = new THREE.Vector3().crossVectors(out, u).normalize();
      const z = new THREE.Vector3().crossVectors(r, u);
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, z));
    };
    turns[BONE[`thigh${s}`]].copy(stand(hip, knee));
    turns[BONE[`shin${s}`]].copy(stand(knee, ankle));
    at[BONE[`shin${s}`]].copy(knee);
    at[BONE[`knee${s}`]].copy(knee);
    half(`knee${s}`, `thigh${s}`, `shin${s}`);
    hang(`cuff${s}`, `shin${s}`);
    at[BONE[`boot${s}`]].copy(foot);
    turns[BONE[`boot${s}`]].copy(spin(0, -m * l.toes, 0));
    for (const k of ['ski', 'tip', 'tail']) hang(`${k}${s}`, `boot${s}`);
  }
  return { rest, turns, at };
}

/** Writes a pose as the game does, turned on the turntable. `gone` are bones that take all they carry away. */
function write(bones, { rest, turns, at }, turn, gone) {
  const table = new THREE.Matrix4().makeRotationY(turn * DEG);
  const m = new THREE.Matrix4();
  const back = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < BONES.length; i++) {
    m.compose(at[i], turns[i], one).premultiply(table).multiply(back.makeTranslation(-rest[i].x, -rest[i].y, -rest[i].z));
    if (gone?.(BONES[i])) m.makeScale(0, 0, 0);
    bones.set(m.elements, i * 16);
  }
}

export async function setUp({ light, way = 0, mirror = 0 }) {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: true });
  await renderer.init();
  await usePress(renderer.backend.device);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  await makeSky();
  // The goggles mirror the sky of the game. Which side of it the character looks at is up to us.
  const { sky } = seen;
  const c = Math.cos(mirror * DEG), n = Math.sin(mirror * DEG);
  seen.sky = (d) => sky(vec3(d.x.mul(c).add(d.z.mul(n)), d.y, d.z.mul(c).sub(d.x.mul(n))));
  const body = makeBody(scene, renderer);
  await body.load();
  body.setPoles(false);
  const shot = makeShot();
  shot.q.w = 1;
  shot.f.z = -1;
  shot.n.y = 1;
  const fake = body.pose;
  fake.update = () => {}; // the pose comes from here
  fake.origin.x = fake.origin.y = fake.origin.z = 0;

  const camera = new THREE.PerspectiveCamera(10, 1, 0.5, 60);
  // `way` is the compass side from which the character is looked at. All else is measured from there.
  const facing = new THREE.Matrix4().makeRotationY(way * DEG);
  const put = (v) => new THREE.Vector3(...v).applyMatrix4(facing);
  const inverse = facing.clone().invert();
  const around = studioLight((d) => {
    const v = new THREE.Vector3(...d).applyMatrix4(inverse); // z is toward the camera
    const up = 0.5 + 0.5 * v.y;
    const front = Math.max(0, v.z);
    const top = Math.max(0, v.y * 0.8 + v.z * 0.45) ** 6;
    const k = light.low + (light.high - light.low) * up + light.front * front + light.box * top;
    return [k * light.tint[0], k * light.tint[1], k * light.tint[2]];
  });
  scene.environment = around;
  readSky(around);
  const key = new THREE.DirectionalLight(0xffffff, light.key);
  key.position.copy(put(light.from).multiplyScalar(3));
  key.target.position.set(0, 0.9, 0);
  key.castShadow = light.key > 0;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -1.3, right: 1.3, top: 1.3, bottom: -1.3, near: 1, far: 30 });
  key.shadow.radius = light.soft;
  key.shadow.normalBias = 0.006;
  key.shadow.bias = -0.0005;
  scene.add(key, key.target);

  const studio = { renderer, scene, body, camera, key, BONES, floor: 0 }; // floor: how high the soles are, without skis under them
  let turned = 0;

  studio.pose = (pose, turn, { skis = null } = {}) => {
    const legs = /^(ski|tip|tail)[LR]$/;
    const made = makePose(pose);
    if (skis) { // both side by side, tips up, as if you looked down on them
      const up = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
      for (const [s, m] of [['L', -1], ['R', 1]]) for (const k of ['ski', 'tip', 'tail']) {
        const i = BONE[k + s];
        made.turns[i].copy(up);
        made.at[i].copy(made.rest[i]).sub(made.rest[BONE[`ski${s}`]]).applyQuaternion(up).add(new THREE.Vector3(m * skis.apart, skis.up, 0));
      }
    }
    write(fake.bones, made, (skis ? 0 : turn) + way, skis ? (name) => !legs.test(name) : (name) => legs.test(name));
    studio.flat = Boolean(skis);
    shot.cuts++; // a new place: the cloth starts from there
    shot.time = ++turned;
    body.update(shot, 0);
    scene.traverse((o) => { if (o.name === 'clothes') o.visible = !skis; });
  };
  /** Let the cloth hang for so many seconds. */
  studio.hang = async (seconds) => {
    for (let t = 0; t < seconds; t += STEP) body.update(shot, STEP);
    await renderer.backend.device.queue.onSubmittedWorkDone();
  };
  /** The lowest and highest point of everything hard and of the cloth, as it stands. */
  studio.size = async () => {
    const a = new Float32Array(await renderer.getArrayBufferAsync(body.cloth.places));
    const low = [9, 9, 9], high = [-9, -9, -9];
    const take = (x, y, z, l, h) => [x, y, z].forEach((v, i) => { l[i] = Math.min(l[i], v); h[i] = Math.max(h[i], v); });
    for (let i = 0; i < a.length; i += 4) take(a[i], a[i + 1], a[i + 2], low, high);
    const gear = scene.getObjectByProperty('name', 'gear');
    const p = new THREE.Vector3();
    const gl = [9, 9, 9], gh = [-9, -9, -9];
    const { count } = gear.geometry.drawRange;
    const seen = new Set(Array.from(gear.geometry.index.array.subarray(0, count)));
    for (const i of seen) {
      p.fromBufferAttribute(gear.geometry.attributes.position, i);
      gear.applyBoneTransform(i, p);
      if (Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z) > 1e-6) take(p.x, p.y, p.z, gl, gh);
    }
    return { cloth: [low, high], gear: [gl, gh] };
  };
  /**
   * One picture, as linear light with its own outline in the fourth number, in a box of `w` by `h` pixels. `eye`: from and at
   * (to the right, up, toward the camera, in meters), and either `tall`, the meters the box shows at the place looked at, or `fov`.
   * `roll` in degrees. `part`: only this piece of it, in pixels: left, top, width, height.
   */
  studio.look = async ({ from, at, tall, fov, roll = 0, w, h, part = null }) => {
    const up = studio.flat ? 0 : studio.floor;
    const a = put([from[0], from[1] + up, from[2]]);
    const b = put([at[0], at[1] + up, at[2]]);
    const [wide, high] = part ? part.slice(2) : [w, h];
    camera.fov = fov ?? 2 * Math.atan(tall / 2 / a.distanceTo(b)) / DEG;
    camera.aspect = w / h;
    camera.near = Math.max(0.05, a.distanceTo(b) - 3);
    camera.far = a.distanceTo(b) + 4;
    if (part) camera.setViewOffset(w, h, ...part);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.position.copy(a);
    camera.lookAt(b);
    camera.rotateZ(roll * DEG);
    camera.updateMatrixWorld();
    const target = new THREE.RenderTarget(wide, high, { samples: 4, type: THREE.HalfFloatType, format: THREE.RGBAFormat });
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    const half = await renderer.readRenderTargetPixelsAsync(target, 0, 0, wide, high);
    target.dispose();
    return half;
  };
  window.studio = studio;
  return true;
}

/** Linear light as half floats, into a picture with an outline. Rows may be padded. */
export function develop(half, w, h, gain = 1) {
  const out = new ImageData(w, h);
  const row = half.length / h;
  const from = THREE.DataUtils.fromHalfFloat;
  const seen = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  const table = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) {
    const v = from(i);
    table[i] = Number.isFinite(v) ? v : 0;
  }
  for (let y = 0, o = 0; y < h; y++) for (let x = 0, i = y * row; x < w; x++, i += 4, o += 4) {
    const a = Math.min(1, Math.max(0, table[half[i + 3]]));
    for (let k = 0; k < 3; k++) out.data[o + k] = a > 0 ? seen(Math.min(1, (table[half[i + k]] * gain) / a)) : 0;
    out.data[o + 3] = Math.round(a * 255);
  }
  return out;
}

/** Everything after the cameras: lays our pictures out like the sheet, compares outlines, measures. `s` is sheet.json. */
export function makeBench(s, image) {
  const Z = 2; // all of it at twice the size of the sheet
  const blank = (w, h) => {
    const c = new OffscreenCanvas(w, h);
    return [c, c.getContext('2d', { willReadFrequently: true })];
  };
  const wide = s.size[0] * Z;
  const high = s.size[1] * Z;
  const [theirs, pen] = blank(wide, high);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, wide, high);
  const [ours, own] = blank(wide, high);
  own.fillStyle = s.ground;
  own.fillRect(0, 0, wide, high);
  const [heads, brow] = blank(wide, high); // the head of the big picture once more, where and as large as the sheet has it
  brow.fillStyle = s.ground;
  brow.fillRect(0, 0, wide, high);
  const cut = {}; // ours, each alone
  const bench = { ours, theirs, heads, cut };

  /** Puts one of our pictures where the sheet has it. */
  bench.lay = (name, half, rough) => {
    const [x0, y0, x1, y1] = (s.views[name].part ?? s.views[name].box).map((v) => Math.round(v * Z));
    const w = x1 - x0, h = y1 - y0;
    let [c, g] = blank(w / rough, h / rough);
    g.putImageData(develop(half, w / rough, h / rough), 0, 0);
    if (rough > 1) {
      const small = c;
      [c, g] = blank(w, h);
      g.drawImage(small, 0, 0, w, h);
    }
    if (name === 'head') brow.drawImage(c, x0, y0);
    else cut[name] = { c, data: g.getImageData(0, 0, w, h), x: x0 / Z, y: y0 / Z };
  };
  /** Once all are there: in the same order as on the sheet, the big one last. */
  bench.finish = () => {
    for (const [x, y, r] of s.shadows) { // where they stand on the floor
      own.save();
      own.translate(x * Z, y * Z);
      own.scale(r * Z, r * 0.085 * Z);
      const g = own.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, 'rgba(40,42,62,0.75)');
      g.addColorStop(0.55, 'rgba(70,74,100,0.36)');
      g.addColorStop(1, 'rgba(120,124,150,0)');
      own.fillStyle = g;
      own.fillRect(-1, -1, 2, 2);
      own.restore();
    }
    for (const name of ['front', 'side', 'back', 'skis', 'bust']) if (cut[name]) own.drawImage(cut[name].c, Math.round(cut[name].x * Z), Math.round(cut[name].y * Z));
  };

  /** Outlines as a picture: 1 inside. */
  const filled = (rings, x0, y0, w, h) => {
    const [, g] = blank(w, h);
    const p = new Path2D();
    for (const r of rings) {
      r.forEach(([x, y], i) => (i ? p.lineTo((x - x0) * Z, (y - y0) * Z) : p.moveTo((x - x0) * Z, (y - y0) * Z)));
      p.closePath();
    }
    g.fill(p, 'evenodd');
    const d = g.getImageData(0, 0, w, h).data;
    return Uint8Array.from({ length: w * h }, (_, i) => (d[i * 4 + 3] > 127 ? 1 : 0));
  };
  const solid = (name) => {
    const { data } = cut[name].data;
    return Uint8Array.from({ length: data.length / 4 }, (_, i) => (data[i * 4 + 3] > 127 ? 1 : 0));
  };

  /** Both outlines over each other. Blue: only the sheet has something there. Red: only we do. */
  bench.lines = () => {
    const [c, g] = blank(wide, high);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, wide, high);
    const all = g.getImageData(0, 0, wide, high);
    const off = {};
    for (const name of ['front', 'side', 'back', 'skis', 'bust']) {
      if (!cut[name]) continue;
      const { x, y, c: { width: w, height: h } } = cut[name];
      const a = filled(s.outlines[name], x, y, w, h);
      const b = solid(name);
      const hidden = name === 'back' ? filled(s.outlines.bust, x, y, w, h) : null;
      let one = 0, other = 0, both = 0;
      const edge = (m, i) => m[i] !== m[i + 1] || m[i] !== m[i + w] || m[i] !== m[i - 1] || m[i] !== m[i - w];
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
        const k = j * w + i;
        if (hidden?.[k]) continue;
        const o = ((Math.round(y * Z) + j) * wide + Math.round(x * Z) + i) * 4;
        if (o < 0 || o >= all.data.length || Math.round(x * Z) + i >= wide) continue;
        if (!a[k] && !b[k] && name !== 'bust') continue;
        const t = a[k] && b[k] ? [232, 232, 236] : a[k] ? [150, 178, 255] : b[k] ? [255, 170, 160] : [255, 255, 255];
        if (a[k] && b[k]) both++; else if (a[k]) one++; else if (b[k]) other++;
        if (edge(a, k)) t.splice(0, 3, 20, 40, 190);
        if (edge(b, k)) t.splice(0, 3, 214, 24, 24);
        if (a[k] || b[k]) all.data.set(t, o);
      }
      off[name] = { missing: one / (one + both), more: other / (one + both), same: both / (one + both + other) };
    }
    g.putImageData(all, 0, 0);
    bench.off = off;
    return c;
  };

  /** From the top of the helmet to the sole, and how wide it is at each share of that, left to right with all gaps. */
  bench.widths = () => {
    const out = {};
    for (const name of ['front', 'side', 'back']) {
      if (!cut[name]) continue;
      const m = solid(name);
      const { width: w, height: h } = cut[name].c;
      const row = (j) => {
        let a = -1, b = -1;
        for (let i = 0; i < w; i++) if (m[j * w + i]) { if (a < 0) a = i; b = i; }
        return [a, b];
      };
      let top = 0;
      const low = Math.round((s.sole - cut[name].y) * Z) - 1; // the floor: cloth may hang lower than that
      while (row(top)[0] < 0) top++;
      const tall = low - top + 1;
      out[name] = { top: cut[name].y + top / Z, low: cut[name].y + (low + 1) / Z, tall: tall / Z, at: s.heights.map(([, k]) => { const [a, b] = row(Math.round(top + k * tall)); return a < 0 ? 0 : (b - a + 1) / tall; }) };
    }
    return out;
  };

  const lab = (r, g, b) => {
    const [x, y, z] = [r, g, b].map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const X = f((0.4124 * x + 0.3576 * y + 0.1805 * z) / 0.9505), Y = f(0.2126 * x + 0.7152 * y + 0.0722 * z), W = f((0.0193 * x + 0.1192 * y + 0.9505 * z) / 1.089);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - W)];
  };
  bench.lab = lab;
  const KIND = {
    white: (L, a, b) => L > 55 && Math.hypot(a, b) < 14,
    blue: (L, a, b) => b < -30 && Math.hypot(a, b) > 34,
    navy: (L, a, b) => L < 34 && b < -8 && Math.hypot(a, b) < 48,
    any: () => true,
  };
  /** The colors inside of boxes: the middle one, a dark one (a tenth is darker) and a light one. */
  bench.colors = (which) => {
    return s.colors.map(({ boxes, kind, head }) => {
      const g = (which === 'theirs' ? theirs : head ? heads : ours).getContext('2d', { willReadFrequently: true });
      const list = [];
      const x = boxes[0][0];
      if (!cut[head ? 'bust' : x < 360 ? 'front' : x < 575 ? 'side' : x < 880 ? 'back' : x < 1460 ? 'bust' : 'skis']) return null; // not drawn this time
      for (const [x0, y0, x1, y1] of boxes) {
        const d = g.getImageData(x0 * Z, y0 * Z, (x1 - x0) * Z, (y1 - y0) * Z).data;
        for (let i = 0; i < d.length; i += 4) {
          const c = lab(d[i], d[i + 1], d[i + 2]);
          if (KIND[kind](...c)) list.push([c[0], d[i], d[i + 1], d[i + 2], c[1], c[2]]);
        }
      }
      if (list.length < 30) return null;
      list.sort((a, b) => a[0] - b[0]);
      const near = (k) => { // the average of a few around it
        const m = Math.floor(k * list.length), n = Math.max(6, list.length >> 6), part = list.slice(Math.max(0, m - n), m + n);
        return [1, 2, 3].map((j) => Math.round(part.reduce((t, c) => t + c[j], 0) / part.length));
      };
      return { middle: near(0.5), dark: near(0.1), light: near(0.9), share: list.length / boxes.reduce((t, [a, b, c, d]) => t + (c - a) * (d - b) * Z * Z, 0) };
    });
  };
  /**
   * Where things are: the stripes of the hem down the middle of the front and the back, and the boxes round the star and the
   * two digits on the back. In pixels of the sheet.
   */
  bench.marks = (which) => {
    const g = (which === 'theirs' ? theirs : ours).getContext('2d', { willReadFrequently: true });
    const whites = (x0, y0, x1, y1) => { // pieces of white, the largest first
      const w = (x1 - x0) * Z, h = (y1 - y0) * Z;
      const d = g.getImageData(x0 * Z, y0 * Z, w, h).data;
      const on = new Uint8Array(w * h);
      for (let i = 0; i < on.length; i++) {
        const c = lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
        on[i] = c[0] > 64 && Math.hypot(c[1], c[2]) < 24 ? 1 : 0;
      }
      const out = [];
      const todo = [];
      for (let s0 = 0; s0 < on.length; s0++) {
        if (on[s0] !== 1) continue;
        const b = [w, h, 0, 0, 0];
        todo.push(s0);
        on[s0] = 2;
        while (todo.length) {
          const i = todo.pop(), x = i % w, y = (i - x) / w;
          b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); b[4]++;
          for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < w - 1], [i - w, y > 0], [i + w, y < h - 1]]) if (ok && on[j] === 1) { on[j] = 2; todo.push(j); }
        }
        if (b[1] > 0) out.push([b[0] / Z + x0, b[1] / Z + y0, (b[2] + 1) / Z + x0, (b[3] + 1) / Z + y0, b[4]]); // what goes on above isn't a sign
      }
      return out.sort((a, b) => b[4] - a[4]);
    };
    const stripes = (x, y0, y1) => {
      const n = (y1 - y0) * Z;
      const d = g.getImageData(x * Z - 6, y0 * Z, 12, n).data;
      const rows = Array.from({ length: n }, (_, j) => {
        const c = [0, 0, 0];
        for (let i = 0; i < 12; i++) for (let k = 0; k < 3; k++) c[k] += d[(j * 12 + i) * 4 + k] / 12;
        return lab(...c);
      });
      const edges = [];
      let was = false;
      rows.forEach((c, j) => {
        const white = c[0] > 64 && Math.hypot(c[1], c[2]) < 24;
        if (white !== was && edges.length < 4) edges.push(y0 + j / Z);
        was = white;
      });
      if (edges.length < 4) return null;
      const end = rows.findIndex((c, j) => y0 + j / Z > edges[3] + 2 && c[2] > -22);
      return [...edges, end < 0 ? null : y0 + end / Z];
    };
    const digits = whites(660, 222, 840, 425).slice(0, 2).sort((a, b) => a[0] - b[0]);
    return { front: cut.front ? stripes(190, 405, 600) : null, back: cut.back ? stripes(749, 405, 600) : null, star: cut.front ? whites(105, 205, 275, 405)[0] : null, digits: cut.back ? digits : [] };
  };
  bench.url = async (c) => {
    const r = new FileReader();
    const b = await c.convertToBlob({ type: 'image/png' });
    return new Promise((done) => { r.onload = () => done(r.result); r.readAsDataURL(b); });
  };
  /** The sheet on top, ours below. */
  bench.both = (zoom) => {
    const w = s.size[0] * zoom, h = s.size[1] * zoom;
    const [c, g] = blank(w, h * 2);
    g.imageSmoothingQuality = 'high';
    g.drawImage(theirs, 0, 0, w, h);
    g.drawImage(ours, 0, h, w, h);
    return c;
  };
  /** Pairs of pieces, much larger: the sheet left, ours right. */
  bench.close = (across) => {
    const side = 470, room = 6, text = 18;
    const rows = Math.ceil(s.close.length / across);
    const [c, g] = blank(across * (side * 2 + room * 2), rows * (side + text + room));
    g.fillStyle = '#222';
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.font = '13px sans-serif';
    s.close.forEach(([name, x0, y0, x1, y1, head], i) => {
      const x = (i % across) * (side * 2 + room * 2), y = Math.floor(i / across) * (side + text + room);
      const k = Math.min(side / (x1 - x0), side / (y1 - y0));
      [theirs, head ? heads : ours].forEach((from, j) => g.drawImage(from, x0 * Z, y0 * Z, (x1 - x0) * Z, (y1 - y0) * Z, x + j * (side + 2), y + text, (x1 - x0) * k, (y1 - y0) * k));
      g.fillStyle = '#fff';
      g.fillText(`${name}   ${x0},${y0} to ${x1},${y1} on the sheet, ${k.toFixed(1)}x`, x + 4, y + 13);
    });
    return c;
  };
  return bench;
}
