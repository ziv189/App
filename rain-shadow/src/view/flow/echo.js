// In flow your body stays behind: along the arc of a jump hang up to fourteen of you, solid, in all their clothes, each frozen in
// the moment it was left there. The oldest break into tiles and are gone. They are there in every level. In the first they are
// gray, in the second as you are, in the third blue light and orange light lie on their edges, and in the fourth they run
// through all colors from the newest to the oldest, like light through a prism.
//
// Nobody is posed twice. Where every point of the clothes is has just been worked out for the picture (real/skiercloth.js), so
// that list is only copied, thinned out, into a shelf with fourteen places. Helmet, gloves and skis are carried there by their bones
// once. All of them are drawn in one go.

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cameraPosition, color, cross, dot, exp, float, floor, instanceIndex, max, mix, normalize, pow, saturate, screenCoordinate, screenSize, select, smoothstep, step, storage, texture, uint, uniform, uniformArray, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { clamp, ramp } from '../../sim/vec.js';
import { reaches } from '../real/light.js';
import { calmed, unfilm } from '../real/skierlight.js';
import { skyFrom, SUNLIT, TOWARD } from '../spray/light.js';
import { chance2 } from './dots.js';
import { COLD, EDGE, EMBER, rainbow } from './eye.js';
import { thinCloth, thinGear } from './thin.js';
import { between } from './when.js';

export const MOST = 14;
const EVERY = 0.11; // seconds of the mountain from one to the next
const WHOLE = [0, 0.55, 0.7, 0.85, 1.05]; // so old they are still in one piece, by level...
const GONE = [1, 0.95, 1.15, 1.35, 1.55]; // ...and so old nothing is left
const QUICK = 0.16; // seconds to break up after a landing
const DRIFT = 0.62; // they go along with this much of your speed, so that more of the arc is in the picture
const TILE = 0.24; // meters
// The same colors as on the real one (real/skierlook.js), in the same calm light (real/skierlight.js).
const BLUE = color(0x0a30a2);
const NAVY = color(0x0e1640);
const WHITE = color(0xe6e4e9);
const FLEECE = color(0xe2dfe6);
const DENIM = [color(0x4a5870), color(0xc4cedd)]; // in a fold and on a ridge
const CLOSE = 2.4; // nearer to the lens than this nobody is drawn...
const BEHIND = 5.4; // ...and if the camera is right behind you, they would all fly into it
const WIDE = 64;

const newest = (a, b) => a.age - b.age;
const words = (list, type, size) => storage(new THREE.StorageBufferAttribute(list, size), type).toReadOnly();

/**
 * `cloth` and `gear` are the two nets of the skier, `hang` how the cloth hangs in the first pose, `places` the list where its points are right
 * now, `sewn` (white and navy on the jersey), `worn` (how light the jeans are) and `paint` (everything hard) their pictures, and `bones` how
 * many there are.
 */
