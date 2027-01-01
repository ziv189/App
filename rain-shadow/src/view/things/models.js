// Where the models from Blender stand (real/things-kit.js), and which of the simple shapes they take the place of when you
// come close. The places all come from the simulation: this file only recognizes what is there.

import * as W from '../../sim/world.js';
import { pieces } from '../../sim/land/pieces.js';
import { put } from '../real/things-kit.js';
import { canes } from '../real/things-net.js';
import { cross, point, stand, unit } from './pile.js';

const DEG = 180 / Math.PI;
const ground = (x, z) => W.height(x, z);
const GAUGE = 2.2; // of the lift the models were made for

/**
 * Everything with a model: `list` holds { x, z, draw(pile) }, and `instead` says for a post, a box or a lift which of them
 * is drawn in its place.
 */
export function findModels(T) {
  const list = [];
  const instead = new Map();
  const add = (x, z, draw, ...parts) => {
    const m = { x, z, draw };
    list.push(m);
    for (const p of parts) if (p) instead.set(p, m);
    return m;
  };
  const posts = (x, z, r, name) => T.posts.filter((p) => p.name === name && Math.hypot(p.x - x, p.z - z) < r);
  const boxes = (x, z, r, test = () => true) => T.boxes.filter((b) => Math.hypot(b.x - x, b.z - z) < r && test(b));

  for (const l of T.lifts) {
    if (l.kind !== 'bar') continue;
    const last = l.held.length - 1;
    const [a, b] = [l.held[0], l.held[last]];
    const faces = Math.atan2(b[0] - a[0], a[2] - b[2]) * DEG; // up the line
    const wide = l.gauge / GAUGE;
    l.held.forEach(([x, y, z], i) => {
      const level = (q) => Math.abs(q.y - y) < 1.2;
      if (i === 0 || i === last) {
        // Both ends look at the line.
        add(x, z, (pile) => put(pile, i ? 'wheelend' : 'drive', stand(x, ground(x, z), z, faces), { height: ground, bend: across(wide, (y - ground(x, z)) / 3.7) }), ...posts(x, z, 2.2 * wide, 'lift station'), ...boxes(x, z, 1, level));
      } else add(x, z, (pile) => tower(pile, x, y, z, faces, wide), ...posts(x, z, 0.5, 'lift tower'), ...boxes(x, z, 1.6 * wide, level));
    });
  }
  const nets = [];
  park(T, add, boxes, nets);
  for (const l of T.lifts) if (l.kind === 'bar' && l.seats === 1) nets.push(behind(l));
  for (const line of nets) for (const [x, z] of canes(line)) add(x, z, (pile) => put(pile, 'bamboo', stand(x, ground(x, z), z, turnOf({ x, z })), { height: ground, bend: across(0.8, 0.5) }));
  return { list, instead, nets };
}

/** Around the wheel at the top of a lift, on the side the hill comes from: nobody should ski into it. */
function behind(l) {
  const [b, a] = [l.held.at(-1), l.held.at(-2)];
  const o = stand(b[0], 0, b[2], Math.atan2(b[0] - a[0], a[2] - b[2]) * DEG);
  return [[-2.5, 0.3], [-2.5, 2.7], [0, 3.1], [2.5, 2.7], [2.5, 0.3]].map(([right, ahead]) => { const p = point(o, ahead, 0, right); return [p[0], p[2]]; });
}

/** How high over its own foot the roof of a block lies that the simulation puts there (regions/park-around.js). */
const ROOF = { 'the judges’ box': 4.4, 'Wen’s shed': 2.8 };
/** What lies around Wen's shed: [model, to the right, ahead of its middle, turned]. */
const WORK = [['tools', 2.62, 0.9, 90], ['rolls', 2.62, -1.9, 90], ['sacks', 2.15, 4.75, 8]];

