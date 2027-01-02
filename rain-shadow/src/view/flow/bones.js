// The cage of ribs with the heart in it, as real bones in space: tubes along curves, so that it turns and comes nearer like a
// thing and not like a drawing. Only numbers in here. What it looks like is in heart.js.
//
// About one unit is the width of a chest. x to the right, y up, z toward whoever looks.

import * as THREE from 'three/webgpu';

const ROUND = 9; // corners around a bone
const DEG = Math.PI / 180;
const mix = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);

/** Everything ends up in one list of triangles. `kind`: 1 bone, 0 skin. `strong`: how bright it is. */
function makeList() {
  const place = [];
  const normal = [];
  const look = [];
  const index = [];
  const t = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  const up = new THREE.Vector3();

  /** A tube through these points. `thick(k)` is how thick it is at k, 0 to 1, across and in depth. */
  function tube(points, thick, strong, { kind = 1, steps = 40, closed = false, round = ROUND } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
    const first = place.length / 3;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const p = curve.getPoint(k);
      curve.getTangent(k, t);
      // Across is always as level as it can be, so that a flat bone stays flat.
      up.set(0, 0, 1);
      if (Math.abs(t.z) > 0.9) up.set(0, 1, 0);
      b.crossVectors(t, up).normalize();
      n.crossVectors(b, t).normalize();
      const [w, d] = [].concat(thick(k));
      const deep = d ?? w;
      for (let j = 0; j < round; j++) {
        const a = (j / round) * 2 * Math.PI;
        const c = Math.cos(a);
        const s = Math.sin(a);
        place.push(p.x + b.x * c * w + n.x * s * deep, p.y + b.y * c * w + n.y * s * deep, p.z + b.z * c * w + n.z * s * deep);
        const q = new THREE.Vector3().addScaledVector(b, c / w).addScaledVector(n, s / deep).normalize();
        normal.push(q.x, q.y, q.z);
        look.push(strong, kind);
        if (i === steps) continue;
        const o = first + i * round + j;
        const e = first + i * round + ((j + 1) % round);
        index.push(o, e, o + round, e, e + round, o + round);
      }
    }
  }
  return { place, normal, look, index, tube };
}

const WIDTH = [0.19, 0.28, 0.345, 0.395, 0.43, 0.455, 0.47, 0.475, 0.47, 0.45, 0.42, 0.37];
const SPINE = -0.2; // how far back it is
const STEP = 0.079;
const TOP = 0.5;
/** One rib: out of the spine, round the side, and down to the breast bone in front. */
function rib(i, side) {
  const w = WIDTH[i];
  const deep = 0.1 + w * 0.42;
  const back = TOP - i * STEP;
  const drop = 0.1 + 0.014 * i;
  const last = i < 5 ? 158 : i < 7 ? 150 : i < 10 ? 136 : i === 10 ? 104 : 84;
  const out = [];
  for (let a = 8; a <= last; a += 10) {
    const s = Math.sin(a * DEG);
    const k = a / 158;
    out.push([side * (0.022 + (w - 0.022) * s ** 0.8), back + 0.02 * Math.sin(k * Math.PI) - drop * ease(Math.min(1, k * 1.08)), -Math.cos(a * DEG) * deep + 0.02]);
  }
  if (i < 10) {
    // The last piece is gristle. The lower ones turn up again and lean on the one above.
    const joins = i < 7 ? 0.335 - i * 0.056 : -0.055 - (i - 7) * 0.07;
    const x = i < 7 ? 0.034 : 0.07 + (i - 7) * 0.07;
    const from = out.at(-1);
    out.push([mix(from[0], side * x, 0.5), mix(from[1], joins, i < 4 ? 0.5 : 0.28), from[2] + 0.015], [side * x, joins, from[2] + 0.02]);
  }
  return out;
}

