// What a park crew puts up so that you can read a jump from far above: bamboo with a small orange flag on both sides of
// every lip, and plain bamboo with a band of tape where the landing begins.
//
// Last Call gets more, because it is the last call: strings of light bulbs down both sides of its run-in, tall flags beside
// the lip, and next to it the bell from the bar. Whoever makes it may ring it.
//
// It is all there only to be seen and stands beside the lanes or on the shoulder of a deck. Four things to draw.

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cameraPosition, cameraViewMatrix, cameraWorldMatrix, cos, cross, distance, float, max, mix, normalGeometry, normalLocal, normalView, normalize, positionGeometry, positionWorld, saturate, sin,
  smoothstep, vec2, vec3,
} from 'three/tsl';
import * as W from '../../sim/world.js';
import { pieces } from '../../sim/land/pieces.js';
import { shaping } from '../../sim/land/mountain.js';
import { reaches, SUN, TO_SUN } from './light.js';
import { jumps } from './snowwalls.js';
import { wind, windAt } from './wind.js';

const ORANGE = [0.95, 0.2, 0.03];
const RED = [0.62, 0.03, 0.03];
const BAMBOO = [0.42, 0.3, 0.14];
const TAPE = [0.85, 0.16, 0.03];
const TIMBER = [0.17, 0.105, 0.06];
const IRON = [0.06, 0.06, 0.065];
const BRASS = [0.72, 0.47, 0.16];
const GLOW = [5.2, 2.5, 0.72]; // an old bulb
const BULB = 0.055; // meters
const APART = 1.5; // from one bulb to the next

function dice(seed) {
  let a = seed;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) | 0;
    return (a >>> 0) / 4294967296;
  };
}

