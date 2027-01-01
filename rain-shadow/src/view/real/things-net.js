// Orange net on thin canes: the fence of every ski hill. It hangs a little between two canes and bulges where the wind
// pushes it. The holes are only in the picture, so a hundred meters of it are a few hundred triangles.

import * as THREE from 'three/webgpu';
import { Fn, attribute, positionGeometry, sin, uv, vec3, vec4 } from 'three/tsl';
import { sheetOf, surface } from './things-look.js';
import { gustAt, wind } from './wind.js';

const HIGH = 0.99; // meters
const LOW = 0.05; // over the snow
const PARTS = 5; // the picture shows a fifth of its height
const STEP = 0.5;
const PICTURE = { top: 803 / 1024, bottom: 1021 / 1024, long: 0.85 }; // where it lies on the sheet of small parts (art/things_bits.py), and how many meters it is long
export const APART = 2.4; // meters between two canes
const ORANGE = [0.86, 0.17, 0.022];

/** Places for canes along a line of points [x, z], close enough together. */
export function canes(line) {
  const list = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / APART));
    for (let k = 1; k <= n; k++) list.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return list;
}

/** All nets as one mesh. Every line is a row of points [x, z] on the ground. */
export function makeNets(lines, height) {
  if (!lines.length) return null;
  const places = [];
  const ways = [];
  const spots = [];
  const loose = [];
  const index = [];
  for (const line of lines) {
    const posts = canes(line);
    let along = 0;
    for (let i = 1; i < posts.length; i++) {
      const [a, b] = [posts[i - 1], posts[i]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const out = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
      const n = Math.max(2, Math.round(long / STEP));
      const first = places.length / 3;
      for (let k = 0; k <= n; k++) {
        const u = k / n;
        const free = Math.sin(u * Math.PI); // 0 at a cane, 1 in the middle
        const [x, z] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
        const foot = height(a[0], a[1]) * (1 - u) + height(b[0], b[1]) * u;
        const low = Math.max(foot, height(x, z)) + LOW;
        const top = foot + HIGH - 0.07 * free;
        for (let r = 0; r <= PARTS; r++) {
          // Every fifth of it begins anew at the upper edge of the picture, so the corners between them are there twice.
          for (const part of r === 0 ? [0] : r === PARTS ? [1] : [1, 0]) {
            places.push(x, top + (low - top) * (r / PARTS), z);
            ways.push(out[0] * 127, 20, out[1] * 127, 0);
            spots.push((along + long * u) / PICTURE.long, part ? PICTURE.bottom : PICTURE.top);
            loose.push(free * (1 - r / PARTS / 1.6) * 127, out[0] * 127, out[1] * 127, 0);
          }
        }
      }
      const wide = PARTS * 2;
      for (let k = 0; k < n; k++) {
        for (let r = 0; r < PARTS; r++) {
          const c = first + k * wide + r * 2;
          index.push(c, c + 1, c + wide, c + 1, c + wide + 1, c + wide);
        }
      }
      along += long;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(ways, Math.round), 4, true));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(spots, 2));
  g.setAttribute('loose', new THREE.BufferAttribute(Int8Array.from(loose, Math.round), 4, true));
  g.setIndex(index);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, look());
  mesh.name = 'nets';
  mesh.receiveShadow = true;
  mesh.renderOrder = 1; // after everything solid
  return mesh;
}

function look() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const s = surface({ at: uv(), what: vec4(sheetOf.bits / 255, 0, 0, 0), paint: vec4(...ORANGE.map(Math.sqrt), 1) });
  m.colorNode = vec3(...ORANGE); // not from the picture: there the holes are dark, for nets that are rolled up
  m.normalNode = s.normal;
  m.roughnessNode = s.roughness;
  m.opacityNode = s.hold;
  m.positionNode = Fn(() => {
    const l = attribute('loose', 'vec4');
    const at = positionGeometry;
    const blown = gustAt(at).mul(0.16).add(0.03);
    const beat = sin(wind.clock.mul(7.3).add(at.x.mul(2.1)).add(at.z.mul(2.7)).add(at.y.mul(3))).mul(0.35).add(0.8);
    return at.add(vec3(l.y, 0, l.z).mul(l.x).mul(blown).mul(beat));
  })();
  // Blended, but in the queue of solid things, so the air lies over it like over everything else.
  m.depthWrite = false;
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  return m;
}