/** Salt Lick Park: floodlights, what Wen works with, the judges, bamboo and fence posts. */
function park(T, add, boxes, nets) {
  let n = 0;
  const fence = [];
  for (const p of T.posts) {
    if (p.name === 'floodlight' && p.height > 11) {
      const head = boxes(p.x, p.z, 0.2, (b) => Math.abs(b.y - p.y - p.height) < 1)[0];
      if (!head) continue;
      const horn = n++ % 3 === 0; // every third one also carries a loudspeaker
      add(p.x, p.z, (pile) => {
        put(pile, 'mast', stand(p.x, p.y, p.z, head.faces), { height: ground, high: p.height / 13 });
        put(pile, 'lamps', stand(p.x, p.y + p.height, p.z, head.faces));
        if (horn) put(pile, 'speaker', stand(...beyond(p, head.faces, 0.15, 4.4), head.faces));
      }, p, head);
    } else if (p.name === 'fence' && p.tone === 'wood') {
      add(p.x, p.z, (pile) => put(pile, 'stake', stand(p.x, p.y, p.z, turnOf(p)), { height: ground, high: p.height / 1.2 }), p);
      fence.push([p.x, p.z]);
    }
  }
  if (fence.length > 1) nets.push(fence);
  for (const b of T.boxes) {
    if (b.long > 0.07 || b.wide > 0.07 || b.high < 2 || b.high > 3.5 || b.tone !== 'steel') continue;
    add(b.x, b.z, (pile) => put(pile, 'bamboo', stand(b.x, ground(b.x, b.z), b.z, turnOf(b)), { height: ground, bend: across(1, b.high / 2.2) }), b);
  }
  // The groomer: a long box with the cab on top of it. It stands the way the ground lies.
  for (const b of T.boxes) {
    if (b.long !== 5.4 || b.wide !== 2.8) continue;
    const o = lie(b.x, b.z, b.faces, 2.1, 1);
    add(b.x, b.z, (pile) => {
      put(pile, 'groomer', o);
      put(pile, 'groomerbank', stand(b.x, ground(b.x, b.z), b.z, b.faces), { height: ground });
    }, b, ...boxes(b.x, b.z, 2, (c) => c.tone === 'roof'));
  }
  // The hut beside the foot of a lift. Some are smaller than the one it was made for.
  for (const q of pieces) {
    if (q.name !== 'lift hut') continue;
    const { x, z, fx, fz } = q.frame;
    const size = [q.wide / 2.6, q.long / 3.2];
    const o = stand(x, q.y - 2.7, z, Math.atan2(fx, -fz) * DEG);
    add(x, z, (pile) => put(pile, 'lifthut', o, { bend: (a, b, c) => [a * size[0], b, c * size[1]] }), ...boxes(x, z, 1.6, (b) => b.wide === 0.05 && b.high === 0.9));
  }
  for (const q of pieces) {
    if (!ROOF[q.name]) continue;
    const { x, z, fx, fz } = q.frame;
    const faces = Math.atan2(fx, -fz) * DEG;
    const o = stand(x, q.y - ROOF[q.name], z, faces);
    add(x, z, (pile) => put(pile, ROOF[q.name] > 4 ? 'judges' : 'shed', o));
    if (ROOF[q.name] > 4) continue;
    for (const [name, right, ahead, turn] of WORK) {
      const [a, , b] = point(o, ahead, 0, right);
      add(a, b, (pile) => put(pile, name, stand(a, ground(a, b), b, faces + turn), { height: ground }));
    }
  }
}

/** Like stand(), but pressed 8 cm into the snow and tipped the way the ground is there, measured `long` ahead and behind and `wide` to both sides. */
function lie(x, z, faces, long, wide) {
  const o = stand(x, 0, z, faces);
  const at = (a, t) => ground(x + o.f[0] * a + o.r[0] * t, z + o.f[2] * a + o.r[2] * t);
  const [front, back, right, left] = [at(long, 0), at(-long, 0), at(0, wide), at(0, -wide)];
  const f = unit([o.f[0] * 2 * long, front - back, o.f[2] * 2 * long]);
  const r = unit([o.r[0] * 2 * wide, right - left, o.r[2] * 2 * wide]);
  const u = unit(cross(r, f));
  return { x, y: (front + back + right + left) / 4 - 0.08, z, f, u, r: cross(f, u) };
}

/** The place `far` meters in front of something that stands at p and faces this way, and `up` over its foot. */
const beyond = (p, faces, far, up) => point(stand(p.x, p.y, p.z, faces), far, up, 0);
/** Some way to face, always the same for one place. */
const turnOf = ({ x, z }) => (Math.abs(x * 7 + z * 13) * 29) % 360;

const across = (wide, high = 1) => (x, y, z) => [x * wide, y * high, z];

/** One tower of a lift, as high as the cable hangs there: a foot, as many pieces of lattice as it takes, and the head. */
function tower(pile, x, y, z, faces, wide) {
  const low = ground(x, z);
  const from = 0.2; // the plates lie this high over the snow
  const long = y - low - 0.42 - from;
  const n = Math.max(1, Math.round(long));
  const size = long / n;
  put(pile, 'towerfoot', stand(x, low, z, faces), { height: ground });
  for (let i = 0; i < n; i++) {
    const thin = (a, b, c) => { const k = 1.35 - 0.35 * ((i + b) / n); return [a * k, b * size, c * k]; };
    put(pile, 'lattice', stand(x, low + from + i * size, z, faces), { bend: thin });
  }
  put(pile, 'towerhead', stand(x, y, z, faces), { bend: across(wide) });
}
