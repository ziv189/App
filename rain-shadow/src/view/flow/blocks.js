// Where you land in flow the world breaks for a moment: squares of a fine white net stand over the snow in front of you, as if
// somebody was still working out what it looks like. And while you are in the air, four corners and a few crosses stick to the
// place where you are going to come down. All of it is one draw of a few dozen squares.

import * as THREE from 'three/webgpu';
import { Fn, If, abs, float, floor, instanceIndex, max, min, mix, positionGeometry, screenCoordinate, screenSize, select, smoothstep, uniform, uniformArray, uv, varying, vec3 } from 'three/tsl';
import * as W from '../../sim/world.js';
import { makeRandom } from '../../sim/random.js';
import { chance2 } from './dots.js';
import { EDGE, EMBER, rainbow } from './eye.js';

const BLOCKS = 12;
const MARKS = 12;
const ALL = BLOCKS + MARKS;
const LASTS = 0.42; // seconds, the longest
const MANY = { stomped: 12, clean: 9, 'hand drag': 6, sketchy: 4 };
const FEW = 0.6; // of them in the first level
const TINY = 0.022; // the size of a mark, as a share of the height of the picture
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

export function makeBlocks(scene) {
  const empty = () => Array.from({ length: ALL }, () => new THREE.Vector4());
  const lists = { at: empty(), look: empty() };
  const at = uniformArray(lists.at, 'vec4'); // where, and how large
  const look = uniformArray(lists.look, 'vec4'); // 0 net, 1 cross, 2 corner, 3 T, then whether it is there, how cold, how wide
  const right = uniform(new THREE.Vector3(1, 0, 0));
  const up = uniform(new THREE.Vector3(0, 1, 0));
  const level = uniform(1); // of flow, 1 to 4

  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  const mine = varying(look.element(instanceIndex), 'blockLook');
  const own = varying(float(instanceIndex), 'blockOwn');
  m.positionNode = Fn(() => {
    const a = at.element(instanceIndex);
    const q = positionGeometry.xy.mul(a.w).toVar();
    return a.xyz.add(right.mul(q.x.mul(look.element(instanceIndex).w))).add(up.mul(q.y));
  })();
  m.colorNode = Fn(() => {
    const l = mine.toVar();
    l.y.lessThan(0.5).discard();
    const q = uv().sub(0.5).toVar();
    If(l.x.lessThan(0.5), () => {
      // The net: a line every 216th part of the picture, whatever the size of the square. To one side it frays out.
      const size = max(floor(screenSize.y.div(216).add(0.5)), 2);
      const cell = floor(screenCoordinate.xy.div(size));
      const on = screenCoordinate.xy.mod(size).lessThan(1);
      on.x.or(on.y).not().or(chance2(cell).x.lessThan(smoothstep(0.1, 0.5, q.x))).discard();
    }).Else(() => {
      const thin = 0.055;
      const edge = 0.5 - thin;
      const level = select(l.x.lessThan(1.5), abs(q.y), abs(q.y.add(edge)));
      const post = select(l.x.lessThan(1.5).or(l.x.greaterThan(2.5)), abs(q.x), abs(q.x.add(edge)));
      min(level, post).greaterThan(thin).discard();
    });
    // White and gray, then white and blue, then some of them glow like embers, and in the end each has a color of its own.
    const other = floor(own.add(0.5)).mul(0.618).fract().toVar();
    const cold = mix(EDGE.mul(2), vec3(1, 1.05, 1.15), smoothstep(2, 1, level));
    const c = mix(mix(vec3(1.7, 1.85, 2.2), cold, l.z), EMBER.mul(2.4), smoothstep(2, 3, level).mul(other.greaterThan(0.6).select(0.85, 0)));
    return mix(c, rainbow(other).mul(1.9).add(0.15), smoothstep(3, 4, level).mul(0.85));
  })();
  m.userData.sharp = 0.5; // no blur, like the skiers who stay behind
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
  mesh.name = 'blocks';
  mesh.count = ALL;
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  const random = makeRandom(11);
  const blocks = Array.from({ length: BLOCKS }, () => ({ left: 0, late: 0 }));
  let sees = 0; // how much the marks are there
  const spot = new THREE.Vector3();

  return {
    mesh, level,

    /** You are down, this well. `s` is the skier. */
    land(s, grade) {
      const many = Math.round((MANY[grade] ?? 4) * Math.min(1, FEW + (1 - FEW) * (level.value - 1)));
      const l = Math.hypot(s.v.x, s.v.z) || 1;
      const fx = s.v.x / l;
      const fz = s.v.z / l;
      for (let i = 0; i < many; i++) {
        const b = blocks[i];
        // Never in front of you, always beside your way and a little further on with every one.
        const on = 2.5 + random() * (4 + l * 0.35);
        const side = (i % 2 ? 1 : -1) * (1.1 + random() * 3.4);
        const x = s.p.x + fx * on - fz * side;
        const z = s.p.z + fz * on + fx * side;
        const size = 0.3 + random() ** 2 * 0.75;
        lists.at[i].set(x, W.height(x, z) + size * (0.35 + random() * 0.9), z, size);
        lists.look[i].set(0, 0, i === 1 ? 1 : 0, 0.7 + random() * 1.3);
        b.late = random() * 0.07;
        b.left = LASTS * (0.45 + 0.55 * random());
      }
    },

    clear() {
      for (const b of blocks) b.left = 0;
      sees = 0;
      mesh.visible = false;
    },

    /** `going` is where you will come down, or null. `dt` is the time of the mountain. */
    update(camera, dt, going, flying) {
      let any = false;
      for (let i = 0; i < BLOCKS; i++) {
        const b = blocks[i];
        b.late -= dt;
        if (b.late < 0 && b.left > 0) b.left -= dt;
        // There at once and gone at once. Only the cold one turns white after three pictures.
        const on = b.late < 0 && b.left > 0;
        lists.look[i].y = on ? 1 : 0;
        if (lists.look[i].z > 0 && on) lists.look[i].z = Math.max(0, lists.look[i].z - dt * 9);
        any ||= b.left > 0;
      }
      const want = flying && going ? 1 : 0;
      sees += (want - sees) * Math.min(1, dt * (want ? 4 : 14));
      if (want) spot.set(going.x, going.y, going.z);
      const far = Math.hypot(spot.x - camera.position.x, spot.y - camera.position.y, spot.z - camera.position.z);
      const tall = 2 * far * Math.tan((camera.fov * Math.PI) / 360);
      const e = camera.matrixWorld.elements;
      for (let i = 0; i < MARKS; i++) {
        const k = BLOCKS + i;
        // One after the other they find the place.
        const on = sees > 0.02 && sees > ((i + 1) / MARKS) * 0.85 ? 1 : 0;
        if (i < 4) {
          const [x, y] = CORNERS[i];
          const wide = 1.9 * x * (2.2 - sees * 1.2);
          const high = 0.75 + 0.95 * y * (2.2 - sees * 1.2);
          lists.at[k].set(spot.x + e[0] * wide + e[4] * high, spot.y + e[1] * wide + e[5] * high, spot.z + e[2] * wide + e[6] * high, tall * TINY * -y);
          lists.look[k].set(2, on, 0.7, y * x);
        } else {
          const a = (i - 4) * 2.4;
          const out = 2.6 + (i - 4) * 0.75;
          const x = spot.x + Math.cos(a) * out;
          const z = spot.z + Math.sin(a) * out;
          if (on) lists.at[k].set(x, W.height(x, z) + 0.1, z, tall * TINY * 0.5);
          lists.look[k].set(i % 3 ? 1 : 3, on, 0, 1);
        }
      }
      mesh.visible = any || sees > 0.02;
      if (!mesh.visible) return;
      right.value.set(e[0], e[1], e[2]);
      up.value.set(e[4], e[5], e[6]);
    },
  };
}
