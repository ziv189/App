// A small piece of cloth with one edge tied to a pole. It is a net of points that fall, get pushed by the wind and keep
// their distance from each other, which is all that real cloth does too. 10 by 6 squares are enough for a flag, and cost
// the processor a tenth of a millisecond.

import * as THREE from 'three/webgpu';
import { Fn, cameraViewMatrix, float, normalView, positionWorld, saturate, uv, vec3, vec4 } from 'three/tsl';
import { SUN, TO_SUN, reaches } from './light.js';
import { sheetOf, surface } from './things-look.js';

const ACROSS = 10;
const DOWN = 6;
const STEP = 1 / 120; // seconds
const MOST = 5; // steps in one picture
const HEAVY = 0.19; // kilograms for a square meter
const AIR = 0.5 * 1.15; // half of how heavy air is
const ROUNDS = 7; // how often the distances are put right in every step
const WEAVE = 0.24; // meters that the sheet of woven cloth covers here: fine threads

export class Cloth {
  /** `long` meters away from the pole and `deep` along it. `tip` is how much of that is left at the free end. */
  constructor({ long, deep, tip = 1 }) {
    const n = (ACROSS + 1) * (DOWN + 1);
    Object.assign(this, { long, deep, tip, n, left: 0, beat: 0 });
    this.p = new Float32Array(n * 3); // where each point is, measured from the foot of the pole
    this.q = new Float32Array(n * 3); // and where it was a step ago
    this.push = new Float32Array(n * 3);
    const at = (i, j) => j * (ACROSS + 1) + i;
    const rest = (i, j) => [(i / ACROSS) * long, (0.5 - j / DOWN) * deep * (1 + (tip - 1) * (i / ACROSS))];
    const ties = []; // pairs of points
    const gaps = []; // how far apart they belong, and how firmly
    const tie = (i, j, k, l, firm) => {
      if (k > ACROSS || l > DOWN || l < 0) return;
      const [a, b] = [rest(i, j), rest(k, l)];
      ties.push(at(i, j), at(k, l));
      gaps.push(Math.hypot(a[0] - b[0], a[1] - b[1]), firm);
    };
    for (let j = 0; j <= DOWN; j++) {
      for (let i = 0; i <= ACROSS; i++) {
        tie(i, j, i + 1, j, 1);
        tie(i, j, i, j + 1, 1);
        tie(i, j, i + 1, j + 1, 0.35); // cloth gives a little across its threads
        tie(i, j, i + 1, j - 1, 0.35);
        tie(i, j, i + 2, j, 0.06); // and it does not like to fold sharply
        tie(i, j, i, j + 2, 0.06);
      }
    }
    this.ties = Uint16Array.from(ties);
    this.gaps = Float32Array.from(gaps);

    const g = (this.geometry = new THREE.BufferGeometry());
    const spots = new Float32Array(n * 2);
    const index = [];
    for (let j = 0; j <= DOWN; j++) {
      for (let i = 0; i <= ACROSS; i++) {
        const [a, b] = rest(i, j);
        spots.set([a, -b], at(i, j) * 2);
        if (i && j) index.push(at(i - 1, j - 1), at(i - 1, j), at(i, j - 1), at(i, j - 1), at(i - 1, j), at(i, j));
      }
    }
    this.place = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.way = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.place.usage = this.way.usage = THREE.DynamicDrawUsage;
    g.setAttribute('position', this.place);
    g.setAttribute('normal', this.way);
    g.setAttribute('uv', new THREE.BufferAttribute(spots, 2));
    g.setIndex(index);
    this.hang(0, 1, 0, 1, 0);
    this.write(1);
  }

  /** Lets it start anew at the pole whose way up is (ux, uy, uz), `high` meters up it, blown out toward (x, z). */
  hang(ux, uy, uz, x, z, high = 1) {
    const { p, q, long, deep, tip } = this;
    for (let j = 0, k = 0; j <= DOWN; j++) {
      for (let i = 0; i <= ACROSS; i++, k += 3) {
        const a = i / ACROSS;
        const h = high + (0.5 - j / DOWN) * deep * (1 + (tip - 1) * a);
        q[k] = p[k] = ux * h + x * a * long * 0.97;
        q[k + 1] = p[k + 1] = uy * h - a * a * long * 0.3;
        q[k + 2] = p[k + 2] = uz * h + z * a * long * 0.97;
      }
    }
  }

  /** `dt` seconds go by. Its edge is tied to the pole, and the air moves with (x, y, z) m/s. */
  blow(dt, ux, uy, uz, high, x, y, z) {
    this.left = Math.min(this.left + dt, STEP * MOST);
    const fast = Math.hypot(x, z);
    for (; this.left >= STEP; this.left -= STEP) {
      // Behind the pole the air rolls off to one side and the other. That is why flags flap.
      this.beat += STEP * (4 + 9 * fast);
      this.step(ux, uy, uz, high, x, y, z, fast);
    }
  }

