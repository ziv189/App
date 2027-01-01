// What moves by itself, as gray boxes: a plow with its blade and a light that turns, salt wagons, coaches with windows,
// engines. Where they are comes from the skiing (sim/land/movers.js), at the moment that is drawn.

import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { movers } from '../sim/land/movers.js';

const TONE = { body: 0.33, dark: 0.1, cab: 0.45, roof: 0.56, steel: 0.24, light: 0.95 };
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
  const parts = [[long * 0.96, 0.25, wide * 0.5, 0, 0.72, 0, 'dark'], ...wheels(long, wide)];
  const flat = (on = 0, size = long) => parts.push([size * 1.01, 0.12, wide * 1.02, on, high - 0.12, 0, 'roof']);
  if (look === 'engine') {
    // A cab at one end, a long low nose with a walkway beside it, and lamps at both ends. You can stand on all of it.
    flat();
    parts.push([long, 0.35, wide, 0, floor, 0, 'dark']);
    parts.push([long, high - floor - 0.45, wide * 0.86, 0, floor + 0.35, 0, 'body']);
    parts.push([long * 0.34, 0.75, wide * 0.9, -long * 0.3, high - 1.05, 0, 'dark']);
    for (const on of [0.02, 0.14, 0.26]) parts.push([0.5, 0.7, wide * 0.885, on * long, floor + 0.9, 0, 'dark']);
    for (const end of [-1, 1]) for (const [aside, up] of [[-0.8, 0.98], [0.8, 0.98], [0, high - 0.6]]) parts.push([0.12, 0.26, 0.3, end * long * 0.5, up, aside, 'light']);
    return build(parts);
  }
  flat();
  parts.push([long, high - floor - 0.1, wide, 0, floor, 0, 'body']);
  if (look === 'coach') {
    // One dark band of windows, doors at both ends, and a strip of steel along the foot.
    parts.push([long - 2.6, 0.95, wide + 0.04, 0, high - 1.75, 0, 'dark']);
    for (const end of [-1, 1]) parts.push([0.9, 1.9, wide + 0.04, end * (long * 0.5 - 0.75), floor + 0.15, 0, 'cab']);
    parts.push([long - 0.2, 0.22, wide + 0.08, 0, floor - 0.1, 0, 'steel']);
  } else {
    // Ribs, like on anything that carries salt.
    for (let on = -long / 2 + 0.5; on < long / 2; on += (long - 1) / 5) parts.push([0.16, high - floor - 0.3, wide + 0.14, on, floor + 0.05, 0, 'steel']);
  }
  return build(parts);
}

export function makeMovers(scene) {
  const group = new THREE.Group();
  group.name = 'movers';
  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, vertexColors: true });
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
        // On a slope it leans with its track.
        const l = 1 / Math.hypot(1, m.rise);
        y.set(-m.fx * m.rise * l, l, -m.fz * m.rise * l);
        mesh.matrix.makeBasis(x.set(-m.fz, 0, m.fx), y, z.set(-m.fx * l, -m.rise * l, -m.fz * l)).setPosition(m.x, m.y, m.z);
        mesh.matrixWorldNeedsUpdate = true;
        if (light) light.scale.x = 0.35 + 0.65 * Math.abs(Math.sin(time * 4.2));
      }
    },
  };
}
const x = new THREE.Vector3();
const y = new THREE.Vector3();
const z = new THREE.Vector3();
