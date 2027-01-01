// Cloth that moves, on the graphics chip. About 2,700 points of the clothes are small weights, tied to their neighbors and
// drawn back to where the pose puts them. The wind shakes them, and when the body stops, they don't at once.
//
// It can't explode: after every step each point is put back to within the air it has (art/skier_air.py), a few centimeters,
// and a number that isn't one counts as no movement at all.

import * as THREE from 'three/webgpu';
import { Fn, If, cross, dot, float, instanceIndex, length, max, min, mix, normalize, select, sin, storage, uniform, unpackUnorm4x8, uint, vec3, vec4 } from 'three/tsl';

const STEPS = 2; // for each picture: 120 a second
const MOST = 0.06; // meters, as in skier_air.py
const WIDE = 64;

const words = (list, type, size) => storage(new THREE.StorageBufferAttribute(list, size), type).toReadOnly();
const room = (n) => new THREE.StorageBufferAttribute(new Float32Array(n * 4), 4);

/** `aim` is where the pose puts every visible point. Answers what has to be worked out before and after it, in order. */
export function makeFlow(c, aim) {
  const n = c.few;
  const near = words(c.near, 'uvec4', 4);
  const air = words(c.air, 'uint', 1);
  // Each list twice, to write and to read: a step may not do both to the same one.
  const lists = Array.from({ length: 5 }, () => room(n));
  const [X, V, Y, Z, WAS] = lists.map((l) => storage(l, 'vec4'));
  const [x, vel, y, z, was] = lists.map((l) => storage(l, 'vec4').toReadOnly());

  const push = uniform(new THREE.Vector3()); // what the body's own jerks do to the cloth, m/s²
  const wind = uniform(new THREE.Vector3()); // how the air goes past the skier, m/s
  const step = uniform(1 / 120);
  const lively = uniform(1); // less around the top of a jump, where everything goes quiet (p.25)
  const clock = uniform(0);
  const fresh = uniform(1); // 1: forget everything and hang still

  /** The number of a point of the coarse net in the finer one. */
  const full = (i) => near.element(i).z;
  const goal = (i, k) => mix(was.element(i).xyz, aim.element(full(i)).xyz, k);
  const four = (i) => {
    const w = near.element(i).toVar();
    return [w.x.bitAnd(uint(0xffff)), w.x.shiftRight(uint(16)), w.y.bitAnd(uint(0xffff)), w.y.shiftRight(uint(16))];
  };

  /** Keeps every point as far from its neighbors as the pose has them. */
  const tied = (from, i, k) => {
    const at = from.element(i).xyz.toVar();
    const t = goal(i, k).toVar();
    const move = vec3(0).toVar();
    for (const j of four(i)) {
      const d = from.element(j).xyz.sub(at).toVar();
      const l = length(d).toVar();
      const want = length(goal(j, k).sub(t));
      move.addAssign(select(l.greaterThan(1e-4).and(want.greaterThan(1e-4)), d.mul(l.sub(want).div(max(l, 1e-4))), vec3(0)));
    }
    return at.add(move.mul(0.27));
  };

  const remember = Fn(() => {
    const i = instanceIndex;
    WAS.element(i).assign(vec4(aim.element(full(i)).xyz, 0));
  })().compute(n, [WIDE]);

  const steps = [];
  for (let s = 1; s <= STEPS; s++) {
    const k = float(s / STEPS);
    steps.push(Fn(() => { // on with the speed it has, pushed by air and jerks, and back toward the pose
      const i = instanceIndex;
      const free = unpackUnorm4x8(air.element(i)).z.toVar();
      const t = goal(i, k).toVar();
      const [e, w, u, d] = four(i);
      const out = cross(goal(e, k).sub(goal(w, k)), goal(u, k).sub(goal(d, k))).toVar();
      out.assign(out.div(max(length(out), 1e-9)));
      const speed = length(wind).toVar();
      const way = wind.div(max(speed, 1e-3)).toVar();
      const along = dot(t, way).toVar(); // swirls run down the body with the air
      const side = dot(t, vec3(way.z, 0, way.x.negate())).add(t.y.mul(0.6)).toVar();
      const beat = sin(along.mul(17).sub(clock.mul(speed.mul(3.1).add(5))).add(side.mul(9))).mul(0.6)
        .add(sin(along.mul(27).sub(clock.mul(speed.mul(3.9).add(7))).sub(side.mul(13))).mul(0.4)).toVar();
      const strong = speed.mul(speed).mul(0.2).min(150).mul(free).mul(lively);
      const lee = max(dot(out, way), 0).mul(strong).mul(0.22); // air fills what faces away from the wind
      const force = out.mul(beat.mul(strong).add(lee)).add(push.mul(free));
      const at = x.element(i).xyz.add(vel.element(i).xyz.mul(step)).add(force.mul(step).mul(step)).toVar();
      const back = mix(float(0.35), float(0.045), free); // the looser it hangs, the later it comes back
      Y.element(i).assign(vec4(mix(at, t, back), 0));
    })().compute(n, [WIDE]));
    steps.push(Fn(() => {
      Z.element(instanceIndex).assign(vec4(tied(y, instanceIndex, k), 0));
    })().compute(n, [WIDE]));
    steps.push(Fn(() => { // never into the body, never further off than its air
      const i = instanceIndex;
      const can = unpackUnorm4x8(air.element(i)).toVar();
      const t = goal(i, k).toVar();
      const [e, w, u, d] = four(i);
      const out = cross(goal(e, k).sub(goal(w, k)), goal(u, k).sub(goal(d, k))).toVar();
      out.assign(out.div(max(length(out), 1e-9)));
      const off = tied(z, i, k).sub(t).toVar();
      off.assign(select(dot(off, off).lessThan(1), off, vec3(0)));
      const up = dot(off, out).toVar();
      const flat = off.sub(out.mul(up)).toVar();
      const far = length(flat).toVar();
      const most = can.y.mul(MOST).toVar();
      flat.mulAssign(min(float(1), most.mul(0.5).div(max(far, 1e-5))));
      const now = t.add(flat).add(out.mul(up.clamp(can.x.mul(-MOST), most))).toVar();
      const old = X.element(i).xyz.toVar();
      const v = now.sub(old).div(step).mul(0.985).toVar();
      const fast = length(v).toVar();
      v.mulAssign(min(float(1), float(12).div(max(fast, 1e-3))));
      If(fresh.greaterThan(0.5), () => {
        now.assign(aim.element(full(i)).xyz);
        v.assign(vec3(0));
      });
      X.element(i).assign(vec4(now, 0));
      V.element(i).assign(vec4(v, 0));
    })().compute(n, [WIDE]));
  }

  const parents = words(c.parents, 'uvec2', 2);
  /** How far a visible point has been moved: the middle of the few it lies between. */
  const offset = (i) => {
    const w = parents.element(i).toVar();
    const sum = vec3(0).toVar();
    for (const j of [w.x.bitAnd(uint(0xffff)), w.x.shiftRight(uint(16)), w.y.bitAnd(uint(0xffff)), w.y.shiftRight(uint(16))]) {
      sum.addAssign(x.element(j).xyz.sub(aim.element(full(j)).xyz));
    }
    return sum.mul(0.25);
  };

  const last = new THREE.Vector3();
  const pull = new THREE.Vector3();
  let cuts = -1;
  return {
    before: remember, steps, offset, points: lists[0],
    /** `shot` is the skier at this moment. */
    update(shot, dt) {
      const { v } = shot;
      const again = dt <= 0 || shot.cuts !== cuts;
      cuts = shot.cuts;
      fresh.value = again ? 1 : 0;
      if (!again) {
        pull.set(last.x - v.x, last.y - v.y, last.z - v.z).divideScalar(Math.max(dt, 1 / 240)).clampLength(0, 130);
        push.value.lerp(pull, 1 - Math.exp(-dt * 40)); // a jerk that lasts one picture still has to be felt
      } else push.value.set(0, 0, 0);
      last.set(v.x, v.y, v.z);
      wind.value.set(-v.x, -v.y, -v.z);
      const quiet = shot.mode === 1 ? 0.25 + 0.75 * Math.min(1, Math.abs(v.y) / 9) ** 2 : 1;
      lively.value += (quiet - lively.value) * (again ? 1 : 1 - Math.exp(-dt * 8));
      step.value = Math.min(Math.max(dt, 1 / 240), 1 / 30) / STEPS;
      clock.value = (clock.value + dt) % 600;
    },
  };
}
