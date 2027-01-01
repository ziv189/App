// The ground you see. Every vertex comes from the same height function the skis ride on (p.20),
// with points packed tightly where the shape bends and loosely where it doesn't.

import * as THREE from 'three/webgpu';
import {
  Fn, abs, cameraPosition, clamp, color, dFdx, dFdy, float, fract, length, max, mix, positionWorld,
  saturate, sin, smoothstep, vec2,
} from 'three/tsl';
import * as W from '../sim/world.js';
import * as Pour from '../sim/pour.js';
import * as Dune from '../sim/shortshift.js';
import { sinks } from './slump.js';

export function makeGround(scene) {
  const snow = new THREE.MeshLambertNodeMaterial();
  snow.colorNode = snowLook();
  const sand = new THREE.MeshLambertNodeMaterial();
  sand.colorNode = sandLook();
  sinks(sand, true);

  const group = new THREE.Group();
  group.name = 'ground';
  const snowSide = new THREE.Group();
  const sandSide = new THREE.Group();
  for (const geometry of pourPieces()) add(snowSide, geometry, snow);
  for (const geometry of dunePieces()) add(sandSide, geometry, sand);
  group.add(snowSide, sandSide);
  scene.add(group);
  return { group, snowSide, sandSide };
}

function add(group, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = -2; // tracks go straight on top, before anything else
  group.add(mesh);
}

// ------------------------------------------------------------------------------------- looks

/** Lines that never get thinner than a pixel. They fade instead, so nothing sparkles far away. */
const lines = /*@__PURE__*/ Fn(
  ([at, width]) => {
    const spread = max(length(vec2(dFdx(at), dFdy(at))), float(1e-6)).toVar();
    const drawn = clamp(width, spread, float(0.5)).toVar();
    const soft = spread.mul(1.5).toVar();
    const saw = fract(at).mul(2).sub(1).abs().oneMinus();
    const line = smoothstep(drawn.add(soft), drawn.sub(soft), saw).mul(saturate(width.div(drawn)));
    return mix(line, width, saturate(spread.mul(2).sub(1)));
  },
  { at: 'float', width: 'float', return: 'float' },
);

function snowLook() {
  const p = positionWorld;
  const far = p.distance(cameraPosition);
  const z = p.z.add(2.5); // no line straight down the middle of the picture
  const fine = max(lines(p.x, float(0.03)), lines(z, float(0.03))).mul(smoothstep(42, 12, far)).mul(0.45);
  const wide = max(lines(p.x.div(5), float(0.016)), lines(z.div(5), float(0.016))).mul(smoothstep(260, 80, far)).mul(0.8);
  let look = mix(color(0xb4bac1), color(0x6c7681), max(fine, wide));
  // Shapers paint the lip and the knuckle so you can see them from the top. So do we.
  const inside = smoothstep(5.2, 5.0, abs(p.z));
  const lip = smoothstep(0.3, 0.24, abs(p.x.sub(W.POUR.lipX + 0.28))).mul(smoothstep(3.3, 3.2, abs(p.z)));
  const knuckle = smoothstep(0.2, 0.14, abs(p.x.sub(W.POUR.knuckleX))).mul(inside);
  // Two thinner ones on the way in, 0.6 seconds apart, where the ramp presses on your legs. With the
  // lip that makes three beats, and the third is where you let go. Your eyes get the rhythm too.
  const beat = (x) => smoothstep(0.17, 0.12, abs(p.x.sub(x))).mul(smoothstep(2.3, 2.2, abs(p.z)));
  const beats = max(beat(W.POUR.lipX + 8.4), beat(W.POUR.lipX + 17.6)).mul(0.6);
  look = mix(look, color(0x4a5561), max(max(lip, beats), knuckle.mul(0.8)));
  return look;
}

function sandLook() {
  const p = positionWorld;
  const far = p.distance(cameraPosition);
  // Wind ripples run across the wind, and the wind here blows from the east.
  const wobble = sin(p.z.mul(0.55)).mul(0.5).add(sin(p.z.mul(1.7).add(p.x.mul(0.3))).mul(0.16));
  const ripple = lines(p.x.add(wobble).mul(2.1), float(0.16)).mul(smoothstep(46, 10, far)).mul(0.42);
  const wide = lines(p.y.add(1.1).div(2.5), float(0.03)).mul(smoothstep(320, 60, far)).mul(0.5);
  // The driest, finest sand sits right on the brink and catches the light. It is also the line you
  // time your pop by, like the dye on the lip of Pour. It curves with the crest.
  const across = p.z.sub(W.SHIFT.z);
  const past = p.x.sub(W.SHIFT.brinkX).add(across.mul(across).div(260));
  const crest = smoothstep(0.34, 0.12, abs(past.sub(0.1))).mul(smoothstep(24, 6, abs(across))).mul(0.75);
  return mix(mix(color(0x7d746b), color(0x4b443d), max(ripple, wide)), color(0xb9ae9f), crest);
}

// ------------------------------------------------------------------------------------ meshes

const _s = W.makeSample();

/**
 * A strip of ground between rows and columns of world positions.
 * `at(i, j, out)` fills x and z, plus nudge distances for reading the normal just beside an edge.
 */
function strip(rows, cols, at) {
  const count = rows * cols;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const o = { x: 0, z: 0, nx: 0, nz: 0, y: NaN };
  for (let i = 0, k = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++, k += 3) {
      o.nx = o.nz = 0;
      o.y = NaN;
      at(i, j, o);
      W.sample(o.x + o.nx, o.z + o.nz, _s);
      position[k] = o.x;
      position[k + 1] = Number.isNaN(o.y) ? W.height(o.x, o.z) : o.y;
      position[k + 2] = o.z;
      normal[k] = _s.nx;
      normal[k + 1] = _s.ny;
      normal[k + 2] = _s.nz;
    }
  }
  const index = new Uint32Array((rows - 1) * (cols - 1) * 6);
  for (let i = 0, k = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      index[k++] = a;
      index[k++] = b;
      index[k++] = c;
      index[k++] = b;
      index[k++] = d;
      index[k++] = c;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
}

