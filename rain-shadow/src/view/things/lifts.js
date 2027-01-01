// What hangs on the lifts (p.31): chairs, bars, plates, handles, and lumps of salt on the belt. They go round all day,
// slowly, and it costs next to nothing: the graphics chip moves them along a list of points. Nothing here runs per frame
// but the clock.

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, float, fract, hash, instanceIndex, mix, normalize, positionGeometry, sin, storage, transformNormalToView,
  varying, vec2, vec3,
} from 'three/tsl';
import { SAG } from '../../sim/land/things.js';
import { Pile, stand } from './pile.js';
import { clock } from './stops.js';

const STEP = 3; // meters between two points of the list
const SEEN = 1100; // meters from where on nobody can see a chair anyway

/** Somebody on a chair: legs over the edge, skis on. */
function rider(pile, t, seat) {
  const o = stand(0, 0, 0, 0);
  pile.mark = 255; // empty on the way down
  pile.box(o, -0.1, 0.16, seat, seat + 0.62, t - 0.21, t + 0.21, 'dark');
  pile.box(o, -0.05, 0.17, seat + 0.66, seat + 0.92, t - 0.12, t + 0.12, 'rail');
  pile.box(o, 0.12, 0.62, seat - 0.42, seat + 0.16, t - 0.17, t + 0.17, 'plastic');
  pile.box(o, -0.25, 1.35, seat - 0.52, seat - 0.46, t - 0.14, t + 0.14, 'rail', true);
  pile.mark = 0;
}

/** One of them, hanging under the cable. Ahead is the way it goes. */
function carrier(lift) {
  const pile = new Pile();
  const o = stand(0, 0, 0, 0);
  if (lift.kind === 'chair') {
    const half = lift.seats * 0.27;
    const seat = -3.55;
    pile.box(o, -0.04, 0.04, seat + 1.15, 0, -0.04, 0.04, 'steel');
    pile.box(o, -0.04, 0.04, seat + 1.1, seat + 1.17, -half, half, 'steel');
    for (const t of [-half, half]) pile.box(o, -0.2, -0.13, seat - 0.02, seat + 1.15, t - 0.03, t + 0.03, 'steel');
    pile.box(o, -0.22, 0.3, seat - 0.07, seat, -half, half, 'dark', true);
    pile.box(o, -0.26, -0.2, seat + 0.05, seat + 0.5, -half, half, 'dark', true);
    for (let i = 0; i < lift.seats; i++) rider(pile, (i - (lift.seats - 1) / 2) * 0.52, seat);
  } else if (lift.kind === 'bar') {
    const low = lift.seats === 2 ? -3.5 : -3.3;
    pile.box(o, -0.13, 0.13, -0.5, 0, -0.13, 0.13, 'dark', true); // the drum the rope comes out of
    pile.box(o, -0.02, 0.02, low, -0.5, -0.02, 0.02, 'steel');
    if (lift.seats === 2) pile.box(o, -0.05, 0.05, low - 0.06, low + 0.04, -0.65, 0.65, 'dark', true);
    else pile.box(o, -0.17, 0.17, low - 0.05, low, -0.17, 0.17, 'dark', true);
  } else if (lift.kind === 'rope') {
    pile.box(o, -0.25, 0.25, -0.05, 0.03, -0.04, 0.04, 'rail', true);
  } else {
    pile.box(stand(0, 0, 0, 20), -0.3, 0.35, 0, 0.16, -0.28, 0.26, 'snow');
    pile.box(stand(0, 0, 0, 55), -0.17, 0.2, 0.1, 0.29, -0.16, 0.18, 'snow');
  }
  return pile.geometry();
}

/** Once around: up on the right, round the wheel, down on the left, and round the other. Even steps, and 1 on the way up. */
function loop(lift) {
  const { held, gauge } = lift;
  const n = held.length;
  const [a, b] = [held[0], held[n - 1]];
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const [fx, fz] = [(b[0] - a[0]) / l, (b[2] - a[2]) / l];
  const half = gauge / 2;
  const points = [];
  const side = (list, t, up, under = 0) => {
    for (let i = 1; i < list.length; i++) {
      const [p, q] = [list[i - 1], list[i]];
      const long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const parts = Math.max(1, Math.round(long / STEP));
      const deep = lift.kind === 'belt' ? 0 : SAG * long * long;
      for (let k = i === 1 ? 0 : 1; k <= parts; k++) {
        const u = k / parts;
        points.push([p[0] + (q[0] - p[0]) * u - fz * t, p[1] + (q[1] - p[1]) * u - deep * 4 * u * (1 - u) - under, p[2] + (q[2] - p[2]) * u + fx * t, up]);
      }
    }
  };
  const wheel = (p, way, up) => {
    for (const w of [0.25, 0.5, 0.75]) {
      const t = Math.cos(w * Math.PI) * half * way;
      const s = Math.sin(w * Math.PI) * half * way;
      points.push([p[0] + fx * s - fz * t, p[1], p[2] + fz * s + fx * t, up]);
    }
  };
  side(held, half, 1);
  wheel(b, 1, 0);
  side([...held].reverse(), -half, 0, lift.kind === 'belt' ? 0.55 : 0); // a belt comes back under itself
  wheel(a, -1, 0);
  // Even steps, so that everything moves at one speed.
  const long = [0];
  const closed = [...points, points[0]];
  for (let i = 1; i < closed.length; i++) long.push(long[i - 1] + Math.hypot(...[0, 1, 2].map((c) => closed[i][c] - closed[i - 1][c])));
  const length = long.at(-1);
  const count = Math.max(8, Math.round(length / STEP));
  const even = [];
  for (let i = 0, k = 0; i < count; i++) {
    const at = (length * i) / count;
    while (long[k + 1] < at) k++;
    const u = (at - long[k]) / Math.max(1e-6, long[k + 1] - long[k]);
    even.push([0, 1, 2].map((c) => closed[k][c] + (closed[k + 1][c] - closed[k][c]) * u).concat(closed[k][3]));
  }
  return { points, even, length };
}

