// What hangs on the lifts (p.31): chairs, bars, plates, handles, and lumps of salt on the belt. They go round all day,
// slowly, and it costs next to nothing: the graphics chip moves them along a list of points. Nothing here runs per frame
// but the clock.

import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cos, exp, float, fract, hash, instanceIndex, int, mix, normalLocal, normalize, positionGeometry, sin, storage,
  uniform, vec2, vec3,
} from 'three/tsl';
import { SAG } from '../../sim/land/things.js';
import { has, put } from '../real/things-kit.js';
import { makeThingsLook } from '../real/things-look.js';
import { Pile, stand } from './pile.js';
import { clock } from './stops.js';

const STEP = 3; // meters between two points of the list
const SEEN = 1100; // meters from where on nobody can see a chair anyway
const CLOSE = 7; // so many platters on either side of the lift are the modelled ones: up to 40 m ahead and behind
const BESIDE = 70; // meters from the line, and further away none of them is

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
  return pile;
}

/**
 * Once around: up on the right, round the wheel, down on the left, and round the other. Even steps. The fourth number is
 * how many meters behind this point the last wheel is, and below zero on the way down: -1 - meters.
 */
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
  let since = 40;
  for (let i = 0; i < count; i++) {
    const p = even[i];
    const near = held.some(([x, , z]) => Math.hypot(x - p[0], z - p[2]) < half + STEP * 0.5);
    since = near ? 0 : since + length / count;
    p[3] = p[3] ? since : -1 - since;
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
    if (lift.kind !== 'belt') line([...points, points[0]].map(([x, y, z]) => [x, y, z]), lift.kind === 'rope' ? 0.03 : lift.kind === 'chair' ? 0.04 : 0.022, 'dark');
    shown.push({ lift, first: ways.length / 4, count: even.length, number: Math.max(2, Math.round(length / lift.every)), pace: lift.speed / (length / even.length) });
    for (const p of even) ways.push(...p);
  }
  if (!ways.length) return { group, update() {} };
  const closest = uniform(new THREE.Vector2(-1e4, -1e4)); // the first of those next to you, on the way up and on the way down
  const phase = uniform(0); // how far everything has moved, in points
  const way = storage(new THREE.StorageBufferAttribute(new Float32Array(ways), 4), 'vec4').toReadOnly();

  const ride = attribute('ride', 'vec4'); // where its loop begins in the list, how long it is, where this one starts, points per second
  const turned = (v, ahead) => vec3(ahead.x.mul(v.z.negate()).sub(ahead.y.mul(v.x)), v.y, ahead.y.mul(v.z.negate()).add(ahead.x.mul(v.x)));
  const mark = attribute('what', 'vec4').w; // somebody sits here, but not everywhere and only on the way up
  const taken = hash(instanceIndex.mul(7).add(positionGeometry.x.add(10).mul(1.9).toUint())).lessThan(0.5);

  /**
   * The paint for everything that hangs on a loop. `place` says how many points along it this one is, `luck` is a number
   * of its own, and `shown` is 0 where another mesh draws it.
   */
  function hanging(place, luck, shown = float(1)) {
    const look = makeThingsLook();
    const where = () => {
      const at = place.mod(ride.y);
      const first = ride.x.toUint();
      const i = at.toUint();
      const p = way.element(first.add(i)).toVar();
      const q = way.element(first.add(i.add(1).mod(ride.y.toUint()))).toVar();
      return { at: mix(p.xyz, q.xyz, fract(at)), ahead: normalize(q.xz.sub(p.xz).add(vec2(1e-4, 0))), past: abs(p.w.add(0.5)).sub(0.5).add(fract(at).mul(STEP)), up: p.w.greaterThan(-0.5) };
    };
    /** Over every wheel it gets a kick, and then it swings until it has forgotten it. A little wind is always there. */
    const swing = (past) => {
      const t = past.div(ride.w.mul(STEP)); // seconds since then
      const kick = exp(t.div(-5)).mul(sin(t.mul(1.74))).mul(0.13);
      const breeze = sin(clock.mul(1.1).add(luck.mul(40))).mul(0.018);
      return { on: kick.negate().add(breeze), aside: exp(t.div(-4)).mul(sin(t.mul(1.74).add(luck.mul(6)))).mul(0.05).add(sin(clock.mul(0.83).add(luck.mul(70))).mul(0.014)) };
    };
    look.positionNode = Fn(() => {
      const { at, ahead, past, up } = where();
      const here = mark.lessThan(0.5).or(up.and(taken)).select(float(1), float(0)).mul(shown);
      const g = positionGeometry;
      normalLocal.assign(turned(attribute('normal', 'vec3'), ahead));
      const s = swing(past);
      const hangs = vec3(g.x.add(sin(s.aside).mul(g.y)), g.y.mul(cos(s.on)), g.z.sub(sin(s.on).mul(g.y)));
      return at.add(turned(hangs, ahead).mul(here));
    })();
    return look;
  }
  const far = hanging(ride.z.add(clock.mul(ride.w)), fract(ride.z.mul(0.618)), nearby());

  /** 0 for those that the modelled ones take the place of. */
  function nearby() {
    const n = int(instanceIndex);
    const own = attribute('many', 'vec2'); // how many there are on this lift, and 1 if it has modelled ones
    const all = int(own.x.add(0.5));
    const off = (first) => n.sub(int(first)).add(all.mul(4)).mod(all);
    return off(closest.x).lessThan(CLOSE).or(off(closest.y).lessThan(CLOSE)).and(own.y.greaterThan(0.5)).select(float(0), float(1));
  }

  for (const s of shown) {
    s.modelled = s.lift.kind === 'bar' && s.lift.seats === 1 && has('platter');
    const rides = new Float32Array(s.number * 4);
    for (let i = 0; i < s.number; i++) rides.set([s.first, s.count, (i / s.number) * s.count, s.pace], i * 4);
    s.mesh = hang(carrier(s.lift).geometry(), s.number, rides, far, s);
    if (!s.modelled) continue;
    // The modelled ones are only as many as there are around you. Which ones those are is worked out every frame.
    const pile = new Pile();
    put(pile, 'platter', stand(0, 0, 0, 0));
    const own = new Float32Array(CLOSE * 2 * 4);
    for (let i = 0; i < CLOSE * 2; i++) own.set([s.first, s.count, 0, s.pace], i * 4);
    const k = int(instanceIndex);
    const number = k.lessThan(CLOSE).select(int(closest.x).add(k), int(closest.y).add(k.sub(CLOSE)));
    const all = s.number;
    const at = float(number.add(all * 4).mod(all)).mul(s.count / all).add(phase);
    s.near = hang(pile.geometry(), CLOSE * 2, own, hanging(at, fract(float(number.add(all * 4).mod(all)).mul((s.count / all) * 0.618))), s);
  }

  /** One mesh with many copies, somewhere along this lift. */
  function hang(shape, count, rides, look, { lift, number, modelled }) {
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(shape.index);
    for (const name in shape.attributes) g.setAttribute(name, shape.attributes[name]);
    g.setAttribute('ride', new THREE.InstancedBufferAttribute(rides, 4));
    g.setAttribute('many', new THREE.InstancedBufferAttribute(new Float32Array(count * 2).map((_, i) => (i % 2 ? Number(modelled) : number)), 2));
    g.instanceCount = count;
    const box = new THREE.Box3().setFromPoints(lift.held.map((p) => new THREE.Vector3(...p)));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    g.boundingSphere.radius += 8;
    const mesh = new THREE.Mesh(g, look);
    mesh.name = lift.key;
    mesh.castShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    return mesh;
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
        const s = shown[i];
        const off = x * x + z * z;
        s.mesh.visible = off < SEEN * SEEN;
        if (!s.near) continue;
        s.near.visible = off < BESIDE * BESIDE;
        // Those next to you: on the way up, and on the way down on the other side.
        const apart = s.count / s.number;
        phase.value = (clock.value * s.pace) % s.count;
        const half = s.count / 2;
        const first = (at) => ((Math.round((at - phase.value) / apart) - (CLOSE - 1) / 2) % s.number + s.number) % s.number;
        if (s.near.visible) closest.value.set(first(u * half), first(half + (1 - u) * half));
        else closest.value.set(-1e4, -1e4);
      }
    },
  };
}