/** Collects solid things: round poles and ropes along points, boxes, and a bell. */
function makeSolid() {
  const place = [];
  const way = [];
  const color = [];
  const index = [];
  const corner = (p, n, c) => {
    place.push(...p);
    way.push(...n);
    color.push(...c);
    return place.length / 3 - 1;
  };
  return {
    /** `radius(k)` and `paint(k)` along the way, 0 to 1. */
    tube(points, radius, paint, sides = 5) {
      let before = null;
      points.forEach((p, i) => {
        const a = points[Math.max(0, i - 1)];
        const b = points[Math.min(points.length - 1, i + 1)];
        const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
        const u = new THREE.Vector3(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize();
        const v = new THREE.Vector3().copy(t).cross(u);
        const k = i / (points.length - 1);
        const r = radius(k);
        const ring = [];
        for (let s = 0; s < sides; s++) {
          const [c, d] = [Math.cos((s / sides) * 6.2832), Math.sin((s / sides) * 6.2832)];
          const n = [u.x * c + v.x * d, u.y * c + v.y * d, u.z * c + v.z * d];
          ring.push(corner([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, paint(k)));
        }
        if (before) for (let s = 0; s < sides; s++) index.push(before[s], before[(s + 1) % sides], ring[s], before[(s + 1) % sides], ring[(s + 1) % sides], ring[s]);
        before = ring;
      });
    },
    /** From one end to the other, `wide` and `high` across. */
    beam(a, b, wide, high, c) {
      const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const u = new THREE.Vector3(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize();
      const v = new THREE.Vector3().copy(t).cross(u);
      const at = (e, s, r) => [0, 1, 2].map((k) => e[k] + u.getComponent(k) * s * (wide / 2) + v.getComponent(k) * r * (high / 2));
      for (const [s0, r0, s1, r1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
        const n = [0, 1, 2].map((k) => (u.getComponent(k) * (s0 + s1) + v.getComponent(k) * (r0 + r1)) / 2);
        const q = [corner(at(a, s0, r0), n, c), corner(at(a, s1, r1), n, c), corner(at(b, s0, r0), n, c), corner(at(b, s1, r1), n, c)];
        index.push(q[0], q[1], q[2], q[1], q[3], q[2]);
      }
      for (const [e, sign] of [[a, -1], [b, 1]]) {
        const n = [t.x * sign, t.y * sign, t.z * sign];
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, r]) => corner(at(e, s, r), n, c));
        if (sign > 0) index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        else index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
      }
    },
    /** Turned on a lathe: pairs of radius and height, from the top down. */
    turned([x, y, z], outline, c, sides = 14) {
      let before = null;
      outline.forEach(([r, h], i) => {
        const [a, b] = [outline[Math.max(0, i - 1)], outline[Math.min(outline.length - 1, i + 1)]];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const ring = [];
        for (let s = 0; s < sides; s++) {
          const [p, q] = [Math.cos((s / sides) * 6.2832), Math.sin((s / sides) * 6.2832)];
          ring.push(corner([x + p * r, y + h, z + q * r], [(-p * (b[1] - a[1])) / l, (b[0] - a[0]) / l, (-q * (b[1] - a[1])) / l], c));
        }
        if (before) for (let s = 0; s < sides; s++) index.push(before[s], before[(s + 1) % sides], ring[s], before[(s + 1) % sides], ring[(s + 1) % sides], ring[s]);
        before = ring;
      });
    },
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(way, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.setIndex(index);
      g.computeBoundingSphere();
      return g;
    },
  };
}

/** Collects pieces of cloth that are tied to a pole. The graphics chip blows them about (`clothLook`). */
function makeCloth() {
  const tied = [];
  const spot = [];
  const color = [];
  const turns = [];
  const index = [];
  return {
    /**
     * `long` meters away from the pole and `deep` down it. `tip` is how deep it is at its free end, `firm` 1 for cloth on a
     * bent rod. `away` is 1 or -1: to the south or to the north it turns, so that whoever comes down the lane sees its face.
     */
    add([x, y, z], long, deep, tip, firm, away, c, [across, down] = [6, 2]) {
      const first = tied.length / 3;
      const own = (x * 3.1 + z * 1.7) % 6.28;
      for (let j = 0; j <= down; j++) {
        for (let i = 0; i <= across; i++) {
          const u = i / across;
          tied.push(x, y - (j / down) * deep * (1 + (tip - 1) * u) - ((1 - tip) * u * deep) / 2, z);
          spot.push(u * long, own, firm, u);
          color.push(...c);
          turns.push(0, 0, away);
          if (i && j) {
            const k = first + j * (across + 1) + i;
            index.push(k - across - 2, k - 1, k - across - 1, k - across - 1, k - 1, k);
          }
        }
      }
    },
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(tied, 3));
      g.setAttribute('spot', new THREE.Float32BufferAttribute(spot, 4));
      g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(turns, 3));
      g.setIndex(index);
      g.computeBoundingSphere();
      return g;
    },
  };
}

function clothLook() {
  const look = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.9 });
  const tint = attribute('color', 'vec3');
  look.colorNode = tint;
  look.positionNode = Fn(() => {
    const s = attribute('spot', 'vec4');
    const blows = windAt(positionGeometry).toVar();
    const fast = max(blows.xz.length(), 0.05).toVar();
    // The lanes run down the wind. A flag that hung straight along them would be a line for the skier.
    const to = normalize(blows.xz.div(fast).add(vec2(0, normalGeometry.z.mul(s.z.mul(1.6).add(1.9))))).toVar();
    const side = vec2(to.y.negate(), to.x).toVar();
    // Without wind it hangs, and a gust lifts it. The wave runs down the cloth and grows toward its free end.
    const lift = mix(smoothstep(0.3, 4.5, fast).mul(1.15).add(0.2), 1.45, s.z).toVar();
    const beat = s.y.add(wind.clock.mul(float(5).add(s.y.mul(0.7)))).sub(s.w.mul(6)).toVar();
    const swing = s.x.mul(s.w.mul(0.5).add(0.12)).mul(smoothstep(0.1, 3, fast).mul(0.3).add(0.06)).toVar();
    const wave = sin(beat).toVar();
    const turn = cos(beat).mul(swing).mul(-6).div(max(s.x, 0.02)).mul(s.w).toVar();
    const along = vec3(to.x.mul(sin(lift)), cos(lift).negate(), to.y.mul(sin(lift))).toVar();
    const out = vec3(side.x, 0, side.y).toVar();
    normalLocal.assign(normalize(out.sub(along.mul(turn))));
    return positionGeometry.add(along.mul(s.x)).add(out.mul(wave.mul(swing)));
  })();
  look.emissiveNode = Fn(() => {
    // The sun shines through it.
    const sun = cameraViewMatrix.transformDirection(vec3(TO_SUN.x, TO_SUN.y, TO_SUN.z));
    return tint.mul(tint.add(0.3)).mul(vec3(...SUN)).mul(saturate(normalView.dot(sun).abs().mul(0.7).add(0.3))).mul(reaches(positionWorld).x).mul(0.2);
  })();
  return look;
}