/** Cables go to `line(points, thick, tone, sag)`. The rest comes back: a group, and what to do once a frame. */
export function makeLifts(lifts, line) {
  const group = new THREE.Group();
  group.name = 'lifts';
  const ways = [];
  const shown = [];
  for (const lift of lifts) {
    const { points, even, length } = loop(lift);
    if (lift.kind !== 'belt') line([...points, points[0]].map(([x, y, z]) => [x, y, z]), lift.kind === 'rope' ? 0.03 : 0.045, 'dark');
    shown.push({ lift, first: ways.length / 4, count: even.length, number: Math.max(2, Math.round(length / lift.every)), pace: lift.speed / (length / even.length) });
    for (const p of even) ways.push(...p);
  }
  if (!ways.length) return { group, update() {} };
  const way = storage(new THREE.StorageBufferAttribute(new Float32Array(ways), 4), 'vec4').toReadOnly();

  const ride = attribute('ride', 'vec4'); // where its loop begins in the list, how long it is, where this one starts, points per second
  const look = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 });
  const where = () => {
    const at = fract(ride.z.add(clock.mul(ride.w)).div(ride.y)).mul(ride.y);
    const first = ride.x.toUint();
    const i = at.toUint();
    const p = way.element(first.add(i)).toVar();
    const q = way.element(first.add(i.add(1).mod(ride.y.toUint()))).toVar();
    const ahead = normalize(q.xz.sub(p.xz).add(vec2(1e-4, 0)));
    return { at: mix(p, q, fract(at)), ahead };
  };
  const turned = (v, ahead) => vec3(ahead.x.mul(v.z.negate()).sub(ahead.y.mul(v.x)), v.y, ahead.y.mul(v.z.negate()).add(ahead.x.mul(v.x)));
  const mark = attribute('color', 'vec4').w; // somebody sits here, but not everywhere and only on the way up
  const taken = hash(instanceIndex.mul(7).add(positionGeometry.x.add(10).mul(1.9).toUint())).lessThan(0.5);
  look.positionNode = Fn(() => {
    const { at, ahead } = where();
    const here = mark.lessThan(0.5).or(at.w.greaterThan(0.5).and(taken)).select(float(1), float(0));
    const swing = sin(clock.mul(0.9).add(float(instanceIndex).mul(2.3))).mul(0.02).mul(positionGeometry.y);
    return at.xyz.add(turned(positionGeometry.add(vec3(swing, 0, 0)), ahead).mul(here));
  })();
  look.normalNode = transformNormalToView(varying(turned(attribute('normal', 'vec3'), where().ahead)));
  const shade = attribute('color', 'vec4').xyz;
  look.colorNode = shade.mul(shade);

  for (const s of shown) {
    const shape = carrier(s.lift);
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(shape.index);
    for (const name in shape.attributes) g.setAttribute(name, shape.attributes[name]);
    const rides = new Float32Array(s.number * 4);
    for (let i = 0; i < s.number; i++) rides.set([s.first, s.count, (i / s.number) * s.count, s.pace], i * 4);
    g.setAttribute('ride', new THREE.InstancedBufferAttribute(rides, 4));
    g.instanceCount = s.number;
    const box = new THREE.Box3().setFromPoints(s.lift.held.map((p) => new THREE.Vector3(...p)));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    g.boundingSphere.radius += 8;
    const mesh = new THREE.Mesh(g, look);
    mesh.name = s.lift.key;
    mesh.castShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }

  return {
    group,
    update(eye) {
      for (let i = 0; i < shown.length; i++) {
        const { held } = shown[i].lift;
        const a = held[0];
        const b = held[held.length - 1];
        const dx = b[0] - a[0];
        const dz = b[2] - a[2];
        const u = Math.max(0, Math.min(1, ((eye.x - a[0]) * dx + (eye.z - a[2]) * dz) / (dx * dx + dz * dz)));
        const x = a[0] + dx * u - eye.x;
        const z = a[2] + dz * u - eye.z;
        group.children[i].visible = x * x + z * z < SEEN * SEEN;
      }
    },
  };
}
