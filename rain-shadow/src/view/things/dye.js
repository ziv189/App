// Lines of dye on the snow. Shapers mark lips and knuckles that way, so you can read a jump from far above it. Each line
// is a ribbon laid on the real ground, drawn right after the ground and blended into it, like the tracks (view/tracks.js).

import * as THREE from 'three/webgpu';
import { attribute, color } from 'three/tsl';
import * as W from '../../sim/world.js';

const STEP = 0.3; // meters between two points of a ribbon
const OVER = 0.012; // meters over the snow

/** All lines of the map as one mesh, or null. */
export function makeDye(paint) {
  const places = [];
  const ways = [];
  const strong = [];
  const index = [];
  const g = W.makeSample();
  /** One piece of ribbon from one pair of corners to another. */
  const lay = (a, b, much = 1) => {
    if (a === b) return;
    const c = places.length / 3;
    for (const p of [...a, ...b]) {
      places.push(p[0], p[1], p[2]);
      ways.push(p[3] * 127, p[4] * 127, p[5] * 127, 0);
      strong.push(much);
    }
    index.push(c, c + 1, c + 2, c + 2, c + 1, c + 3);
  };
  for (const line of paint) {
    const { points, wide = 0.12 } = line;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1];
      const [bx, bz] = points[i];
      const long = Math.hypot(bx - ax, bz - az);
      if (long < 1e-6) continue;
      const sx = (-(bz - az) / long) * (wide / 2);
      const sz = ((bx - ax) / long) * (wide / 2);
      const n = Math.max(1, Math.ceil(long / STEP));
      const rows = [];
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n;
        const z = az + ((bz - az) * k) / n;
        rows.push([-1, 1].map((side) => {
          W.sample(x + sx * side, z + sz * side, g);
          return [x + sx * side, g.y + OVER, z + sz * side, g.nx, g.ny, g.nz];
        }));
      }
      // Only as many as the ground is uneven. And never down a wall: where the ground is cut, the ribbon is too.
      const level = (p, q, r, k) => Math.abs(p[1] + (r[1] - p[1]) * k - q[1]) < 0.004;
      const torn = (a, c) => Math.max(a[0][1], a[1][1], c[0][1], c[1][1]) - Math.min(a[0][1], a[1][1], c[0][1], c[1][1]) > wide + STEP * 1.6;
      let from = 0;
      for (let k = 1; k <= n; k++) {
        if (torn(rows[k - 1], rows[k])) {
          lay(rows[from], rows[k - 1], line.strong);
          from = k;
          continue;
        }
        if (k < n && !torn(rows[k], rows[k + 1])) {
          let flat = true;
          for (let q = from + 1; q <= k && flat; q++) for (const c of [0, 1]) flat &&= level(rows[from][c], rows[q][c], rows[k + 1][c], (q - from) / (k + 1 - from));
          if (flat) continue;
        }
        lay(rows[from], rows[k], line.strong);
        from = k;
      }
    }
  }
  if (!index.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(ways, Math.round), 4, true));
  geometry.setAttribute('strong', new THREE.Float32BufferAttribute(strong, 1));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();

  const look = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, depthWrite: false, side: THREE.DoubleSide });
  look.colorNode = color(0x4a5561);
  look.opacityNode = attribute('strong', 'float').mul(0.92);
  // Blended, but in the queue of solid things, so it never ends up on top of a ski.
  look.transparent = false;
  look.blending = THREE.CustomBlending;
  look.blendSrc = THREE.SrcAlphaFactor;
  look.blendDst = THREE.OneMinusSrcAlphaFactor;
  look.blendSrcAlpha = THREE.ZeroFactor;
  look.blendDstAlpha = THREE.OneFactor;
  look.polygonOffset = true;
  look.polygonOffsetFactor = -2;
  look.polygonOffsetUnits = -8;
  const mesh = new THREE.Mesh(geometry, look);
  mesh.name = 'dye';
  mesh.receiveShadow = true;
  mesh.renderOrder = -1.5; // after the ground, before the tracks
  return mesh;
}