/** A light bulb is so bright that only its outline shows, a disc. It never gets smaller than a pixel. It gets weaker instead. */
function bulbLook() {
  const look = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  const own = attribute('bulb', 'vec3');
  const real = distance(own, cameraPosition).mul(0.00085).div(BULB).max(1).toVar();
  const disc = cameraWorldMatrix.element(0).xyz.mul(positionGeometry.x).add(cameraWorldMatrix.element(1).xyz.mul(positionGeometry.y));
  look.positionNode = own.add(disc.mul(real));
  look.colorNode = vec3(...GLOW).div(real.pow(1.3));
  return look;
}

/** What the bulbs do to the snow below them: a soft warm strip, added to what is there. */
function poolLook() {
  const look = new THREE.MeshBasicNodeMaterial({ fog: false, depthWrite: false });
  const s = attribute('spot', 'vec3');
  look.colorNode = vec3(...GLOW).mul(smoothstep(1, 0, s.x.abs())).mul(smoothstep(1, 0.1, s.x.abs())).mul(s.y).mul(0.0105);
  look.transparent = false; // in the queue of solid things, straight after the ground
  look.blending = THREE.CustomBlending;
  look.blendSrc = THREE.OneFactor;
  look.blendDst = THREE.OneFactor;
  look.blendSrcAlpha = THREE.ZeroFactor;
  look.blendDstAlpha = THREE.OneFactor;
  look.polygonOffset = true;
  look.polygonOffsetFactor = -2;
  look.polygonOffsetUnits = -8;
  return look;
}