  step(ux, uy, uz, high, wx, wy, wz, fast) {
    const { p, q, push, ties, gaps, n, deep, beat } = this;
    push.fill(0);
    const side = fast > 0.01 ? 1 / fast : 0;
    const cell = (this.long / ACROSS) * (deep / DOWN);
    const much = AIR / (4 * HEAVY * cell);
    for (let j = 0; j < DOWN; j++) {
      for (let i = 0; i < ACROSS; i++) {
        const a = (j * (ACROSS + 1) + i) * 3;
        const b = a + 3;
        const c = a + (ACROSS + 1) * 3;
        const d = c + 3;
        const ex = p[d] - p[a];
        const ey = p[d + 1] - p[a + 1];
        const ez = p[d + 2] - p[a + 2];
        const fx = p[b] - p[c];
        const fy = p[b + 1] - p[c + 1];
        const fz = p[b + 2] - p[c + 2];
        let nx = ey * fz - ez * fy;
        let ny = ez * fx - ex * fz;
        let nz = ex * fy - ey * fx;
        const l = Math.hypot(nx, ny, nz) || 1e-9;
        nx /= l;
        ny /= l;
        nz /= l;
        const roll = Math.sin(beat - i * 0.95 + j * 0.25) * (0.16 + 0.5 * (i / ACROSS)) * fast + Math.sin(beat * 0.37 - i * 0.4) * 0.2 * fast;
        const vx = wx - wz * side * roll - (p[a] + p[d] - q[a] - q[d]) / (2 * STEP);
        const vy = wy - (p[a + 1] + p[d + 1] - q[a + 1] - q[d + 1]) / (2 * STEP);
        const vz = wz + wx * side * roll - (p[a + 2] + p[d + 2] - q[a + 2] - q[d + 2]) / (2 * STEP);
        const on = vx * nx + vy * ny + vz * nz; // how fast the air comes at it from in front
        const k = 1.2 * Math.abs(on) * on;
        const along = 0.07 * Math.hypot(vx, vy, vz); // and it drags a little along its threads
        const area = (l / 2) * much;
        const px = (k * nx + along * (vx - on * nx)) * area;
        const py = (k * ny + along * (vy - on * ny)) * area;
        const pz = (k * nz + along * (vz - on * nz)) * area;
        for (let o = 0; o < 4; o++) {
          const at = o === 0 ? a : o === 1 ? b : o === 2 ? c : d;
          push[at] += px;
          push[at + 1] += py;
          push[at + 2] += pz;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      if (i % (ACROSS + 1) === 0) {
        // Sewn around the pole.
        const h = high + (0.5 - i / (ACROSS + 1) / DOWN) * deep;
        q[k] = p[k] = ux * h;
        q[k + 1] = p[k + 1] = uy * h;
        q[k + 2] = p[k + 2] = uz * h;
        continue;
      }
      for (let c = 0; c < 3; c++) {
        const now = p[k + c];
        const force = Math.max(-400, Math.min(400, push[k + c])) - (c === 1 ? 9.81 : 0);
        p[k + c] = now + (now - q[k + c]) * 0.992 + force * STEP * STEP;
        q[k + c] = now;
      }
    }
    for (let round = 0; round < ROUNDS; round++) {
      for (let t = 0; t < ties.length; t += 2) {
        const i = ties[t];
        const j = ties[t + 1];
        const a = i * 3;
        const b = j * 3;
        const dx = p[b] - p[a];
        const dy = p[b + 1] - p[a + 1];
        const dz = p[b + 2] - p[a + 2];
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
        const off = ((l - gaps[t]) / l) * gaps[t + 1];
        // What is sewn to the pole does not move, so the other one goes all the way.
        const mine = i % (ACROSS + 1) === 0 ? 0 : j % (ACROSS + 1) === 0 ? 1 : 0.5;
        const theirs = j % (ACROSS + 1) === 0 ? 0 : 1 - mine;
        p[a] += dx * off * mine;
        p[a + 1] += dy * off * mine;
        p[a + 2] += dz * off * mine;
        p[b] -= dx * off * theirs;
        p[b + 1] -= dy * off * theirs;
        p[b + 2] -= dz * off * theirs;
      }
    }
  }

  /** Hands the points and the ways they face to the graphics chip. */
  write(size) {
    const { p, n } = this;
    const place = this.place.array;
    const way = this.way.array;
    const wide = ACROSS + 1;
    for (let k = 0; k < n; k++) {
      const i = k % wide;
      const j = (k - i) / wide;
      const a = (i > 0 ? k - 1 : k) * 3;
      const b = (i < ACROSS ? k + 1 : k) * 3;
      const c = (j > 0 ? k - wide : k) * 3;
      const d = (j < DOWN ? k + wide : k) * 3;
      const ex = p[b] - p[a];
      const ey = p[b + 1] - p[a + 1];
      const ez = p[b + 2] - p[a + 2];
      const fx = p[c] - p[d];
      const fy = p[c + 1] - p[d + 1];
      const fz = p[c + 2] - p[d + 2];
      const nx = ey * fz - ez * fy;
      const ny = ez * fx - ex * fz;
      const nz = ex * fy - ey * fx;
      const l = Math.hypot(nx, ny, nz) || 1;
      way[k * 3] = nx / l;
      way[k * 3 + 1] = ny / l;
      way[k * 3 + 2] = nz / l;
      for (let q = 0; q < 3; q++) place[k * 3 + q] = p[k * 3 + q] * size;
    }
    this.place.needsUpdate = this.way.needsUpdate = true;
  }
}

/** What cloth looks like: threads, a hem, and when the sun stands behind it, it shines through. `tint` is a color that can change. */
export function clothLook(tint) {
  const look = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const s = surface({
    at: uv().div(WEAVE),
    what: vec4(float(sheetOf.weave).div(255), 0, 0, 0),
    paint: vec4(tint.sqrt(), 1),
  });
  look.colorNode = s.color;
  look.normalNode = s.normal;
  look.roughnessNode = float(0.95);
  look.emissiveNode = Fn(() => {
    const sun = cameraViewMatrix.transformDirection(vec3(TO_SUN.x, TO_SUN.y, TO_SUN.z));
    const behind = saturate(normalView.dot(sun).negate());
    const through = s.color.mul(s.color.add(0.25)); // light that went through cloth has more of its color
    return through.mul(vec3(...SUN)).mul(behind).mul(reaches(positionWorld).x).mul(0.45 / Math.PI);
  })();
  return look;
}