function steps(list, from, to, size) {
  const n = Math.max(1, Math.round((to - from) / size));
  for (let i = 0; i < n; i++) list.push(from + ((to - from) * i) / n);
}

function pourPieces() {
  const lip = Pour.LIP.s;
  const rows = [-900, -500, -280, -160, -90, -60]; // behind Button Shack, in case you look back
  steps(rows, -40, Pour.GATE.s - 2, 0.8);
  steps(rows, Pour.GATE.s - 2, lip - 12, 0.5);
  steps(rows, lip - 12, lip, 0.2);
  rows.push(lip);
  const after = [lip + 1e-4];
  steps(after, lip + 0.2, lip + 30, 0.4);
  steps(after, lip + 30, lip + 80, 0.8);
  steps(after, lip + 80, Pour.RUN_END + 60, 2);
  after.push(Pour.RUN_END + 60);

  // Columns: across the top of the jump, down its cut walls, then out into the trees.
  const half = [];
  for (let i = 0; i <= 8; i++) half.push([i / 8, 0, 0]);
  half.push([1, 0, 1], [1, 0.33, 1], [1, 0.66, 1], [1, 1, 1], [1, 1, 2]);
  const cols = [];
  for (let i = half.length - 1; i > 0; i--) cols.push([-1, half[i]]);
  for (let i = 0; i < half.length; i++) cols.push([1, half[i]]);
  // The groomed part ends 15 m from the middle, 9.85 m from the foot of the jump, and banks up there.
  const wide = [5, 9.85, 10.35, 10.85, 11.35, 11.85, 13, 15, 17.5, 20.5, 24, 29, 36, 46, 62, 90, 130];

  const place = (list) => (i, j, o) => {
    const s = list[i];
    const n = wide.length;
    let t;
    let nudge = 0;
    const m = Pour.jumpHalf(s);
    const middle = Pour.center(s);
    // The jump gets wider on its way down, the groomed part doesn't: its edge has to fall on a row of points everywhere.
    const beyond = (w) => (w < 9.85 ? m.edge + ((Pour.GROOMED_HALF - m.edge) * w) / 9.85 : Pour.GROOMED_HALF + w - 9.85);
    if (j < n) t = -beyond(wide[n - 1 - j]);
    else if (j >= n + cols.length) t = beyond(wide[j - n - cols.length]);
    else {
      const [side, [across, down, face]] = cols[j - n];
      t = side * (m.half * across + m.wall * down);
      if (face === 1) nudge = side * m.wall * (0.5 - down) * 0.96; // read the wall's own slope
      else if (across === 1) nudge = side * (down ? 0.05 : -0.05);
    }
    o.x = -s;
    o.z = -(t + middle);
    o.nz = -nudge;
  };
  const all = cols.length + wide.length * 2;
  const pieces = [];
  const cut = (list) => {
    for (let a = 0; a < list.length - 1; a += 60) {
      const part = list.slice(a, a + 61);
      if (part.length > 1) pieces.push(strip(part.length, all, place(part)));
    }
  };
  cut(rows);
  cut(after);
  // The front of the lip, a clean vertical face.
  pieces.push(
    strip(2, 9, (i, j, o) => {
      const t = -3.2 + (6.4 * j) / 8;
      o.x = -(lip + (i ? 1e-4 : 0));
      o.z = -t;
      o.nx = -0.4;
    }),
  );
  return pieces;
}

function dunePieces() {
  const { x: X, z: Z } = W.SHIFT;
  const rows = [];
  steps(rows, -190, -110, 4);
  steps(rows, -110, -10, 1.4);
  steps(rows, -10, -1, 0.7);
  steps(rows, -1, 4, 0.25);
  const brink = Dune.BRINK.s;
  steps(rows, 4, brink - 5, 0.7);
  steps(rows, brink - 5, brink + 3, 0.16); // it bends most right here
  steps(rows, brink + 3, 32, 0.8);
  steps(rows, 32, 52, 0.4);
  steps(rows, 52, 90, 2.5);
  steps(rows, 90, 240, 10);
  rows.push(240);
  const out = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 8, 9, 10, 11, 11.6, 13, 16, 20, 25, 31, 38, 46, 55, 65, 76, 88, 100, 120, 150, 190, 240];
  const cols = [];
  for (let i = out.length - 1; i > 0; i--) cols.push(-out[i]);
  cols.push(...out);
  const pieces = [];
  for (let a = 0; a < rows.length - 1; a += 50) {
    const part = rows.slice(a, a + 51);
    if (part.length < 2) continue;
    pieces.push(
      strip(part.length, cols.length, (i, j, o) => {
        // Rows follow the curve of the crest, and bunch up so one of them always runs along the toe.
        // Never tighter than a hand's width: thinner slivers fall between the pixels far away.
        const t = cols[j];
        const toe = Math.max(14, Dune.toeAt(t));
        let s = part[i];
        if (s > 3) s = s < 45 ? 3 + ((s - 3) * (toe - 3)) / 42 : s - 45 + toe;
        o.x = X - (s + Math.min(40, (t * t) / 260));
        o.z = Z - t;
      }),
    );
  }
  // Salt flat to the horizon.
  const far = new THREE.RingGeometry(150, 3000, 48, 6).rotateX(-Math.PI / 2).translate(X, W.SHIFT.y - 0.03, Z);
  far.deleteAttribute('uv');
  pieces.push(far);
  return pieces;
}