export function makeMarks(group) {
  const solid = makeSolid();
  const cloth = makeCloth();
  const r = dice(19);

  /** A stake of bamboo, stuck into the snow a little crooked. Answers where its top is. */
  function bamboo(x, z, high, { thick = 0.017, tape = 0, sink = 0.1 } = {}) {
    const y = W.height(x, z) - sink;
    const [a, b] = [(r() - 0.5) * 0.09, (r() - 0.5) * 0.09];
    const bend = (r() - 0.5) * 0.12;
    const points = Array.from({ length: 4 }, (_, i) => {
      const k = i / 3;
      return [x + high * (a * k + bend * k * k * 0.5), y + high * k, z + high * (b * k - bend * k * k * 0.4)];
    });
    solid.tube(points, (k) => thick * (1 - 0.45 * k), (k) => (tape && k > 0.9 ? TAPE : BAMBOO), 4);
    return points.at(-1);
  }

  /** All lanes run west, so what is on the right of one lies to the north. */
  const across = (side) => -side;

  function onJump(p) {
    const f = p.frame;
    const lip = p.lip.s;
    const big = Math.min(1, p.gap / 60);
    const at = (s, t) => [f.px(s, t), f.pz(s, t)];
    for (const side of [-1, 1]) {
      // On the shoulder of the deck, right beside the kicker.
      const t = p.halfAt(lip - 0.6) + 0.55;
      const high = 2.1 + 1.6 * big;
      const top = bamboo(...at(lip + 0.35, side * Math.min(t, Math.max(t, p.halfAt(lip + 0.6)) - 0.1)), high, { thick: 0.03 });
      cloth.add([top[0], top[1] - 0.05, top[2]], 0.7 + 0.45 * big, 0.46 + 0.26 * big, 0.7, 0, across(side), ORANGE);
      if (p.gap < 15 || !p.marks.landing || p.long < p.marks.landing.s + 4) continue;
      const k = p.marks.landing.s;
      bamboo(...at(k, side * (p.halfAt(k) - 0.35)), 1.3 + 0.7 * big, { tape: 1 });
      bamboo(...at(k + 10 + 6 * big, side * (p.halfAt(k + 10 + 6 * big) - 0.35)), 1.1 + 0.5 * big, { tape: 1 });
    }
  }

  /** Where the spine between the two easier lanes begins, and where it ends. */
  function onDivider() {
    const spine = pieces.find((p) => p.name === 'The Divider');
    if (!spine) return;
    const z = (spine.z0 + spine.z1) / 2;
    for (const x of [spine.x1 - 6, spine.x0 + 6]) {
      const top = bamboo(x, z, 2.4);
      cloth.add([top[0], top[1] - 0.05, top[2]], 0.5, 0.36, 0.7, 0, 1, ORANGE);
    }
  }

  const bulbs = [];
  const pools = { place: [], spot: [], index: [] };

  /** A string of bulbs from post to post, and what it does to the snow. */
  function lights(points, high) {
    const tops = points.map(([x, z]) => {
      const y = W.height(x, z);
      const lean = [(r() - 0.5) * 0.12, (r() - 0.5) * 0.12];
      const top = [x + lean[0], y + high, z + lean[1]];
      solid.tube([[x, y - 0.3, z], [(x + top[0]) / 2, y + high / 2, (z + top[2]) / 2], [top[0], top[1] + 0.1, top[2]]], (k) => 0.055 - 0.015 * k, () => TIMBER, 6);
      return top;
    });
    for (let i = 1; i < tops.length; i++) {
      const [a, b] = [tops[i - 1], tops[i]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const n = Math.round(long / APART);
      const rope = Array.from({ length: n + 1 }, (_, k) => {
        const u = k / n;
        return [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * u - (c === 1 ? 4 * u * (1 - u) * long * 0.055 : 0));
      });
      solid.tube(rope, () => 0.012, () => IRON, 3);
      for (let k = i === 1 ? 0 : 1; k <= n; k++) bulbs.push([rope[k][0], rope[k][1] - 0.1, rope[k][2]]);
    }
    // The strip on the ground goes along all of it.
    const { place, spot, index } = pools;
    const WIDE = 5.5;
    const g = W.makeSample();
    let s = 0;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.ceil(long / 2);
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const [x, z] = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
        const first = place.length / 3;
        const ends = (i === 1 && k === 0) || (i === points.length - 1 && k === n) ? 0 : 1;
        for (let c = -5; c <= 5; c++) {
          const [px, pz] = [x - ((b[1] - a[1]) / long) * c * (WIDE / 5), z + ((b[0] - a[0]) / long) * c * (WIDE / 5)];
          W.sample(px, pz, g);
          place.push(px, g.y + 0.02, pz);
          spot.push(c / 5, ends * (0.85 + 0.15 * Math.cos((k / n) * 6.2832)), 0);
          if (c > -5 && s > 0) index.push(first + c + 4 - 11, first + c + 4, first + c + 5 - 11, first + c + 5 - 11, first + c + 4, first + c + 5);
        }
        s++;
      }
    }
  }

  /** The bell from the bar, between two posts, with its rope. */
  function bell(x, z, y, nx, nz) {
    const [w, h] = [1.5, 4.6];
    const end = (k, up) => [x + nx * k, y + up, z + nz * k];
    for (const k of [-w, w]) {
      solid.beam(end(k, -0.4), end(k, h), 0.24, 0.24, TIMBER);
      solid.beam(end(k * 0.99, h - 1), end(k * 0.45, h - 0.16), 0.13, 0.13, TIMBER);
      solid.beam([x + nx * k - nz * 1.1, y - 0.3, z + nz * k + nx * 1.1], end(k, 1.9), 0.14, 0.14, TIMBER);
    }
    solid.beam(end(-w - 0.45, h), end(w + 0.45, h), 0.26, 0.28, TIMBER);
    solid.tube([end(0, h - 0.1), end(0, h - 0.5)], () => 0.03, () => IRON);
    const top = end(0, h - 0.5);
    solid.turned(top, [[0.02, 0.02], [0.13, 0], [0.24, -0.07], [0.31, -0.22], [0.34, -0.5], [0.4, -0.76], [0.52, -0.94], [0.56, -1], [0.5, -1.01], [0.36, -0.7]], BRASS, 18);
    solid.tube([end(0, h - 1.1), end(0, h - 1.52)], (k) => 0.03 + 0.045 * k, () => IRON);
    solid.tube([end(0, h - 1.5), [x + 0.05, y + 1.9, z + 0.04], [x + 0.02, y + 1.25, z]], () => 0.018, () => BAMBOO);
  }

  /** The big one. */
  function lastCall() {
    const p = jumps().find((j) => j.name === 'Last Call');
    if (!p) return;
    const f = p.frame;
    const lip = p.lip.s;
    const half = shaping.find((j) => j.name === 'under Last Call').way.half + 2.2; // beside the lane, never on it
    const at = (s, t) => [f.px(s, t), f.pz(s, t)];
    for (const side of [-1, 1]) {
      const posts = [];
      for (let s = lip - 126; s <= lip + 0.1; s += 14) posts.push(at(s, side * half));
      lights(posts, 5);
      // Tall flags: two by the lip and two where you have to be in your crouch.
      for (const [s, t] of [[lip + 0.9, p.halfAt(lip + 0.6) - 0.5], [lip - 62, half - 0.9], [lip - 104, half - 0.9]]) {
        const [x, z] = at(s, side * t);
        const y = W.height(x, z);
        const high = 5.6;
        solid.tube([[x, y - 0.3, z], [x, y + high * 0.6, z], [x - 0.02, y + high, z], [x - 0.12, y + high + 0.35, z + 0.03]], (k) => 0.035 - 0.02 * k, () => IRON);
        cloth.add([x, y + high, z], 0.95, 3.7, 0.62, 0.75, across(side), RED, [5, 9]);
      }
    }
    const [x, z] = at(lip - 3, half + 2.4);
    bell(x, z, W.height(x, z), f.fx * 0.35 - f.fz * 0.94, f.fz * 0.35 + f.fx * 0.94);
  }

  function put(geometry, look, name, shadow) {
    const mesh = new THREE.Mesh(geometry, look);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    group.add(mesh);
    return mesh;
  }

  function load() {
    for (const p of jumps()) onJump(p);
    onDivider();
    lastCall();
    put(solid.done(), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75 }), 'poles', true);
    put(cloth.done(), clothLook(), 'flags', false);

    const ball = new THREE.CircleGeometry(BULB, 12).toNonIndexed();
    const n = ball.attributes.position.count;
    const g = new THREE.BufferGeometry();
    const place = new Float32Array(bulbs.length * n * 3);
    const own = new Float32Array(bulbs.length * n * 3);
    bulbs.forEach((b, i) => {
      place.set(ball.attributes.position.array, i * n * 3);
      for (let k = 0; k < n; k++) own.set(b, (i * n + k) * 3);
    });
    g.setAttribute('position', new THREE.BufferAttribute(place, 3));
    g.setAttribute('bulb', new THREE.BufferAttribute(own, 3));
    const box = new THREE.Box3().setFromPoints(bulbs.map((b) => new THREE.Vector3(...b)));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    put(g, bulbLook(), 'bulbs', false);

    const light = new THREE.BufferGeometry();
    light.setAttribute('position', new THREE.Float32BufferAttribute(pools.place, 3));
    light.setAttribute('spot', new THREE.Float32BufferAttribute(pools.spot, 3));
    light.setIndex(pools.index);
    light.computeBoundingSphere();
    put(light, poolLook(), 'light of the bulbs', false).renderOrder = -1.1;
  }

  return { load };
}
