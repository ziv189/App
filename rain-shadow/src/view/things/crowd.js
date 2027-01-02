// The people at the Bake-Off: nearly six hundred of them on the stands, behind the boards along the run, in the judges' tower. They
// have eight simple bodies (art/crowd.py), and each gets colors, a size and a temper of its own. Everything they do
// comes from two numbers on the graphics chip: the clock, and how excited they are (sim/cheer.js).
//
// Everybody of one stand is one mesh, and there are three of each: one for close by, one for across the run, and one for far away.

import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, cameraViewMatrix, clamp, cos, float, floor, fract, max, mix, normalize, positionGeometry, select, sin, smoothstep, uniform, uniformArray, varying, vec2, vec3, vec4 } from 'three/tsl';
import { partsOf } from '../real/things-kit.js';
import { surface } from '../real/things-look.js';
import { stand } from './pile.js';
import { clock } from './stops.js';

const BODIES = 8;
const LEVELS = [[2, 22], [1, 100], [0, 1100]]; // how finely they are made, and up to how many meters away
const SHOULDER = { x: 0.205, y: 1.4 }; // art/crowd.py
const FULL = 8; // the way somebody faces, and eight times his number, share one value
/** What people wear. A kitchen full of old enamel, tomatoes and mustard, and a lot of dark things in between. */
const WEAR = [
  [0.30, 0.042, 0.030], [0.040, 0.085, 0.18], [0.50, 0.30, 0.055], [0.030, 0.034, 0.042], [0.055, 0.13, 0.095], [0.56, 0.20, 0.045], [0.10, 0.10, 0.115],
  [0.52, 0.46, 0.36], [0.16, 0.055, 0.085], [0.070, 0.17, 0.21], [0.24, 0.15, 0.085], [0.44, 0.10, 0.12], [0.026, 0.045, 0.085], [0.36, 0.38, 0.40], [0.12, 0.17, 0.075], [0.62, 0.52, 0.30],
];
const TROUSERS = [[0.022, 0.026, 0.036], [0.050, 0.058, 0.080], [0.085, 0.066, 0.048], [0.020, 0.020, 0.022], [0.030, 0.045, 0.060], [0.11, 0.11, 0.115]];

/** How excited they are, 0 to 1, and where the skier is. */
export const cheer = uniform(0.1);
const skier = uniform(new THREE.Vector3(0, -9999, 0));

/** The seats of a stand, in meters from the snow under its middle. The same numbers are in art/things_arena.py. */
const SLOPE = Math.tan((27 * Math.PI) / 180);
export const SEATS = { rows: 7, deep: 9 / 7, half: 12.1, aisle: 0.8, high: (i) => 3.4 - SLOPE * 4.5 + (9 / 7) * SLOPE * (i + 0.5) - 0.115 };

/** The same people every time. */
const makeDice = (n) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;

/**
 * People on a stand that stands at `o`: in clumps, most of them in the middle rows, and nobody where the stairs go up or
 * where the snow of the hill, `bare(x, z)`, lies over the planks.
 */
export function seat(o, n, seed, bare = () => -Infinity) {
  const dice = makeDice(seed);
  const list = [];
  const free = [];
  for (let i = 0; i < SEATS.rows; i++) {
    for (let t = -SEATS.half; t <= SEATS.half; t += 0.62) {
      if (Math.abs(t) < SEATS.aisle) continue;
      const clump = Math.sin(t * 0.9 + i * 1.7 + seed) + 0.7 * Math.sin(t * 0.37 - i * 0.6 + seed * 2.3);
      free.push({ i, t, want: clump * 0.5 + dice() * 1.3 - 0.11 * Math.abs(i - 2.6) - 0.022 * Math.abs(t) });
    }
  }
  free.sort((a, b) => b.want - a.want);
  for (const { i, t } of free) {
    if (list.length === n) break;
    const s = 4.5 - SEATS.deep * i - 0.34 - dice() * 0.22;
    const side = t + (dice() - 0.5) * 0.16;
    const [x, z] = [o.x + o.f[0] * s + o.r[0] * side, o.z + o.f[2] * s + o.r[2] * side];
    if (bare(x, z) > o.y + SEATS.high(i) - 0.1) continue;
    list.push({ x, y: o.y + SEATS.high(i), z, faces: Math.atan2(o.f[0], -o.f[2]) + (dice() - 0.5) * 0.7 - t * 0.02 });
  }
  return list;
}

