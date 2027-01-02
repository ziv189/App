// Drifting snow at the kicker: when a gust comes through, loose snow runs up the jump in streams, trails off its far end and
// turns behind it. Everybody who has stood on a ridge in the evening knows this. Where the streams run was worked out from
// the wind over the real ground (art/powder_wind.py). Here they only show themselves while a gust of the one wind (wind.js) is
// over them, so nothing has to be moved or sent.
//
// From the side a stream is a ribbon that stands still, and the snow in it is a picture that runs along it. Whoever looks
// along it, like you on your way to the lip, would only see the edge of that ribbon. So there it is a row of soft puffs that
// travel down the stream, and together they are a haze over the snow.

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cameraPosition, cameraWorldMatrix, cross, exp, floor, fract, int, ivec2, max, min, mix, positionGeometry, saturate, smoothstep,
  texture, textureLoad, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';
import { adds, FREE, glows, onward, SUNGLOW, sunAt, TOWARD, veilLight } from '../spray/light.js';
import { numbers, picture } from './files.js';
import { gustAt, wind } from './wind.js';

const SEEN = 110; // meters. Further away the haze has them
const PAGE = 17; // meters of a stream on one page of threads. Any shorter and they stand up like flames
const FAST = 5.5; // m/s
const PUFFS = 8; // for each stream
const THICK = 0.3; // how much snow is in the middle of a puff, at most

export async function makeDrift(scene) {
  const [{ shape: [many], points, list }, threads] = await Promise.all([numbers('drift'), picture('streaks', { seen: false, sharp: 4 })]);
  const ways = read(many, points, list);
  const group = new THREE.Group();
  group.name = 'drift';
  for (const [name, geometry, material] of [['ribbons', ribbons(ways), ribbon(threads)], ['haze', row(ways), haze(ways)]]) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 8;
    group.add(mesh);
  }
  scene.add(group);
  return group;
}

/** Every stream as it lies in the world: x, y, z, how much of its snow is left. Then meters over the ground, two slopes, meters along it. */
function read(many, points, list) {
  const value = THREE.DataUtils.fromHalfFloat;
  const wide = 3 + points * 7;
  const at = new Float32Array(many * points * 8);
  for (let i = 0; i < many; i++) {
    let long = 0;
    for (let j = 0, o = i * points * 8; j < points; j++, o += 8) {
      const n = (c) => value(list[i * wide + 3 + j * 7 + c]);
      for (let c = 0; c < 3; c++) at[o + c] = value(list[i * wide + c]) + n(c);
      if (j > 0) long += Math.hypot(at[o] - at[o - 8], at[o + 1] - at[o - 7], at[o + 2] - at[o - 6]);
      at.set([n(3), n(4), n(5), n(6), long], o + 3);
    }
  }
  return { many, points, at, own: (i) => Math.abs(Math.sin(i * 127.1) * 43758.5453) % 1 };
}

/** Two corners for every point of every stream. They know where the middle is. How wide it gets is up to the chip. */
function ribbons({ many, points, at, own }) {
  const corners = many * points * 2;
  const place = new Float32Array(corners * 3);
  const along = new Float32Array(corners * 3);
  const more = new Float32Array(corners * 4); // which side, meters along it, how much snow is left, meters over the ground
  const part = new Float32Array(corners * 4); // how far along, 0 to 1, a number of its own, and how the ground slopes below
  const index = [];
  for (let i = 0, k = 0; i < many; i++) {
    for (let j = 0; j < points; j++) {
      const o = (i * points + j) * 8;
      const a = o - (j > 0 ? 8 : 0);
      const b = o + (j < points - 1 ? 8 : 0);
      for (let side = -1; side < 2; side += 2, k++) {
        place.set([at[o], at[o + 1], at[o + 2]], k * 3);
        along.set([at[b] - at[a], at[b + 1] - at[a + 1], at[b + 2] - at[a + 2]], k * 3);
        more.set([side, at[o + 7] + own(i) * 40, at[o + 3], at[o + 4]], k * 4);
        part.set([j / (points - 1), own(i), at[o + 5], at[o + 6]], k * 4);
      }
      if (j > 0) index.push(k - 4, k - 3, k - 2, k - 2, k - 3, k - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a, size] of [['position', place, 3], ['along', along, 3], ['more', more, 4], ['part', part, 4]]) g.setAttribute(name, new THREE.BufferAttribute(a, size));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1));
  return g;
}