export function makeBones() {
  const l = makeList();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) l.tube(rib(i, side), (k) => [0.0125 + 0.003 * Math.sin(k * 5), 0.007], 1, { steps: 56 });
    l.tube([[side * 0.03, 0.375, 0.17], [side * 0.14, 0.4, 0.19], [side * 0.27, 0.455, 0.12], [side * 0.43, 0.49, 0.0]], (k) => 0.014 + 0.007 * (2 * k - 1) ** 2, 1, { steps: 30 }); // collar bone
    // Shoulder blade: its edge, the ridge across it, and the arm in its socket.
    l.tube([[side * 0.25, 0.44, -0.27], [side * 0.43, 0.43, -0.16], [side * 0.45, 0.33, -0.16], [side * 0.34, -0.02, -0.27], [side * 0.27, 0.2, -0.3]], () => [0.011, 0.007], 0.6, { steps: 60, closed: true });
    l.tube([[side * 0.26, 0.3, -0.31], [side * 0.38, 0.4, -0.25], [side * 0.47, 0.49, -0.08]], () => 0.01, 0.6, { steps: 20 });
    l.tube([[side * 0.47, 0.44, -0.08], [side * 0.5, 0.41, -0.07], [side * 0.53, 0.3, -0.07], [side * 0.58, -0.1, -0.05], [side * 0.62, -0.62, 0]], (k) => 0.026 + 0.018 * Math.exp(-(((k - 0.1) / 0.1) ** 2)), 0.8, { steps: 40 });
    // The skin of the arm.
    l.tube([[side * 0.4, 0.56, -0.05], [side * 0.55, 0.47, -0.05], [side * 0.6, 0.28, -0.05], [side * 0.655, -0.1, -0.03], [side * 0.7, -0.75, 0]], (k) => 0.085 + 0.02 * Math.sin(k * 3), 0.55, { kind: 0, steps: 40, round: 28 });
  }
  // The back: a bone, a disc, a bone, with a spur to each side.
  for (let i = -2; i < 15; i++) {
    const y = TOP - i * STEP - 0.01;
    const w = 0.03 + 0.0011 * i;
    l.tube([[0, y + 0.03, SPINE], [0, y + 0.02, SPINE], [0, y - 0.02, SPINE], [0, y - 0.03, SPINE]], (k) => w * (0.84 + 0.55 * (2 * k - 1) ** 2), 0.8, { steps: 8, round: 14 });
    for (const side of [-1, 1]) l.tube([[side * 0.015, y, SPINE - 0.03], [side * 0.05, y + 0.006, SPINE - 0.05], [side * 0.072, y + 0.012, SPINE - 0.055]], (k) => 0.011 + 0.004 * k, 0.6, { steps: 6 });
    l.tube([[0, y, SPINE - 0.04], [0, y - 0.02, SPINE - 0.085], [0, y - 0.045, SPINE - 0.1]], () => [0.007, 0.012], 0.45, { steps: 6 });
  }
  // Breast bone: wide at the top, then a long flat blade.
  l.tube([[0, 0.4, 0.15], [0, 0.36, 0.17], [0, 0.31, 0.19], [0, 0.15, 0.23], [0, 0.0, 0.245], [0, -0.08, 0.24]], (k) => [k < 0.24 ? 0.047 - 0.07 * k : 0.029 + 0.012 * Math.sin((k - 0.24) * 4) - 0.03 * Math.max(0, k - 0.8) * 3, 0.011], 0.9, { steps: 44, round: 12 });
  // The skin of the trunk and the neck.
  l.tube([[0, -0.95, 0], [0, -0.5, 0], [0, -0.1, 0.01], [0, 0.2, 0.0], [0, 0.42, -0.02], [0, 0.55, -0.04], [0, 0.66, -0.04], [0, 0.9, -0.03]],
    (k) => { const w = k < 0.55 ? mix(0.46, 0.545, ease(k / 0.55)) : mix(0.545, 0.13, ease(Math.min(1, (k - 0.55) / 0.27))); return [w, 0.15 + w * 0.3]; }, 0.5, { kind: 0, steps: 60, round: 64 });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(l.place), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(l.normal), 3));
  g.setAttribute('look', new THREE.BufferAttribute(new Float32Array(l.look), 2));
  g.setIndex(l.index);
  return g;
}

const LONG = 60;
const WIDE = 64;
/** The skin of the heart, around (0, 0, 0): broad on top, its point down to the right. `t` goes from the top to the point, `a` around. */
function skin(t, a, out = 1) {
  const c = Math.cos(Math.PI * t);
  const w = 0.158 * Math.sin(Math.PI * t) ** 0.82 * (1 + 0.3 * c - 0.1 * c * c) * out;
  const side = Math.sin(a);
  const x = side * w * (1 + 0.1 * side * Math.sin(Math.PI * Math.min(1, t * 1.25))) + 0.03 * (t - 0.4) ** 2;
  const y = 0.262 * c + 0.02 * side * Math.sin(Math.PI * t);
  const z = Math.cos(a) * w * 0.8;
  return [x * 0.95 - y * 0.32, y * 0.95 + x * 0.32, z];
}

/** The heart, the big pipes on top of it, and the small ones that lie on it. */
export function makeHeart() {
  const l = makeList();
  for (let i = 0; i <= LONG; i++) {
    for (let j = 0; j < WIDE; j++) {
      l.place.push(...skin(i / LONG, (j / WIDE) * 2 * Math.PI));
      l.look.push(1, 1);
      if (i === LONG) continue;
      const o = i * WIDE + j;
      const e = i * WIDE + ((j + 1) % WIDE);
      l.index.push(o, o + WIDE, e, e, o + WIDE, e + WIDE);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(l.place), 3));
  g.setIndex(l.index);
  g.computeVertexNormals();
  l.normal.push(...g.attributes.normal.array);
  const pipe = (points, thick, strong = 0.9, steps = 30, round = 16) => l.tube(points, thick, strong, { steps, round });
  pipe([[-0.07, 0.215, 0.0], [-0.085, 0.28, 0.02], [-0.045, 0.36, 0.0], [0.03, 0.365, -0.07], [0.055, 0.28, -0.13], [0.05, 0.15, -0.16]], (k) => 0.036 - 0.008 * k); // over the top and down behind
  pipe([[-0.01, 0.2, 0.06], [0.0, 0.265, 0.05], [0.05, 0.305, 0.0], [0.13, 0.3, -0.06]], (k) => 0.03 - 0.006 * k);
  pipe([[-0.15, 0.13, -0.02], [-0.155, 0.24, -0.02], [-0.15, 0.36, -0.03], [-0.12, 0.47, -0.04]], () => 0.023);
  for (const way of [[[0.12, 0.25], [0.28, 0.5], [0.5, 0.62], [0.72, 0.55], [0.9, 0.2]], [[0.14, -0.35], [0.3, -0.75], [0.5, -0.95], [0.68, -0.8]], [[0.28, 0.5], [0.42, 0.95], [0.58, 1.15]], [[0.5, 0.62], [0.62, 0.15], [0.78, -0.1]], [[0.3, -0.75], [0.46, -0.4], [0.62, -0.35]]]) {
    pipe(way.map(([t, a]) => skin(t, a, 1.02)), (k) => 0.0075 - 0.004 * k, 0.6, 26, 8);
  }
  const all = new THREE.BufferGeometry();
  all.setAttribute('position', new THREE.BufferAttribute(new Float32Array(l.place), 3));
  all.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(l.normal), 3));
  all.setAttribute('look', new THREE.BufferAttribute(new Float32Array(l.look), 2));
  all.setIndex(l.index);
  return all;
}
