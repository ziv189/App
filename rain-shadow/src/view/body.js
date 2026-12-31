// Stand-in skier: a few boxes, so the rest of the game has somebody to follow.

import * as THREE from 'three/webgpu';

export function makeBody(scene) {
  const material = new THREE.MeshLambertMaterial({ color: 0x15171a });
  const group = new THREE.Group();
  const box = (w, h, d) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const trunk = box(0.42, 0.62, 0.26);
  const head = box(0.24, 0.26, 0.28);
  const legs = [box(0.16, 1, 0.18), box(0.16, 1, 0.18)];
  const skis = [box(0.1, 0.03, 1.8), box(0.1, 0.03, 1.8)];
  scene.add(group);
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const u = new THREE.Vector3();
  const r = new THREE.Vector3();
  const foot = new THREE.Vector3();

  return {
    group,
    setOutfit(name) {
      material.color.setHex(name === 'white' ? 0xe8e8ea : 0x15171a);
    },
    update(s) {
      q.set(s.q.x, s.q.y, s.q.z, s.q.w);
      u.set(0, 1, 0).applyQuaternion(q);
      r.set(1, 0, 0).applyQuaternion(q);
      const base = v.set(s.p.x, s.p.y, s.p.z).addScaledVector(u, -s.leg);
      for (let i = 0; i < 2; i++) {
        foot.copy(base).addScaledVector(r, (i ? 1 : -1) * 0.15).addScaledVector(u, 0.03);
        skis[i].position.copy(foot);
        skis[i].quaternion.copy(q);
        skis[i].rotateZ(-(i ? s.edgeR : s.edgeL) * 0.7);
        const long = Math.max(0.2, s.leg - 0.12);
        legs[i].scale.y = long;
        legs[i].position.copy(foot).addScaledVector(u, long / 2);
        legs[i].quaternion.copy(q);
      }
      trunk.position.set(s.p.x, s.p.y, s.p.z).addScaledVector(u, 0.2);
      trunk.quaternion.copy(q);
      head.position.set(s.p.x, s.p.y, s.p.z).addScaledVector(u, 0.68);
      head.quaternion.copy(q);
    },
  };
}
