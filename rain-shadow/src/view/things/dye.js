// Lines of dye on the snow. Shapers mark lips and knuckles that way, so you can read a jump from far above it. Each line
// is a ribbon laid on the real ground, drawn right after the ground and blended into it, like the tracks (view/tracks.js).

import * as THREE from 'three/webgpu';
import { attribute } from 'three/tsl';
import * as Pour from '../../sim/pour.js';
import * as W from '../../sim/world.js';
import { dyeLook } from '../real/snow.js';

const STEP = 0.3; // meters between two points of a ribbon
const OVER = 0.012; // meters over the snow
const THICK = 9; // meters of snow toward the sun: no light comes through

/** Pour's take-off is marked along both sides as well. And behind its lip there is only air, so the sun shines through the edge. */
const LIP = -Pour.LIP.s;
const sides = [-1, 1].map((side) => ({
  points: [6, 4.5, 3, 1.5, 0.03].map((d) => [LIP + d, side * (Pour.jumpHalf(Pour.LIP.s - d).half - 0.14)]), wide: 0.2, strong: 0.8,
}));
const atLip = ({ points: [[x, z]] }) => x > LIP && x < LIP + 0.5 && Math.abs(z) < 4;

/** All lines of the map as one mesh, or null. */
export function makeDye(paint) {
  const places = [];
  const ways = [];
  const spray = []; // across the line, meters along it, how much dye, how thick the snow is toward the sun
  const index = [];
  const g = W.makeSample();
  /** One piece of ribbon from one pair of corners to another. */
  const lay = (a, b, much, open) => {
    if (a === b) return;
    const c = places.length / 3;
    for (const p of [...a, ...b]) {
      places.push(p[0], p[1], p[2]);
      ways.push(p[3] * 127, p[4] * 127, p[5] * 127, 0);
      spray.push(p[6], p[7], much, open === null ? THICK : Math.max(0, p[0] - open));
    }
    index.push(c, c + 1, c + 2, c + 2, c + 1, c + 3);
  };
  for (const line of [...paint, ...sides]) {
    const { points, wide = 0.12 } = line;
    const open = atLip(line) ? LIP : null; // where the air begins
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
          return [x + sx * side, g.y + OVER, z + sz * side, g.nx, g.ny, g.nz, side, (long * k) / n];
        }));
      }
      // Only as many as the ground is uneven. And never down a wall: where the ground is cut, the ribbon is too.
      const level = (p, q, r, k) => Math.abs(p[1] + (r[1] - p[1]) * k - q[1]) < 0.004;
      const torn = (a, c) => Math.max(a[0][1], a[1][1], c[0][1], c[1][1]) - Math.min(a[0][1], a[1][1], c[0][1], c[1][1]) > wide + STEP * 1.6;
      let from = 0;
      for (let k = 1; k <= n; k++) {
        if (torn(rows[k - 1], rows[k])) {
          lay(rows[from], rows[k - 1], line.strong ?? 1, open);
          from = k;
          continue;
        }
        if (k < n && !torn(rows[k], rows[k + 1])) {
          let flat = true;
          for (let q = from + 1; q <= k && flat; q++) for (const c of [0, 1]) flat &&= level(rows[from][c], rows[q][c], rows[k + 1][c], (q - from) / (k + 1 - from));
          if (flat) continue;
        }
        lay(rows[from], rows[k], line.strong ?? 1, open);
        from = k;
      }
    }
  }
  if (!index.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(ways, Math.round), 4, true));
  geometry.setAttribute('spray', new THREE.Float32BufferAttribute(spray, 4));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();

  const look = dyeLook(attribute('spray', 'vec4'));
  look.depthWrite = false;
  look.side = THREE.DoubleSide;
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
