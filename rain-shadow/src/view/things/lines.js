// Cables, wires, ropes: too thin for triangles. Each is a ribbon that always shows you its flat side. Further away than
// a wire is wide it would flicker, so it never gets thinner than a pixel there. It fades instead.

import * as THREE from 'three/webgpu';
import {
  attribute, cameraPosition, cameraProjectionMatrix, clamp, cross, float, length, max, normalize, positionGeometry, screenSize,
  varying,
} from 'three/tsl';
import { TONES } from './pile.js';

const WIDEST = 0.255; // meters: the width travels as one byte

export class Lines {
  places = [];
  ways = [];
  shades = [];

  /** Through these points, `thick` meters wide. `sag` lets it hang: how deep for every meter of a free stretch, squared. */
  add(points, thick = 0.03, tone = 'steel', sag = 0) {
    const c = new THREE.Color(TONES[tone] ?? TONES.steel);
    const shade = [Math.sqrt(c.r) * 255, Math.sqrt(c.g) * 255, Math.sqrt(c.b) * 255, (Math.min(thick, WIDEST) / WIDEST) * 255];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (long < 1e-6) continue;
      const deep = sag * long * long;
      const n = deep > 0.02 ? Math.min(12, Math.max(2, Math.round(long / 9))) : 1;
      const at = (k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - deep * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k];
      for (let k = 1; k <= n; k++) this.piece(at((k - 1) / n), at(k / n), shade);
    }
  }

  piece(a, b, shade) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    for (const p of [a, b]) {
      for (const side of [-1, 1]) {
        this.places.push(...p);
        this.ways.push(((b[0] - a[0]) / l) * 127, ((b[1] - a[1]) / l) * 127, ((b[2] - a[2]) / l) * 127, side * 127);
        this.shades.push(...shade);
      }
    }
  }

  mesh() {
    const n = this.places.length / 3;
    if (!n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.places, 3));
    g.setAttribute('way', new THREE.BufferAttribute(Int8Array.from(this.ways, Math.round), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(this.shades, Math.round), 4, true));
    const index = [];
    for (let i = 0; i < n; i += 4) index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
    g.setIndex(index);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, look());
    mesh.name = 'lines';
    return mesh;
  }
}

function look() {
  const way = attribute('way', 'vec4');
  const shade = attribute('color', 'vec4');
  const thick = shade.w.mul(WIDEST);
  const toEye = cameraPosition.sub(positionGeometry);
  const pixel = length(toEye).mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y));
  const wide = max(thick, pixel.mul(1.25));
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  material.positionNode = positionGeometry.add(normalize(cross(way.xyz, toEye)).mul(way.w.sign()).mul(wide.mul(0.5)));
  material.colorNode = shade.xyz.mul(shade.xyz).mul(1.6); // half of the sky, no matter which way it runs
  material.opacityNode = varying(clamp(thick.div(wide), float(0), float(1)).pow(0.55));
  return material;
}