/** `groups`: lists of people { x, y, z, faces in radians }. Answers null if their bodies did not come. */
export function makeCrowd(groups) {
  if (!partsOf('body02').length) return null;
  const group = new THREE.Group();
  group.name = 'crowd';
  const look = makeLook();
  let number = 1;
  const all = groups.map((people) => {
    const numbered = people.map((p) => ({ ...p, n: number++ }));
    const middle = new THREE.Vector3();
    for (const p of people) middle.add(p);
    middle.divideScalar(people.length);
    const reach = Math.max(...people.map((p) => Math.hypot(p.x - middle.x, p.z - middle.z))) + 3;
    const meshes = LEVELS.map(([fine]) => {
      const mesh = new THREE.Mesh(together(numbered, fine, middle, reach), look);
      mesh.name = `crowd ${fine}`;
      mesh.visible = false;
      group.add(mesh);
      return mesh;
    });
    return { middle, meshes };
  });
  return {
    group,
    count: number - 1,
    /** `at` is the camera, `p` the skier, or null if nobody looks over their shoulder. `plainer` leaves out the finest 1 or 2 of the three kinds. */
    update(at, p, level, plainer = 0) {
      cheer.value = level;
      if (p) skier.value.copy(p);
      for (let i = 0; i < all.length; i++) {
        const { middle, meshes } = all[i];
        const far = Math.hypot(middle.x - at.x, middle.z - at.z);
        let shown = false;
        for (let k = 0; k < LEVELS.length; k++) {
          meshes[k].visible = !shown && k >= plainer && far < LEVELS[k][1];
          shown ||= meshes[k].visible;
        }
      }
    },
  };
}

const COLORS = { o: 0, j: 1, t: 2, h: 3 };
const ARMS = { L: 1, R: 2 };