/** PUFFS squares for every stream: which stream, where on it they start, how long it is, and a number of their own. */
function row({ many, points, at, own }) {
  const seed = new Float32Array(many * PUFFS * 4);
  for (let i = 0; i < many * PUFFS; i++) {
    const s = Math.floor(i / PUFFS);
    seed.set([s, (i % PUFFS) / PUFFS + own(s), at[((s + 1) * points - 1) * 8 + 7], own(i + 0.5)], i * 4);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = many * PUFFS;
  return g;
}

/** How much flies here right now, as far as the gust and the distance go. */
const flies = (p, far) => smoothstep(0.05, 0.6, gustAt(p).mul(wind.power)).mul(smoothstep(SEEN, SEEN * 0.6, far)).mul(smoothstep(1.2, 5, far));
/** 1 for whoever looks along the stream. */
const endOn = (along, way) => smoothstep(0.62, 0.95, along.dot(way).abs().div(max(along.length(), 0.001)));

/** What both are made of: thin snow in the light of the evening. */
function thin(material, snow, { vAround, vSun, vOn }) {
  const hides = exp(snow.mul(-FREE)).oneMinus();
  material.colorNode = vAround.mul(hides).add(vSun.mul(glows(snow, vOn)));
  material.opacityNode = hides;
  return material;
}
const light = () => ({ vAround: varyingProperty('vec3', 'vAround'), vSun: varyingProperty('vec3', 'vSun'), vOn: varyingProperty('vec4', 'vOn') });
function shine({ vAround, vSun, vOn }, p, way, slope) {
  const sun = sunAt(p).toVar();
  vAround.assign(veilLight(slope, sun, way));
  vSun.assign(SUNGLOW.mul(sun));
  vOn.assign(onward(way.dot(TOWARD)));
}

function ribbon(threads) {
  const vAt = varyingProperty('vec4', 'vAt'); // along, across, how much snow, its own number
  const vHigh = varyingProperty('float', 'vHigh'); // meters over the ground
  const lit = light();
  const page = texture(threads);
  const m = adds(new THREE.MeshBasicNodeMaterial());

  m.positionNode = Fn(() => {
    const p = attribute('position', 'vec3');
    const more = attribute('more', 'vec4');
    const part = attribute('part', 'vec4');
    const along = attribute('along', 'vec3');
    const own = part.y;
    const far = p.distance(cameraPosition).toVar();
    const way = p.sub(cameraPosition).div(far).toVar();
    const ends = smoothstep(0, 0.35, part.x).mul(smoothstep(1, 0.5, part.x));
    const ahead = p.sub(cameraPosition).dot(cameraWorldMatrix.element(2).xyz).negate();
    const much = flies(p, far).mul(ends).mul(more.z).mul(smoothstep(0, 1, ahead)).mul(own.mul(0.7).add(0.5)).mul(endOn(along, way).oneMinus()).toVar();
    // It always shows its broad side.
    const over = cross(along, way).toVar();
    const up = over.div(max(over.length(), 0.001)).mul(over.y.lessThan(0).select(-1, 1)).toVar();
    const wide = own.mul(own).mul(0.7).add(0.3).add(part.x.mul(0.35)).add(smoothstep(0.3, 2, more.w).mul(0.4));
    const here = p.add(up.mul(more.x.mul(wide))).toVar();
    vAt.assign(vec4(more.y, more.x, much, own));
    vHigh.assign(more.w.add(here.y.sub(p.y)));
    shine(lit, p, way, part.zw);
    return mix(cameraPosition, here, much.greaterThan(0.01).select(1, 0));
  })();

  return thin(m, Fn(() => {
    const u = vAt.x.sub(wind.clock.mul(vAt.w.mul(1.6).add(FAST)));
    const v = vAt.y.mul(0.5).add(0.5);
    // Two pages of threads that run at different speeds, so what you see is never the same twice.
    const a = page.sample(vec2(u.div(PAGE), v.mul(0.5).add(vAt.w.mul(7)))).r;
    const b = page.sample(vec2(u.div(PAGE * 0.63).add(wind.clock.mul(0.13)), v.mul(0.55).add(vAt.w.mul(3)))).g;
    const c = page.sample(vec2(u.div(PAGE * 2.3), v.mul(0.3).add(vAt.w))).b;
    const middle = saturate(vAt.y.mul(vAt.y).oneMinus());
    return a.add(b.mul(0.55)).mul(c.mul(1.5).add(0.12)).mul(middle).mul(saturate(vHigh.mul(7))).mul(vAt.z).mul(1.9);
  })().toVar(), lit);
}

function haze({ many, points, at }) {
  const vAt = varyingProperty('vec2', 'vAt'); // place in the puff, -1 to 1
  const vMuch = varyingProperty('vec2', 'vMuch'); // how much snow, and meters over the ground
  const lit = light();
  const ways = new THREE.DataTexture(at, points * 2, many, THREE.RGBAFormat, THREE.FloatType);
  ways.needsUpdate = true;
  const m = adds(new THREE.MeshBasicNodeMaterial());

  m.positionNode = Fn(() => {
    const seed = attribute('seed', 'vec4');
    const own = seed.w;
    const part = fract(seed.y.add(wind.clock.mul(own.mul(0.5).add(0.8)).mul(FAST).div(seed.z))).toVar();
    const k = part.mul(points - 1).toVar();
    const first = min(floor(k), points - 2).toVar();
    const note = (j, half) => textureLoad(ways, ivec2(int(j.mul(2).add(half)), int(seed.x)));
    const a = note(first, 0).toVar();
    const b = note(first.add(1), 0).toVar();
    const spot = mix(a, b, k.sub(first)).toVar();
    const ground = mix(note(first, 1), note(first.add(1), 1), k.sub(first)).toVar(); // meters over it, two slopes
    const size = own.mul(0.3).add(0.2).add(part.mul(0.45)).toVar();
    const p = spot.xyz.add(vec3(0, size.mul(0.15), 0)).toVar();
    const far = p.distance(cameraPosition).toVar();
    const way = p.sub(cameraPosition).div(far).toVar();
    const ends = smoothstep(0, 0.2, part).mul(smoothstep(1, 0.45, part));
    const much = flies(p, far).mul(ends).mul(spot.w).mul(endOn(b.xyz.sub(a.xyz), way)).mul(own.mul(own).mul(0.9).add(0.1)).toVar(); // few carry much
    const o = positionGeometry.xy.mul(vec2(size.mul(1.5), size)).toVar(); // wider than high, as it lies over the ground
    const here = p.add(cameraWorldMatrix.element(0).xyz.mul(o.x)).add(cameraWorldMatrix.element(1).xyz.mul(o.y)).toVar();
    vAt.assign(positionGeometry.xy);
    vMuch.assign(vec2(much, ground.x.add(here.y.sub(spot.y))));
    shine(lit, p, way, ground.yz);
    return mix(cameraPosition, here, much.greaterThan(0.02).select(1, 0));
  })();

  const round = saturate(vAt.dot(vAt).oneMinus());
  return thin(m, round.mul(round).mul(saturate(vMuch.y.mul(5))).mul(vMuch.x).mul(THICK).toVar(), lit);
}
