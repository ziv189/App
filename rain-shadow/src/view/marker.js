// The marker: "same spot, again" (p.29). A thin bamboo pole with a small cloth flag, stuck in the ground
// beside the place you come back to, so you can see it from the air and never ski through it.
//
// One flag: you will stand here. Two flags, the second leaning the way you were going: you will come back
// already moving (a rolling marker). It leans further the faster you were.
//
// The pole is a model (art/things_park.py), the flags are real cloth in the wind (real/things-cloth.js). They are orange
// on the side of the snow and pink on the side of the sand (p.71).

import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import * as W from '../sim/world.js';
import { clamp, ramp, set } from '../sim/vec.js';
import { Cloth, clothLook } from './real/things-cloth.js';
import { fetchKit, put } from './real/things-kit.js';
import { thingsLook } from './real/things-look.js';
import { wind } from './real/wind.js';
import { Pile, stand as standing } from './things/pile.js';

const BESIDE = 1.15; // meters to the left of the line. The camera rides a little to the right of it
const AHEAD = 0.4;
const DROP = 0.6; // it falls in from this high
const FALL = 0.09; // this fast
const CANE = 2.2; // meters of bamboo in the model
const AROUND = -0.6; // radians: between the trees the wind goes across the hill a little, so the flags show their broad side
const ORANGE = [0.62, 0.155, 0.03];
const PINK = [0.55, 0.11, 0.23];
const inPage = typeof document !== 'undefined';

export function makeMarker(scene) {
  const tint = uniform(new THREE.Color(...ORANGE));
  const cloth = clothLook(tint);
  const straight = makeFlag(scene, cloth, { tall: 1.65, long: 0.42, deep: 0.27, tip: 0.94 });
  const leaning = makeFlag(scene, cloth, { tall: 1.5, long: 0.6, deep: 0.22, tip: 0.1 });

  const at = { x: 0, y: 0, z: 0 };
  const second = { x: 0, y: 0, z: 0 };
  const toward = { x: 0, y: 1, z: 0 }; // the way the second pole points
  const was = { x: NaN, z: 0, rolling: false }; // the marker as it was when these were planted
  const air = { x: 0, y: 0, z: 0 };
  let since = 9; // seconds since it was dropped

  function plant(m) {
    was.x = m.x;
    was.z = m.z;
    was.rolling = m.rolling;
    // To the left of the line, or to the right if the left is a wall or a hole.
    let side = -1;
    const x = m.x + m.fx * AHEAD;
    const z = m.z + m.fz * AHEAD;
    if (Math.abs(W.height(x + m.fz * BESIDE, z - m.fx * BESIDE) - m.y) > 0.6) side = 1;
    const rx = -m.fz * side;
    const rz = m.fx * side;
    set(at, x + rx * BESIDE, 0, z + rz * BESIDE);
    set(second, at.x + rx * 0.3, 0, at.z + rz * 0.3);
    at.y = W.height(at.x, at.z);
    second.y = W.height(second.x, second.z);
    // Mostly forward, and a little outward, or from behind you could not see that it leans.
    const lean = 0.5 + 0.4 * ramp(Math.hypot(m.vx, m.vy, m.vz), 2, 22);
    const out = Math.sin(lean) * 0.4;
    set(toward, m.fx * Math.sin(lean) + rx * out, Math.cos(lean), m.fz * Math.sin(lean) + rz * out);
    const color = W.isSand(at.x, at.z) ? PINK : ORANGE;
    tint.value.setRGB(color[0], color[1], color[2]);
    breeze();
    straight.start(air);
    leaning.start(air);
  }

  /** How the air moves at the flags. */
  function breeze() {
    wind.at(at.x, at.z, air);
    const c = Math.cos(AROUND);
    const s = Math.sin(AROUND);
    set(air, (air.x * c - air.z * s) * 1.15, air.y, (air.z * c + air.x * s) * 1.15);
  }

  function tell(type) {
    if (type === 'marker') since = 0;
  }

  function update(s, dt, m) {
    since += dt;
    if (!m.set) return;
    if (m.x !== was.x || m.z !== was.z || m.rolling !== was.rolling) plant(m);
    const dx = s.p.x - at.x;
    const dz = s.p.z - at.z;
    if (dx * dx + dz * dz > 14400 && since > 1) return; // nobody can see it move from 120 m
    breeze();
    // In it goes, and shivers.
    stand(straight, since, at, 0, 1, 0, 1, dt);
    stand(leaning, since - 0.07, second, toward.x, toward.y, toward.z, was.rolling ? 1 : 0, dt);
  }

  function stand(flag, t, foot, x, y, z, size, dt) {
    const high = DROP * (1 - clamp(t / FALL, 0, 1));
    const shiver = t > FALL ? 0.16 * Math.exp((FALL - t) * 7) * Math.sin((t - FALL) * 62) : 0;
    flag.pose(foot, high, x - shiver * 0.62, y, z + shiver * 0.78, t < 0 ? 0 : size, dt, air);
  }

  return { update, tell };
}

/** One pole with one flag. */
function makeFlag(scene, look, { tall, ...size }) {
  const pole = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3)), thingsLook());
  const cloth = new Cloth(size);
  const flag = new THREE.Mesh(cloth.geometry, look);
  const cane = (pile) => put(pile, 'bamboo', standing(0, 0, 0, 0), { bare: true, bend: (x, y, z) => [x * 0.86, y > 0 ? (y * tall) / CANE : y, z * 0.86] });
  const give = (pile) => { if (pile.corners) pole.geometry = pile.geometry(); };
  if (inPage) fetchKit().then(() => { const pile = new Pile(); cane(pile); give(pile); }, () => {});
  for (const o of [pole, flag]) {
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  }
  flag.matrixAutoUpdate = false;
  scene.add(pole, flag);

  const up = new THREE.Vector3(0, 1, 0);
  const level = new THREE.Vector3(0, 1, 0);
  const high = tall - 0.035 - size.deep / 2; // the middle of the cloth

  /** Hold it out in this wind, before anybody looks. */
  function start(air) {
    const fast = Math.hypot(air.x, air.z) || 1;
    cloth.hang(up.x, up.y, up.z, air.x / fast, air.z / fast, high);
  }

  function pose(foot, drop, ux, uy, uz, size, dt, air) {
    up.set(ux, uy, uz).normalize();
    pole.position.set(foot.x, foot.y + drop, foot.z);
    pole.quaternion.setFromUnitVectors(level, up);
    pole.scale.setScalar(Math.max(size, 1e-4)); // hidden, but still drawn, so its material is ready
    if (size > 0) cloth.blow(dt, up.x, up.y, up.z, high, air.x, air.y, air.z);
    cloth.write(size);
    flag.matrix.makeTranslation(foot.x, foot.y + drop, foot.z);
    flag.matrixWorldNeedsUpdate = true;
  }
  pose({ x: 0, y: 0, z: 0 }, 0, 0, 1, 0, 0, 0, { x: 1, y: 0, z: 0 });
  return { pose, start };
}