/** All of them as one list of triangles. */
function together(people, fine, middle, reach) {
  const bodies = people.map((p) => partsOf(`body${(p.n * 5 + (p.n >> 3)) % BODIES}${fine}`));
  const corners = bodies.reduce((a, parts) => a + parts.reduce((b, q) => b + q.place.length / 3, 0), 0);
  const faces = bodies.reduce((a, parts) => a + parts.reduce((b, q) => b + q.index.length, 0), 0);
  const place = new Float32Array(corners * 3);
  const way = new Int8Array(corners * 4);
  const spot = new Float32Array(corners * 2);
  const what = new Uint8Array(corners * 4);
  const shade = new Uint8Array(corners * 4);
  const who = new Float32Array(corners * 4);
  const index = corners > 65535 ? new Uint32Array(faces) : new Uint16Array(faces);
  let c = 0;
  let f = 0;
  people.forEach((p, k) => {
    const turn = ((p.faces % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    for (const q of bodies[k]) {
      const n = q.place.length / 3;
      const mark = COLORS[q.flag[0]] + 4 * (ARMS[q.flag[1]] ?? 0);
      place.set(q.place, c * 3);
      spot.set(q.spot, c * 2);
      shade.set(q.shade, c * 4);
      for (let i = 0; i < n; i++) {
        for (let e = 0; e < 3; e++) way[(c + i) * 4 + e] = q.way[i * 4 + e];
        what.set([q.sheet, q.more[i * 2] >> 8, q.more[i * 2 + 1] >> 8, mark], (c + i) * 4);
        who.set([p.x, p.y, p.z, turn + FULL * p.n], (c + i) * 4);
      }
      for (let i = 0; i < q.index.length; i++) index[f + i] = c + q.index[i];
      c += n;
      f += q.index.length;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(place, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(way, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(spot, 2));
  g.setAttribute('what', new THREE.BufferAttribute(what, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(shade, 4, true));
  g.setAttribute('who', new THREE.BufferAttribute(who, 4));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.boundingSphere = new THREE.Sphere(middle.clone().setY(middle.y + 1), reach);
  return g;
}

function makeLook() {
  const what = attribute('what', 'vec4');
  const who = attribute('who', 'vec4');
  const number = floor(who.w.div(FULL)).toVar();
  const turn = who.w.sub(number.mul(FULL));
  const dice = (k) => fract(sin(number.mul(k)).mul(43758.5453));
  const mark = floor(what.w.mul(255).add(0.5)).toVar();
  const arm = floor(mark.div(4)).toVar(); // 0 none, 1 left, 2 right
  const part = mark.sub(arm.mul(4));
  const side = arm.mul(2).sub(3); // -1 left, 1 right
  const beat = clock.mul(dice(3.17).mul(1.6).add(5.6)).add(dice(7.31).mul(6.28)).toVar();

  /** Where a corner is and which way it faces, seen from its own feet: to the right, up, ahead. `v` is a place or an arrow. */
  const moved = (v, place) => {
    // Some get carried away at once, others need a good reason.
    const joins = smoothstep(0.16, 0.5, cheer.mul(1.35).sub(dice(1.93).mul(0.5))).toVar();
    const lonely = select(dice(5.71).lessThan(0.28), select(side.greaterThan(0), 1, 0.12), 1); // only one arm
    const claps = dice(9.13).greaterThan(0.55).and(cheer.lessThan(0.75));
    const up = select(claps, sin(beat.mul(2.1)).mul(0.1).add(1.45), sin(beat.add(side)).mul(0.28).add(2.62)).mul(joins).mul(lonely).add(sin(clock.mul(0.7).add(number)).mul(0.03)).toVar();
    const [c, s] = [cos(up), sin(up)];
    const p = v.sub(place ? vec3(0, SHOULDER.y, 0) : vec3(0)).toVar(); // z is ahead here
    const turned = vec3(p.x, p.y.mul(c).add(p.z.mul(s)), p.z.mul(c).sub(p.y.mul(s))).toVar();
    // Raised arms open a little, clapping ones meet in the middle.
    const out = select(claps, sin(beat.mul(2.1)).mul(0.28).sub(0.42), 0.34).mul(joins).mul(side).mul(place ? turned.y.add(turned.z).max(0) : 0);
    const held = turned.add(vec3(out, place ? SHOULDER.y : 0, 0));
    const bent = mix(v, held, arm.greaterThan(0.5).select(1, 0)).toVar();
    if (!place) return bent;
    const size = dice(2.37).mul(0.16).add(0.9);
    const hop = abs(sin(beat.mul(0.5))).mul(0.24).mul(smoothstep(0.5, 0.95, cheer.sub(dice(4.41).mul(0.22))));
    const sways = sin(clock.mul(dice(8.77).mul(0.9).add(0.7)).add(number)).mul(mix(0.018, 0.06, joins)).mul(bent.y);
    return bent.mul(size).add(vec3(sways, hop, sways.mul(0.4)));
  };
  /** From his own right, up and ahead to the world. */
  const toWorld = (v) => vec3(cos(turn).mul(v.x).add(sin(turn).mul(v.z)), v.y, sin(turn).mul(v.x).sub(cos(turn).mul(v.z)));
  const ahead = vec3(1, 1, -1); // in a model -z is ahead

  const look = new THREE.MeshStandardNodeMaterial();
  look.positionNode = Fn(() => {
    const at = who.xyz.add(toWorld(moved(positionGeometry.mul(ahead), true))).toVar();
    // Whoever comes flying into them finds that they have all stepped aside.
    const off = who.xz.sub(skier.xz);
    const far = max(off.length(), 0.01);
    const flees = smoothstep(2.8, 0.8, far).mul(smoothstep(5, 3, abs(who.y.sub(skier.y)))).mul(2.2);
    return at.add(vec3(off.x, 0, off.y).div(far).mul(flees));
  })();
  const way = varying(toWorld(moved(attribute('normal', 'vec3').mul(ahead), false)));
  const pick = (list, k) => uniformArray(list.map((v) => new THREE.Vector3(...v.map(Math.sqrt))), 'vec3').element(clamp(floor(dice(k).mul(list.length)), 0, list.length - 1).toInt());
  const color = attribute('color', 'vec4');
  const worn = select(part.lessThan(0.5), vec3(1), select(part.lessThan(1.5), pick(WEAR, 6.13), select(part.lessThan(2.5), pick(TROUSERS, 3.77), pick(WEAR, 11.9))));
  const paint = varying(vec4(color.xyz.mul(worn).mul(dice(13.3).mul(0.25).add(0.88)), color.w));
  const s = surface({ paint });
  look.colorNode = s.color;
  look.normalNode = normalize(cameraViewMatrix.mul(vec4(normalize(way), 0)).xyz);
  look.roughnessNode = float(0.92);
  look.metalnessNode = float(0);
  look.aoNode = s.shade;
  return look;
}
