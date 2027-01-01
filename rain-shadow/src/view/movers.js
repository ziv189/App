// What moves by itself, as gray boxes: a plow with its blade and a light that turns, wagons, an engine. Where they are
// comes from the skiing (sim/land/movers.js), at the moment that is drawn.

import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { movers } from '../sim/land/movers.js';

const TONE = { body: 0.33, dark: 0.1, cab: 0.45, roof: 0.56, light: 1 };
const SEEN = 900; // meters. Nobody sees a wagon move from further away

/** Boxes as [long, high, wide, on, up, aside, tone, lean]: along the way it faces is -z, as for everything that moves. */
function build(parts) {
  return mergeGeometries(
    parts.map(([long, high, wide, on, up, aside, tone, lean = 0]) => {
      const g = new THREE.BoxGeometry(wide, high, long).rotateX(lean).translate(aside, up + high / 2, -on);
      g.deleteAttribute('uv');
      const n = g.attributes.position.count;
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(TONE[tone]), 3));
      return g;
    }),
  );
}

function wheels(long, wide) {
  const parts = [];
  for (const on of [-long * 0.34, -long * 0.18, long * 0.18, long * 0.34]) parts.push([0.9, 0.9, wide * 0.82, on, 0, 0, 'dark']);
  return parts;
}

function shape({ look, long, wide, high }) {
  if (look === 'plow') {
    return build([
      [long * 0.92, 0.5, wide, -0.1, 0.55, 0, 'dark'],
      [long * 0.42, high - 1.05, wide * 0.96, -long * 0.25, 1.05, 0, 'body'],
      [long * 0.3, high - 0.95, wide * 0.94, long * 0.16, 0.95, 0, 'cab'],
      [0.25, 1.25, wide * 1.35, long * 0.49, 0.12, 0, 'dark', -0.35],
      ...wheels(long, wide),
    ]);
  }
  const floor = 0.95;
  const body = [long, high - floor, wide, 0, floor, 0, look === 'engine' ? 'cab' : 'body'];
  const roof = [long * 1.01, 0.12, wide * 1.02, 0, high - 0.12, 0, 'roof'];
  const more = look === 'engine' ? [[1.1, 0.8, 0.8, long * 0.28, high, 0, 'dark'], [0.15, 0.7, wide * 0.7, long * 0.5, floor + 0.9, 0, 'dark']] : [];
  return build([body, roof, [long * 0.96, 0.25, wide * 0.5, 0, 0.72, 0, 'dark'], ...more, ...wheels(long, wide)]);
}

export function makeMovers(scene) {
  const group = new THREE.Group();
  group.name = 'movers';
  const material = new THREE.MeshLambertNodeMaterial({ vertexColors: true });
  const shapes = new Map();
  const list = movers.map((m) => {
    const key = `${m.look} ${m.long} ${m.wide} ${m.high}`;
    if (!shapes.has(key)) shapes.set(key, shape(m));
    const mesh = new THREE.Mesh(shapes.get(key), material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    return { m, mesh, light: m.look === 'plow' ? beacon(mesh, m) : null };
  });
  scene.add(group);

  /** The turning light of the plow: orange, because this is Hollis (p.71). */
  function beacon(mesh, m) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 0.28), new THREE.MeshBasicNodeMaterial({ color: 0xd9531e }));
    light.position.set(0, m.high + 0.14, -m.long * 0.16);
    mesh.add(light);
    return light;
  }

  return {
    group,
    /** `time` is the skier's clock, `eye` where the picture is taken from. */
    update(time, eye) {
      for (let i = 0; i < list.length; i++) {
        const { m, mesh, light } = list[i];
        const near = (m.x - eye.x) ** 2 + (m.z - eye.z) ** 2 < SEEN * SEEN;
        mesh.visible = near;
        m.move(time);
        if (!near) continue;
        mesh.matrix.makeBasis(x.set(-m.fz, 0, m.fx), y, z.set(-m.fx, 0, -m.fz)).setPosition(m.x, m.y, m.z);
        mesh.matrixWorldNeedsUpdate = true;
        if (light) light.scale.x = 0.35 + 0.65 * Math.abs(Math.sin(time * 4.2));
      }
    },
  };
}
const x = new THREE.Vector3();
const y = new THREE.Vector3(0, 1, 0);
const z = new THREE.Vector3();
