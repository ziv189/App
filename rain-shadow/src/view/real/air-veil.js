// The low veil: when a gust comes through, loose snow runs over the open slope in long streaks, ankle deep, and glows toward
// the sun. It is a thin skin that lies over the ground of the whole run. Nothing of it is drawn where the one wind (wind.js)
// is calm, and a gust only ever covers a part of it. The kicker has its own streams (air-drift.js).

import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, exp, max, mix, positionWorld, smoothstep, texture, uniform, varyingProperty, vec2, vec3 } from 'three/tsl';
import * as W from '../../sim/world.js';
import { adds, FREE, glows, onward, SUNGLOW, sunAt, TOWARD, veilLight } from '../spray/light.js';
import { picture } from './files.js';
import { gustAt, WAY, wind } from './wind.js';

const AREA = { x0: -620, x1: 100, z0: -44, z1: 48, step: 2 }; // the run at Pour, in the game's own meters
const KICKER = { x0: -404, x1: -330, z: 12 };
const HIGH = 0.1; // meters over the snow
const SEEN = 130; // meters. Further away the haze has it
const FAST = 7.5; // m/s
const MUCH = 1.3; // how much snow is in it, looking straight down

export async function makeVeil(scene) {
  const mesh = new THREE.Mesh(skin(), look(await picture('streaks', { seen: false, sharp: 8 })));
  mesh.name = 'drift veil';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 7;
  scene.add(mesh);
  return mesh;
}

/** The ground once more, a hand higher, and for every corner how much loose snow lies there and how it slopes. */
function skin() {
  const nx = Math.round((AREA.x1 - AREA.x0) / AREA.step) + 1;
  const nz = Math.round((AREA.z1 - AREA.z0) / AREA.step) + 1;
  const place = new Float32Array(nx * nz * 3);
  const loose = new Float32Array(nx * nz * 3);
  const index = [];
  for (let j = 0, k = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++, k++) {
      const x = AREA.x0 + i * AREA.step;
      const z = AREA.z0 + j * AREA.step;
      const y = W.height(x, z);
      place.set([x, y + HIGH, z], k * 3);
      // The wind picks it up where the ground bulges, and lets it lie in hollows.
      const [a, b, c, d] = [W.height(x - 4, z), W.height(x + 4, z), W.height(x, z - 4), W.height(x, z + 4)];
      const bulge = y - (a + b + c + d) / 4;
      const edge = Math.min(i, nx - 1 - i, j, nz - 1 - j) / 5;
      const jump = Math.max(KICKER.x0 - x, x - KICKER.x1, Math.abs(z) - KICKER.z) / 8;
      loose.set([Math.min(1, edge) * Math.min(1, Math.max(0, jump)) * Math.min(1.6, Math.max(0.3, 0.8 + bulge * 6)), (b - a) / 8, (d - c) / 8], k * 3);
      if (i > 0 && j > 0) index.push(k, k - 1, k - nx, k - 1, k - nx - 1, k - nx);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(place, 3));
  g.setAttribute('loose', new THREE.BufferAttribute(loose, 3));
  g.setIndex(index);
  return g;
}

function look(threads) {
  const vMuch = varyingProperty('float', 'vMuch');
  const vAround = varyingProperty('vec3', 'vAround');
  const vSun = varyingProperty('vec3', 'vSun');
  const page = texture(threads);
  const way = uniform(new THREE.Vector2(WAY.x, WAY.z));
  const m = adds(new THREE.MeshBasicNodeMaterial());

  m.positionNode = Fn(() => {
    const p = attribute('position', 'vec3');
    const loose = attribute('loose', 'vec3');
    const far = p.distance(cameraPosition);
    const much = smoothstep(0.08, 0.7, gustAt(p).mul(wind.power)).mul(loose.x).mul(smoothstep(SEEN, SEEN * 0.5, far)).mul(smoothstep(1.5, 6, far)).toVar();
    const sun = sunAt(p).toVar();
    vMuch.assign(much);
    vAround.assign(veilLight(loose.yz, sun, p.sub(cameraPosition).normalize()));
    vSun.assign(SUNGLOW.mul(sun));
    // Where nothing flies, all corners fall into one point, and nothing has to be painted.
    return mix(cameraPosition, p, much.greaterThan(0.004).select(1, 0));
  })();

  const snow = Fn(() => {
    const p = positionWorld.toVar();
    const to = p.sub(cameraPosition).toVar();
    const t = wind.clock.mul(FAST);
    const u = p.xz.dot(way).sub(t).toVar();
    const v = p.x.mul(way.y).sub(p.z.mul(way.x)).toVar();
    // Streaks a hand wide and many meters long that wander a little, shorter ones that run faster through them, and wide gaps
    // between the swaths.
    const swath = page.sample(vec2(u.div(130), v.div(37))).b.toVar();
    const bent = v.add(swath.mul(5)).toVar();
    const long = page.sample(vec2(u.div(88), bent.div(3.4))).r.toVar();
    const short = page.sample(vec2(u.sub(t.mul(0.35)).div(37), bent.div(1.7).add(0.37))).g;
    // Flat on, hardly anything. Along the ground you look through much more of it.
    const steep = to.y.abs().div(max(to.length(), 0.01));
    return long.mul(long.mul(0.8).add(0.35)).mul(short.mul(1.6).add(0.4)).mul(smoothstep(0, 0.45, swath).mul(0.93).add(0.07)).mul(vMuch).mul(MUCH).div(max(steep, 0.05));
  })().toVar();
  const hides = exp(snow.mul(-FREE)).oneMinus();
  m.colorNode = vAround.mul(hides).add(vSun.mul(glows(snow, onward(positionWorld.sub(cameraPosition).normalize().dot(TOWARD)))));
  m.opacityNode = hides;
  return m;
}
