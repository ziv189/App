// The few things standing around in the gray world, and the dye on the snow.
//
// Bamboo poles mark both sides of the landing. Shapers do that for real: from the lip you see their
// tops long before you see the snow, so you know where down is. Two posts stand at the lip. The hut
// is Button Shack, a box for now.

import * as THREE from 'three/webgpu';
import * as W from '../sim/world.js';
import * as Pour from '../sim/pour.js';

const POLE = 2.2; // meters
const MARKS = [0, 4, 8, 12, 16]; // meters past the knuckle

export function makeProps(scene) {
  const group = new THREE.Group();
  group.name = 'props';
  group.add(poles(), shack());
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  scene.add(group);
  return group;
}

function poles() {
  const spots = [];
  for (const past of MARKS) {
    const s = Pour.KNUCKLE_S + past;
    const beside = Pour.jumpHalf(s).half + 0.5;
    spots.push([s, beside, POLE], [s, -beside, POLE]);
  }
  const beside = Pour.jumpHalf(Pour.LIP.s).half + 0.75;
  spots.push([Pour.LIP.s - 0.3, beside, 3.1], [Pour.LIP.s - 0.3, -beside, 3.1]);

  const stick = new THREE.CylinderGeometry(0.028, 0.034, 1, 6, 1).translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(stick, new THREE.MeshLambertNodeMaterial({ color: 0x3c434b }), spots.length);
  const m = new THREE.Matrix4();
  spots.forEach(([s, t, tall], i) => {
    m.makeScale(1, tall, 1).setPosition(-s, W.height(-s, -t) - 0.05, -t);
    mesh.setMatrixAt(i, m);
  });
  mesh.computeBoundingSphere();
  mesh.static = true;
  return mesh;
}

function shack() {
  const hut = new THREE.Group();
  const wall = new THREE.MeshLambertNodeMaterial({ color: 0x59616a });
  const snow = new THREE.MeshLambertNodeMaterial({ color: 0xc4cad1 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.7, 4.2), wall);
  box.position.y = 1.2;
  // A roof with a meter of old snow on it, steeper than it needs to be.
  const gable = new THREE.Shape([new THREE.Vector2(-3.1, 0), new THREE.Vector2(3.1, 0), new THREE.Vector2(0, 1.9)]);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 5, bevelEnabled: false }).translate(0, 0, -2.5), snow);
  roof.position.y = 2.5;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.95, 0.08), new THREE.MeshLambertNodeMaterial({ color: 0x22272c }));
  door.position.set(-0.9, 0.95, 2.11);
  hut.add(box, roof, door);
  hut.position.set(-11, W.height(-11, -9.5), -9.5);
  hut.updateMatrixWorld(true);
  hut.matrixAutoUpdate = false;
  return hut;
}
