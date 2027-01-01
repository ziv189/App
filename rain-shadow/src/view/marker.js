// The marker: "same spot, again" (p.29). A thin bamboo pole with a small cloth flag, stuck in the ground
// beside the place you come back to, so you can see it from the air and never ski through it.
//
// One flag: you will stand here. Two flags, the second leaning the way you were going: you will come back
// already moving (a rolling marker). It leans further the faster you were.

import * as THREE from 'three/webgpu';
import * as W from '../sim/world.js';
import { clamp, ramp, set } from '../sim/vec.js';

const BESIDE = 1.15; // meters to the left of the line. The camera rides a little to the right of it
const AHEAD = 0.4;
const DROP = 0.6; // it falls in from this high
const FALL = 0.09; // this fast
const ALONG = 8; // pieces of cloth along the flag, and down it
const DOWN = 3;
const WIND = { x: -0.62, z: 0.78 }; // down the hill and across it, so the flags show their broad side

export function makeMarker(scene) {
  const wood = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, color: 0xb0a48c });
  const cloth = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, color: 0x2b3138, side: THREE.DoubleSide, flatShading: true });
  const standing = makeFlag(scene, wood, cloth, { tall: 1.65, long: 0.42, deep: 0.27, tip: 1 });
  const leaning = makeFlag(scene, wood, cloth, { tall: 1.5, long: 0.6, deep: 0.22, tip: 0.08 });

  const at = { x: 0, y: 0, z: 0 };
  const second = { x: 0, y: 0, z: 0 };
  const toward = { x: 0, y: 1, z: 0 }; // the way the second pole points
  const was = { x: NaN, z: 0, rolling: false }; // the marker as it was when these were planted
  let since = 9; // seconds since it was dropped
  let clock = 0;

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
  }

  function tell(type) {
    if (type === 'marker') since = 0;
  }

  function update(s, dt, m) {
    clock += dt;
    since += dt;
    if (!m.set) return;
    if (m.x !== was.x || m.z !== was.z || m.rolling !== was.rolling) plant(m);
    const dx = s.p.x - at.x;
    const dz = s.p.z - at.z;
    if (dx * dx + dz * dz > 14400 && since > 1) return; // nobody can see it move from 120 m
    // In it goes, and shivers.
    stand(standing, since, at, 0, 1, 0, 1);
    stand(leaning, since - 0.07, second, toward.x, toward.y, toward.z, was.rolling ? 1 : 0);
  }

  function stand(flag, t, foot, x, y, z, size) {
    const high = DROP * (1 - clamp(t / FALL, 0, 1));
    const shiver = t > FALL ? 0.16 * Math.exp((FALL - t) * 7) * Math.sin((t - FALL) * 62) : 0;
    const wild = 1 + 3 * Math.exp(-Math.max(0, t) * 5); // the cloth takes a moment to calm down
    flag.pose(foot, high, x + shiver * WIND.x, y, z + shiver * WIND.z, t < 0 ? 0 : size, clock, wild);
  }

  return { update, tell };
}

/** One pole with one flag. The cloth is a small net of points moved by hand, which is all it needs. */
function makeFlag(scene, wood, cloth, { tall, long, deep, tip }) {
  // Bamboo: a thin cane with a knot every hand and a half.
  const outline = [];
  for (let i = 0; i <= 24; i++) {
    const h = (i / 24) * (tall + 0.3) - 0.3;
    outline.push(new THREE.Vector2((i % 4 === 0 ? 0.016 : 0.0125) * (1 - 0.25 * (i / 24)), h));
  }
  const pole = new THREE.Mesh(new THREE.LatheGeometry(outline, 7), wood);
  pole.castShadow = true;
  const net = new THREE.PlaneGeometry(1, 1, ALONG, DOWN);
  net.deleteAttribute('uv');
  const flag = new THREE.Mesh(net, cloth);
  flag.castShadow = true;
  flag.matrixAutoUpdate = false;
  pole.frustumCulled = flag.frustumCulled = false;
  scene.add(pole, flag);

  const p = net.attributes.position;
  const up = new THREE.Vector3();
  const straight = new THREE.Vector3(0, 1, 0);

  function pose(foot, high, ux, uy, uz, size, t, wild) {
    const { x, z } = foot;
    const y = foot.y + high;
    up.set(ux, uy, uz).normalize();
    pole.position.set(x, y, z);
    pole.quaternion.setFromUnitVectors(straight, up);
    pole.scale.setScalar(Math.max(size, 1e-4)); // hidden, but still drawn, so its material is ready
    for (let j = 0, k = 0; j <= DOWN; j++) {
      for (let i = 0; i <= ALONG; i++, k++) {
        const a = i / ALONG; // from the pole to the free end
        const b = j / DOWN;
        // Waves run out along the cloth and grow. The free end hangs a little and never holds still.
        const wave = a * (0.055 * Math.sin(a * 6.4 - t * 11 + b * 0.8) + 0.03 * Math.sin(a * 11 - t * 17.3)) * wild;
        const sag = a * a * (0.05 + 0.025 * Math.sin(t * 2.3) + 0.02 * Math.sin(t * 5.1 + 1));
        const narrow = 1 + (tip - 1) * a; // a pennant comes to a point
        const h = tall - 0.03 - deep * (0.5 + (b - 0.5) * narrow);
        const l = a * long * (0.97 - 0.03 * wild);
        p.setXYZ(
          k,
          x + (up.x * h + WIND.x * l - WIND.z * wave) * size,
          y + (up.y * h - sag * long * 2) * size,
          z + (up.z * h + WIND.z * l + WIND.x * wave) * size,
        );
      }
    }
    p.needsUpdate = true;
  }
  pose({ x: 0, y: 0, z: 0 }, 0, 0, 1, 0, 0, 0, 1);
  return { pose };
}