export function makeEcho(scene, renderer, { cloth, gear, hang, places, sewn, worn, paint, bones }) {
  const c = thinCloth(cloth, hang);
  const g = thinGear(gear);
  const nc = c.at.length;
  const ng = g.at.length;
  const n = nc + ng;
  const shelf = new THREE.StorageBufferAttribute(new Float32Array(n * MOST * 4), 4);
  const write = storage(shelf, 'vec4');
  const slot = uniform(0, 'uint');

  // A direction in one number: two of its three in steps of 1/4095, and the sign of the third.
  const pack = (v) => {
    const w = normalize(v).toVar();
    const q = floor(w.xy.mul(0.5).add(0.5).clamp(0, 1).mul(1023).add(0.5));
    return q.x.mul(1024).add(q.y).add(1).mul(select(w.z.lessThan(0), float(-1), float(1)));
  };
  const unpack = (k) => {
    const a = k.abs().sub(1).toVar();
    const x = floor(a.div(1024)).toVar();
    const q = vec2(x, a.sub(x.mul(1024))).div(1023).mul(2).sub(1).toVar();
    return vec3(q, max(dot(q, q).oneMinus(), 0).sqrt().mul(select(k.lessThan(0), float(-1), float(1))));
  };

  // The clothes: where a point is, and out of its four neighbors which way it faces.
  const pick = new Uint32Array(nc);
  const near = new Uint32Array(nc * 2);
  c.at.forEach((i, k) => {
    pick[k] = i;
    near[k * 2] = c.next[i * 4] | (c.next[i * 4 + 1] << 16);
    near[k * 2 + 1] = c.next[i * 4 + 2] | (c.next[i * 4 + 3] << 16);
  });
  const from = storage(places, 'vec4').toReadOnly();
  const picks = words(pick, 'uint', 1);
  const nears = words(near, 'uvec2', 2);
  const keepCloth = Fn(() => {
    const i = instanceIndex;
    const w = nears.element(i).toVar();
    const at = (k) => from.element(k).xyz;
    const out = cross(at(w.x.bitAnd(uint(0xffff))).sub(at(w.x.shiftRight(uint(16)))), at(w.y.bitAnd(uint(0xffff))).sub(at(w.y.shiftRight(uint(16)))));
    write.element(slot.mul(uint(n)).add(i)).assign(vec4(at(picks.element(i)), pack(out.add(vec3(0, 1e-6, 0)))));
  })().compute(nc, [WIDE]);

  // Everything hard: carried by its heaviest two bones, which is all anybody can see from there.
  const rest = new Float32Array(ng * 4);
  const turn = new Float32Array(ng * 4);
  const hold = new Float32Array(ng * 4);
  const { position, normal, skinIndex, skinWeight } = gear.attributes;
  g.at.forEach((i, k) => {
    for (let j = 0; j < 3; j++) {
      rest[k * 4 + j] = position.array[i * 3 + j];
      turn[k * 4 + j] = normal.array[i * 4 + j] / 127;
    }
    const by = [0, 1, 2, 3].sort((a, b) => skinWeight.array[i * 4 + b] - skinWeight.array[i * 4 + a]);
    const [a, b] = by.map((j) => skinWeight.array[i * 4 + j]);
    hold.set([skinIndex.array[i * 4 + by[0]], skinIndex.array[i * 4 + by[1]], a / (a + b || 1), 0], k * 4);
  });
  const carry = new THREE.StorageBufferAttribute(new Float32Array(bones * 16), 4);
  const bone = storage(carry, 'vec4').toReadOnly();
  const [rests, turns, holds] = [rest, turn, hold].map((l) => words(l, 'vec4', 4));
  const keepGear = Fn(() => {
    const i = instanceIndex;
    const h = holds.element(i).toVar();
    const p = rests.element(i).toVar();
    const t = turns.element(i).toVar();
    const row = (b, k) => bone.element(uint(b).mul(uint(4)).add(uint(k)));
    const m = [0, 1, 2, 3].map((k) => mix(row(h.y, k).xyz, row(h.x, k).xyz, h.z).toVar());
    const to = m[0].mul(p.x).add(m[1].mul(p.y)).add(m[2].mul(p.z)).add(m[3]);
    const way = m[0].mul(t.x).add(m[1].mul(t.y)).add(m[2].mul(t.z));
    write.element(slot.mul(uint(n)).add(uint(nc)).add(i)).assign(vec4(to, pack(way)));
  })().compute(ng, [WIDE]);

  // ---------------------------------------------------------------------------------------- the picture of it
  const corners = c.list.length + g.list.length;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners * 3), 3)); // three.js wants to see one
  const which = new Uint32Array(corners);
  const uvs = new Uint16Array(corners * 2);
  const kind = new Uint8Array(corners * 4); // denim, fleece, hard
  c.list.forEach(([s, i], k) => {
    which[k] = s;
    uvs.set(cloth.attributes.uv.array.subarray(i * 2, i * 2 + 2), k * 2);
    if (c.kind(i)) kind[k * 4 + c.kind(i) - 1] = 255;
  });
  g.list.forEach(([s, i], j) => {
    const k = c.list.length + j;
    which[k] = nc + s;
    uvs.set(gear.attributes.uv.array.subarray(i * 2, i * 2 + 2), k * 2);
    kind[k * 4 + 2] = 255;
  });
  geometry.setAttribute('which', new THREE.BufferAttribute(which, 1));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2, true));
  geometry.setAttribute('kind', new THREE.BufferAttribute(kind, 4, true));
  geometry.setIndex([...c.faces, ...g.faces.map((i) => i + c.list.length)]);

  const top = sewn.image.height / sewn.image.width;
  const below = worn.image.width / worn.image.height;
  const empty = () => Array.from({ length: MOST }, () => new THREE.Vector4());
  const lists = { at: empty(), look: empty(), right: empty(), up: empty() };
  const at = uniformArray(lists.at, 'vec4'); // where it hangs, and its place on the shelf
  const look = uniformArray(lists.look, 'vec4'); // how much is gone, its age, how far it is pushed back, a number of its own
  const right = uniformArray(lists.right, 'vec4'); // the net its tiles lie in: across...
  const up = uniformArray(lists.up, 'vec4'); // ...and up
  const beat = uniform(0);
  const level = uniform(1); // of flow, 1 to 4

  const read = storage(shelf, 'vec4').toReadOnly();
  const spot = Fn(() => read.element(uint(at.element(instanceIndex).w).mul(uint(n)).add(attribute('which', 'uint'))))().toVar('echoSpot');
  const mine = varying(look.element(instanceIndex), 'echoLook');
  const body = spot.xyz;
  const out = varying(unpack(spot.w), 'echoOut');
  const tile = varying(vec2(body.dot(right.element(instanceIndex).xyz), body.dot(up.element(instanceIndex).xyz)).div(TILE), 'echoTile');
  const real = varying(at.element(instanceIndex).xyz.add(body), 'echoPlace');

  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  // Farther away along the line from the eye: in the picture nothing changes, but the newest is in front, and you before all of them.
  m.positionNode = Fn(() => {
    const p = at.element(instanceIndex).xyz.add(body);
    const l = look.element(instanceIndex);
    return select(l.x.greaterThanEqual(1), vec3(0, -1e4, 0), cameraPosition.add(p.sub(cameraPosition).mul(l.z)));
  })();
  const what = varying(attribute('kind', 'vec4'), 'echoKind');
  m.colorNode = Fn(() => {
    const l = mine.toVar();
    const cell = floor(tile).toVar();
    const luck = chance2(cell.add(l.w.mul(37)).add(64)).toVar();
    luck.x.lessThan(l.x).discard();
    // What goes next is a fine white net already, as if somebody was still working it out.
    const size = max(floor(screenSize.y.div(216).add(0.5)), 2);
    const net = luck.x.lessThan(l.x.add(0.1)).and(l.x.greaterThan(0.01));
    const line = screenCoordinate.xy.mod(size).lessThan(1);
    net.and(line.x.or(line.y).not()).discard();

    // A few tiles show a piece of another moment.
    const torn = luck.y.lessThan(smoothstep(0.3, 0.7, l.y).mul(0.16)).toVar();
    const where = uv().add(select(torn, luck.zw.sub(0.5).mul(0.22), vec2(0))).toVar();
    // The jersey lies on the upper part of the table and has a picture of its own.
    const sheet = texture(sewn, vec2(where.x, where.y.div(top).min(1))).toVar();
    const ridge = texture(worn, vec2(where.x, where.y.sub(top).mul(below).max(0))).z;
    const hard = texture(paint, where);
    const jersey = mix(mix(BLUE, NAVY, smoothstep(0.4, 0.6, sheet.w)), WHITE, smoothstep(0.4, 0.6, sheet.z));
    const denim = mix(...DENIM, saturate(ridge.mul(1.4).sub(0.25)));
    const c = mix(mix(mix(jersey, denim, step(0.5, what.x)), FLEECE, step(0.5, what.y)), hard.rgb, step(0.5, what.z)).toVar();

    const eye = normalize(cameraPosition.sub(real)).toVar();
    const o = normalize(out).toVar();
    o.assign(select(dot(o, eye).lessThan(0), o.negate(), o));
    const sun = max(dot(o, TOWARD), 0).mul(reaches(real).x);
    const light = calmed(skyFrom(normalize(o.add(vec3(0, 0.3, 0))))).add(calmed(SUNLIT.mul(sun), 0.13)).add(0.1).toVar();
    c.mulAssign(light);
    // What level it is. Light and dark stay as they are, so that the jersey can be read in every color.
    const pale = smoothstep(2, 1, level);
    const warm = smoothstep(2, 3, level);
    const all = smoothstep(3, 4, level).toVar();
    const hue = rainbow(l.y.mul(0.68).add(0.22).min(1)).pow(1.6).mul(1.1).toVar('echoHue'); // violet beside you, and red at the far end
    const gray = dot(c, vec3(0.3, 0.6, 0.1)).toVar();
    c.assign(mix(c, vec3(0.94, 1, 1.07).mul(gray), pale.mul(0.9)));
    c.assign(mix(c, hue.mul(gray.mul(1.5).add(0.05)), all.mul(0.76)));
    c.assign(unfilm(c.min(1.05)));
    // A little of the evening air over all of it, and more the older it is: you are the one that stands out.
    c.assign(mix(c, skyFrom(vec3(0, 1, 0)).mul(0.62), smoothstep(0, 1.2, l.y).mul(0.3).add(0.06)));
    const rim = pow(dot(o, eye).oneMinus().max(0), warm.mul(-0.9).add(3));
    const side = smoothstep(-0.35, 0.35, o.x.mul(eye.z).sub(o.z.mul(eye.x))); // from one edge of the body to the other
    const edge = mix(mix(COLD, vec3(0.34, 0.38, 0.44), pale), EMBER, warm.mul(side)).toVar();
    edge.assign(mix(edge, hue.mul(1.2), all));
    c.addAssign(edge.mul(rim).mul(beat.mul(0.6).add(0.7)).mul(warm.mul(1.3).sub(all.mul(0.5)).add(1)));
    c.addAssign(mix(EDGE, vec3(0.8), pale).mul(0.5).mul(exp(l.y.div(-0.05)))); // born in cold light
    return select(net, vec3(0.9, 1.1, 1.5), c);
  })();
  m.userData.sharp = 0.5; // the film leaves them as sharp as you are, and still knows who is who
  const mesh = new THREE.Mesh(geometry, m);
  mesh.name = 'echoes';
  mesh.count = MOST;
  mesh.frustumCulled = false;
  scene.add(mesh);

  const slots = Array.from({ length: MOST }, (_, i) => ({ i, on: false, age: 0, fade: 0, ends: Infinity, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, right: new THREE.Vector3(), up: new THREE.Vector3(), luck: 0 }));
  const order = slots.slice();
  let last = 0; // since the newest one
  let born = 0;
  const steps = [keepCloth, keepGear];

  const echo = {
    mesh, count: { points: n, triangles: geometry.index.count / 3 },
    share: 1, // perf/pace.js may take some away
    beat, level,

    /** Leave one of you here. `all` are the bones, `s` the skier. */
    keep(all, s, camera) {
      let free = slots[0];
      for (const o of slots) if (!o.on) free = o; else if (free.on && o.age > free.age) free = o;
      free.on = true;
      free.age = free.fade = 0;
      free.ends = Infinity;
      free.luck = born++ % 7;
      ({ x: free.x, y: free.y, z: free.z } = s.at);
      free.vx = s.v.x * DRIFT;
      free.vy = s.v.y * DRIFT * 0.6;
      free.vz = s.v.z * DRIFT;
      const e = camera.matrixWorld.elements;
      free.right.set(e[0], e[1], e[2]);
      free.up.set(e[4], e[5], e[6]);
      carry.array.set(all);
      carry.needsUpdate = true;
      slot.value = free.i;
      renderer.compute(steps);
      last = 0;
    },

    /** You are down again: one after the other, the oldest first. Or all at once, if you fell. */
    leave(atOnce = false) {
      order.sort(newest);
      let k = 0;
      for (let i = MOST - 1; i >= 0; i--) if (order[i].on) order[i].ends = Math.min(order[i].ends, atOnce ? 0 : 0.05 * k++);
    },

    clear() {
      for (const o of slots) o.on = false;
      mesh.visible = false;
    },

    hide() { mesh.visible = false; },

    /** `flying`: in flow and on a jump that is long enough. `dt` is the time of the mountain. */
    update(all, s, camera, dt, flying) {
      last += dt;
      if (flying && echo.share > 0 && last > EVERY / echo.share) echo.keep(all, s, camera);
      const whole = between(WHOLE, level.value);
      const gone = between(GONE, level.value);
      let any = 0;
      order.sort(newest);
      const { position: eye } = camera;
      const you = Math.hypot(s.at.x - eye.x, s.at.y + 0.9 - eye.y, s.at.z - eye.z);
      const aside = Math.abs((s.at.x - eye.x) * s.v.z - (s.at.z - eye.z) * s.v.x) / (Math.hypot(s.at.x - eye.x, s.at.z - eye.z) * Math.hypot(s.v.x, s.v.z) || 1);
      const close = BEHIND + (CLOSE - BEHIND) * ramp(aside, 0.25, 0.6);
      for (const o of order) {
        if (!o.on) continue;
        o.age += dt;
        o.ends -= dt;
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        o.z += o.vz * dt;
        o.fade = Math.max(o.ends < 0 ? Math.min(1, o.fade + dt / QUICK) : 0, o.age < 0.3 ? 0 : 0.05 * clamp((o.age - 0.3) / 0.2, 0, 1) + 0.95 * clamp((o.age - whole) / (gone - whole), 0, 1));
        const far = Math.hypot(o.x - eye.x, o.y + 0.9 - eye.y, o.z - eye.z);
        if (o.fade >= 1) {
          o.on = false;
          continue;
        }
        lists.at[any].set(o.x, o.y, o.z, o.i);
        lists.look[any].set(Math.max(o.fade, clamp((close - far) / 0.6, 0, 1)), o.age, Math.min((far + 3) / far, Math.max(1, (you + 0.5 + 0.25 * any) / far)), o.luck);
        lists.right[any].set(o.right.x, o.right.y, o.right.z, 0);
        lists.up[any].set(o.up.x, o.up.y, o.up.z, 0);
        any++;
      }
      mesh.visible = any > 0;
      if (any === 1) lists.look[any++].set(1, 0, 1, 0); // never fewer than two, or the chip would need another way to draw it
      mesh.count = Math.max(2, any);
    },

    /** Everything once, behind the opening photo. */
    warmUp() { renderer.compute(steps); },
  };
  mesh.visible = false;
  return echo;
}
