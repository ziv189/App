// The big things of the seven zones that you recognize from far away: the stadium, the giant tap, the hut at the stairs and
// the rest (art/things_arena.py and its neighbors). Each zone is one mesh. Where a thing stands comes from the simulation;
// here it is only found again by its name.

import * as W from '../../sim/world.js';
import { ARCH } from '../../sim/land/regions/park-contests.js';
import { gx, gz } from '../../sim/land/map.js';
import { pieces } from '../../sim/land/pieces.js';
import { put } from '../real/things-kit.js';
import { point, stand } from './pile.js';
import { seat } from './crowd.js';

const DEG = 180 / Math.PI;
const ground = (x, z) => W.height(x, z);
const facesOf = ({ fx, fz }) => Math.atan2(fx, -fz) * DEG;
const middle = (list) => ({ x: list.reduce((a, p) => a + p.x, 0) / list.length, z: list.reduce((a, p) => a + p.z, 0) / list.length });

/**
 * `zones`: { name, x, z, far: how many meters away it is still drawn, parts: functions that draw on a pile, models: their names }.
 * `gone`: the simple posts and boxes that are not needed any more. `people`: groups for crowd.js. `screen`: where the big
 * board stands. `flags`: for flags.js. `smokes`: where smoke and steam come from, and how thick they are.
 */
export function findZones(T) {
  const found = { zones: [], gone: new Set(), people: [], screen: null, flags: [], smokes: [] };
  const take = (list, test) => list.filter(test).map((p) => (found.gone.add(p), p));
  const posts = (name) => take(T.posts, (p) => p.name === name);
  const boxes = (test) => take(T.boxes, typeof test === 'string' ? (b) => b.name === test : test);
  const blocks = (name) => pieces.filter((p) => p.name === name);
  const zone = (name, far, { x, z }) => {
    const made = { name, far, x, z, parts: [], models: [] };
    found.zones.push(made);
    const add = (model, o, more = { height: ground }) => {
      made.models.push(model);
      made.parts.push((pile) => put(pile, model, o, more));
    };
    add.own = (draw) => made.parts.push(draw);
    return add;
  };
  const near = (p, far) => (b) => Math.hypot(b.x - p.x, b.z - p.z) < far;
  const all = { found, posts, boxes, blocks, zone, near };
  arena(all);
  sink(all);
  street(all);
  lanes(all);
  courses(all);
  woodshed(all);
  return found;
}

const CLOTH = ['cream', 'tomato', 'cream', 'enamel', 'cream', 'mustard'];
const TINTS = [[0.46, 0.045, 0.03], [0.74, 0.68, 0.55], [0.62, 0.33, 0.04], [0.035, 0.085, 0.2]];
const FEET = { stand: 3.4, 'the judges’ tower': 8 }; // how high over its foot the simulation has the middle of its top
const SEATED = 128; // people on one stand
const BEHIND = 0.55; // meters from the boards along the run to the people behind them

/** The Bake-Off and its two gates. */
function arena({ found, posts, boxes, blocks, zone, near }) {
  const at = { x: gx(ARCH.x + 30), z: gz(ARCH.z) };
  const add = zone('the stadium', 1900, at);
  blocks('a stand').forEach((p, i) => {
    const o = stand(p.frame.x, p.y - FEET.stand, p.frame.z, facesOf(p.frame));
    add('stand', o);
    found.people.push(seat(o, SEATED, 11 + i * 7, W.bare));
    for (const t of [-12.4, -6.2, 0, 6.2, 12.4]) {
      const [x, y, z] = point(o, -4.5, 5.69 + 2.9, t);
      found.flags.push({ x, y, z, long: 1.5, deep: 0.85, tint: TINTS[(found.flags.length * 3) % 4] });
      add.own((pile) => pile.pole([x, y - 2.9, z], [x, y + 0.08, z], 0.025, 'steel', 5, 0.018));
    }
  });
  for (const p of posts('light tower')) {
    const head = boxes((b) => b.tone === 'dark' && near(p, 1)(b))[0];
    add('tower', stand(p.x, p.y, p.z, head?.faces ?? 0));
  }
  for (const p of blocks('the judges’ tower')) {
    const o = stand(p.frame.x, p.y - FEET[p.name], p.frame.z, facesOf(p.frame));
    add('tower5', o);
    found.people.push([-1.65, -0.8, 0.05, 0.9, 1.7].map((s) => {
      const [x, y, z] = point(o, s, 4.72, -1.75);
      return { x, y, z, faces: Math.atan2(-o.r[0], o.r[2]) + (s > 0 ? -0.15 : 0.15) };
    }));
  }
  posts('the big board');
  for (const b of boxes('the big board')) {
    found.screen = { x: b.x, y: b.y - 5, z: b.z, faces: b.faces };
    add('bigboard', stand(b.x, b.y - 5, b.z, b.faces));
  }
  const feet = posts('the arch');
  if (feet.length) {
    const m = middle(feet);
    boxes((b) => b.tone === 'sign' && near(m, 1)(b));
    add('arch', stand(m.x, Math.min(...feet.map((p) => p.y)), m.z, ARCH.faces - 180));
  }
  gates({ found, posts, boxes, zone, near });
  boards({ found, boxes, add });
}

/** Two posts, a beam with a clock, and a little roof beside them where the next one waits. */
function gates({ found, posts, boxes, zone, near }) {
  const list = posts('gate');
  for (let i = 0; i + 1 < list.length; i += 2) {
    const pair = [list[i], list[i + 1]];
    const m = middle(pair);
    const beam = boxes((b) => b.tone === 'sign' && near(m, 1)(b))[0];
    if (!beam) continue;
    const add = zone('a start gate', 700, m);
    for (const p of pair) add('gatepost', stand(p.x, p.y, p.z, beam.faces));
    const wide = beam.wide / 9.8;
    add('gatebeam', stand(beam.x, beam.y, beam.z, beam.faces), { bend: (x, y, z) => [Math.abs(x) < 0.6 ? x : x * wide, y, z] });
    const [x, , z] = point(stand(m.x, 0, m.z, beam.faces), -2.6, 0, beam.wide / 2 + 2.3);
    const roof = stand(x, ground(x, z), z, beam.faces - 90);
    add('waiting', roof);
    found.people.push([[0.25, -0.6, 0.5], [1.7, 0.9, 0.9]].map(([ahead, right, turn]) => {
      const [a, , b] = point(roof, ahead, 0, right);
      return { x: a, y: ground(a, b), z: b, faces: (beam.faces - 90) / DEG + turn };
    }));
  }
}

/** Cloth between stakes on both sides of the run, and people who lean on it. */
function boards({ found, boxes, add }) {
  const stakes = boxes('a board of the Bake-Off');
  for (const side of [-1, 1]) {
    const row = stakes.filter((b) => Math.sign(b.z - gz(ARCH.z)) === side).sort((a, b) => b.x - a.x);
    const people = [];
    for (let i = 0; i + 1 < row.length; i++) {
      const [a, b] = [row[i], row[i + 1]];
      const o = stand((a.x + b.x) / 2, 0, (a.z + b.z) / 2, side > 0 ? 0 : 180); // toward the run
      const [ha, hb] = [ground(a.x, a.z), ground(b.x, b.z)];
      const rise = (hb - ha) / (b.x - a.x); // for each meter to the east
      o.y = (ha + hb) / 2;
      add(`hoarding${CLOTH[(i + (side > 0 ? 2 : 0)) % CLOTH.length]}`, o, { height: ground, bend: (x, y, z, lies) => [x, lies ? y : y + x * o.r[0] * rise, z] });
      for (let k = 0; k < 4; k++) {
        const luck = Math.abs(Math.sin(i * 12.9 + k * 78.2 + side * 3.3) * 43758.5) % 1;
        if (luck < 0.32) continue;
        const [x, , z] = point(o, -BEHIND - luck * 0.25, 0, -3.1 + k * 2.05 + luck * 1.1);
        people.push({ x, y: ground(x, z) - 0.03, z, faces: side > 0 ? luck - 0.5 : Math.PI + luck - 0.5 });
      }
    }
    if (people.length) found.people.push(people);
  }
}

/** The giant tap. How high its spout hangs comes from the boxes it takes the place of. */
function sink({ found, posts, boxes, zone, near }) {
  for (const p of posts('the giant tap')) {
    const arm = boxes((b) => b.tone === 'steel' && b.wide === 15 && near(p, 9)(b))[0];
    boxes((b) => (b.tone === 'steel' || b.tone === 'dark') && b.on !== 0 && near(p, 14)(b) && Math.abs(b.x - p.x) < 0.1);
    const over = arm ? arm.y + arm.high - 13.9 - p.y : 0;
    const add = zone('the giant tap', 3000, p);
    add('tap', stand(p.x, p.y, p.z, 270), { height: ground, bend: (x, y, z, lies) => [x, lies ? y : y > 9 ? y + over : y * (1 + over / 9), z] });
    found.lamp = p;
  }
}

/** The Kitchen, its deck and chimney, the baskets, and the crates of Seven Courses. */
function street({ found, posts, boxes, blocks, zone }) {
  for (const p of blocks('The Kitchen')) {
    const deck = blocks('the deck')[0];
    const f = p.frame;
    const add = zone('The Kitchen', 1300, f);
    const faces = facesOf(f);
    const half = p.long / 2 + 0.02;
    const floor = deck ? deck.y : ground(f.px(half + 1, 0), f.pz(half + 1, 0));
    const edge = p.roof(p.long / 2, 0) - floor; // from the floor of the deck to the edge of the roof
    add('kitchen', stand(f.px(half, 0), floor, f.pz(half, 0), faces), { height: ground, high: edge / 3.11 });
    if (deck) add('deck', stand(deck.frame.px(deck.long / 2 + 0.1, 0), deck.y, deck.frame.pz(deck.long / 2 + 0.1, 0), faces), { height: ground, bend: (x, y, z) => [x * 1.012, y, z] });
    // A few people with soup stand at both ends of the wall, beside where anybody comes down.
    const o = stand(f.px(half, 0), floor, f.pz(half, 0), faces);
    found.people.push([[0.7, 5.1, -0.5], [1.5, 5.4, 2.6], [0.9, -5.0, 0.6], [1.9, -5.3, -0.3], [2.6, -5.0, -2.4]].map(([ahead, right, turn]) => {
      const [x, , z] = point(o, ahead, 0, right);
      return { x, y: floor + 0.03, z, faces: (faces / DEG) + turn };
    }));
    for (const c of boxes('the chimney')) {
      posts('the chimney');
      add('kchimney', stand(c.x, c.y + 0.5, c.z, c.faces));
      found.smokes.push({ x: c.x, y: c.y + 6.4, z: c.z, size: 2.2 });
    }
    for (const b of boxes('the laundry basket')) add('basket', stand(b.x, b.y + 0.45, b.z, b.faces + 90));
  }
  const list = boxes('a cracker');
  if (!list.length) return;
  const add = zone('the crackers', 350, middle(list));
  for (const b of list) add('crate', stand(b.x, b.y + 0.45, b.z, b.faces + 90));
}

/** Two masts with a long flag in front of each lane, and the coffee pot beside The Roast. */
function lanes({ found, posts, boxes, zone }) {
  for (const color of ['green', 'blue', 'red', 'black']) {
    const pair = posts(`the ${color} gate`);
    if (!pair.length) continue;
    const add = zone(`the ${color} gate`, 1500, middle(pair));
    for (const p of pair) add('gatemast', stand(p.x, p.y, p.z, 270));
    for (const b of boxes(`the flag of the ${color} gate`)) {
      const p = pair.reduce((a, q) => (Math.hypot(q.x - b.x, q.z - b.z) < Math.hypot(a.x - b.x, a.z - b.z) ? q : a));
      found.flags.push({ x: p.x, y: p.y + 5.85, z: p.z, long: 1.5, deep: 3.6, tint: b.tone.slice(1, 4) });
    }
  }
  for (const p of posts('the coffee pot')) {
    zone('the coffee pot', 2600, p)('pot', stand(p.x, p.y, p.z, 300));
    const [x, y, z] = point(stand(p.x, p.y, p.z, 300), 0, 7.6, 5.4);
    found.smokes.push({ x, y, z, size: 3.4 });
  }
}

/** Seven boards with a number. */
function courses({ posts, boxes, zone }) {
  posts('course board');
  for (let n = 1; n <= 7; n++) {
    for (const b of boxes(`course board ${n}`)) {
      const add = zone(`course board ${n}`, 1700, b);
      const o = stand(b.x, b.y - 3.3, b.z, b.faces);
      add('course', o);
      add(`digit${n}`, o);
    }
  }
}

const ROUND = Array.from({ length: 7 }, (_, i) => [Math.sin((i / 7) * 2 * Math.PI), Math.cos((i / 7) * 2 * Math.PI)]);
const log = (r) => ROUND.map(([x, y]) => [x * r, y * r]);
const OLD = ['bark', 0.95, 0.88, 0.8];
const OVER = 0.68; // meters the eaves of the hut stand out over the place where the skiing says its roof ends

/** Everything of wood in the forest. */
function woodshed({ found, posts, boxes, blocks, zone }) {
  // The marten looks down the hill and a little toward whoever comes. The small ones look into the secret ways.
  for (const p of posts('the big marten')) zone('the big marten', 900, p)('marten', stand(p.x, p.y, p.z, 225));
  for (const p of posts('a small marten')) {
    const size = p.height / 6;
    zone('a small marten', 160, p)('martensmall', stand(p.x, p.y, p.z, 270), { height: ground, high: size, wide: size * 1.15 });
  }
  for (const p of posts('the great stump')) zone('the great stump', 420, p)('stump', stand(p.x, p.y, p.z, 30));
  for (const p of blocks('the woodcutter’s hut')) {
    const f = p.frame;
    const end = p.marks.lip;
    const at = { x: f.px(end.s + OVER, 0), z: f.pz(end.s + OVER, 0) };
    const roof = p.y + end.y;
    const snow = Math.min(...[-2, 0, 2].map((t) => ground(f.px(end.s + 0.6, t), f.pz(end.s + 0.6, t))));
    zone('the woodcutter’s hut', 420, at)('hutfront', stand(at.x, roof - 2.12, at.z, facesOf(f)), { height: ground, bend: (x, y, z, lies) => [x, y < 0.3 && !lies ? y + Math.min(0, snow - (roof - 2.12)) : y, z] });
  }
  for (const name of ['the hollow trunk', 'the first hole', 'the second hole']) {
    for (const b of boxes(`the roof of ${name}`)) {
      const o = stand(b.x, 0, b.z, b.faces);
      const long = b.long + 3.4;
      const wide = b.wide / 5.27;
      const end = (s) => ground(b.x + o.f[0] * s, b.z + o.f[2] * s);
      const [low, high] = [end(-long / 2), end(long / 2)];
      o.y = (low + high) / 2;
      // It lies on the hill like the trunk it was, so it falls with it.
      zone(name, 420, b)('hollow', o, { height: ground, bend: (x, y, z) => [x * wide, y * (0.5 + wide / 2) + ((high - low) * z) / 18, (z * long) / 18] });
    }
  }
  for (const p of blocks('the wood pile')) {
    const f = p.frame;
    const from = 2.6;
    const at = (s, t) => ground(f.px(s, t), f.pz(s, t));
    const add = zone('the wood pile', 300, { x: f.px(6, 0), z: f.pz(6, 0) });
    const wide = 2.16; // meters from its middle to the cut ends of the logs
    const [a, b] = [at(from, wide + 0.5), at(p.long + 0.4, wide + 0.5)];
    const m = (from + p.long) / 2;
    const long = (p.long - from) / 6.4;
    const over = at(m, 0) - (a + b) / 2; // what people ride on lies so high over the snow beside it
    add('woodpile', stand(f.px(m, 0), (a + b) / 2, f.pz(m, 0), facesOf(f) + 90), { height: ground, bend: (x, y, z) => [x * long, y * Math.min(1.9, Math.max(0.6, (over - 0.03) / 0.72)) - ((b - a) * x) / 6.6, (z * wide) / 1.78] });
    // Where you leave it you look at whole logs, one on the other.
    const top = at(p.long - 0.1, 0) - 0.11;
    const foot = at(p.long + 0.5, 0);
    for (let y = top, i = 0; y > foot - 0.15; y -= 0.2, i++) {
      const s = p.long + 0.05 + 0.03 * (i % 2);
      add.own((pile) => pile.bar([[f.px(s, -wide - 0.06 * (i % 3)), y, f.pz(s, -wide - 0.06 * (i % 3))], [f.px(s, wide), y, f.pz(s, wide)]], log(0.105), OLD, { round: true, endTone: 'end' }));
    }
  }
  for (const p of blocks('the long stack')) {
    const add = zone('the long stack', 300, p.frame);
    const faces = facesOf(p.frame) + 90;
    add('longstack', stand(p.frame.x, p.y - 1.7, p.frame.z, faces));
    // The hill falls away under it, so there are more logs at its lower end.
    for (const down of [0.6, 1.2, 1.8]) add('woodpile', stand(p.frame.x, p.y - 1.7 - down, p.frame.z, faces), { height: ground, bend: (x, y, z) => [x * 1.05, y, z * 0.37] });
  }
  for (const p of blocks('the outhouse')) {
    const f = p.frame;
    const foot = p.y - 2.3;
    zone('the outhouse', 300, f)('outhouse', stand(f.x, foot, f.z, facesOf(f)), { height: ground, bend: (x, y, z, lies) => [x, y < 0.1 && !lies ? y - 0.6 : y, z] });
  }
  bridge(zone);
  lookout(zone);
  timber(zone);
}

const railCalled = (name) => W.rails.find((r) => r.name === name);

/** The trestles the bridge stands on, as high as the creek is deep. */
function bridge(zone) {
  const r = railCalled('the bridge');
  if (!r) return;
  const n = r.x.length - 1;
  const at = (u) => { const i = Math.min(n - 1, Math.floor(u * n)); const k = u * n - i; return ['x', 'y', 'z'].map((c) => r[c][i] + (r[c][i + 1] - r[c][i]) * k); };
  const faces = Math.atan2(r.x[n] - r.x[0], r.z[0] - r.z[n]) * DEG;
  const add = zone('the bridge', 300, { x: at(0.5)[0], z: at(0.5)[2] });
  for (let i = 1; i < 10; i++) {
    const [x, y, z] = at(i / 10);
    const foot = ground(x + 0.01, z) > y - 0.1 ? W.bare(x, z) : ground(x, z);
    const high = y - 0.1 - foot;
    if (high > 0.35) add('bridgetrestle', stand(x, foot, z, faces), { high });
  }
}

/** A tree house beside the end of the lookout, a little higher than the beam. */
function lookout(zone) {
  const r = railCalled('the lookout');
  if (!r) return;
  const n = r.x.length - 1;
  const o = stand(r.x[n], r.y[n], r.z[n], Math.atan2(r.x[n] - r.x[0], r.z[0] - r.z[n]) * DEG);
  const [x, y, z] = point(o, -3.2, 0.35, 3.3);
  const add = zone('the tree house', 300, { x, z });
  add('treehouse', stand(x, y, z, Math.atan2(o.r[0], -o.r[2]) * DEG + 180), { bend: (a, b, c) => [a, b < -0.3 ? b * Math.max(0.8, (y - ground(x, z)) / 3.3) : b, c] });
  // The trunk it is built around, a dead spruce without its top.
  add.own((pile) => pile.pole([x, ground(x, z) - 0.6, z], [x, y + 4.6, z], 0.3, 'bark', 9, 0.13));
}

/** The logs that hold the boards: one on both sides of every kicker of planks, and one along the upper edge of every wall of boards. */
function timber(zone) {
  for (const p of pieces) {
    if (p.kind === 'planks') {
      const f = p.frame;
      const half = p.halfAt(p.long) - 0.02;
      const add = zone(p.name, 220, { x: f.px(p.long, 0), z: f.pz(p.long, 0) });
      for (const t of [-half, half]) {
        const points = [];
        for (let i = 0; i <= 5; i++) {
          const s = 0.25 + ((p.long - 0.3) * i) / 5;
          points.push([f.px(s, t * 0.985), ground(f.px(s, t * 0.97), f.pz(s, t * 0.97)) - 0.075, f.pz(s, t * 0.985)]);
        }
        add.own((pile) => pile.bar(points, log(0.1), OLD, { round: true, endTone: 'end' }));
      }
      // And one under the edge, where you see it from below.
      const edge = [-half, half].map((t) => [f.px(p.long + 0.02, t), ground(f.px(p.long - 0.06, 0), f.pz(p.long - 0.06, 0)) - 0.13, f.pz(p.long + 0.02, t)]);
      add.own((pile) => pile.bar(edge, log(0.085), OLD, { round: true, endTone: 'end' }));
    } else if (p.name === 'the paneling' || p.name === 'the other paneling' || p.name === 'the bread board' || p.name === 'the cellar door') {
      const c = p.curve;
      const points = [];
      const at = (i, t) => ground(c.x[i] - c.fz[i] * t, c.z[i] + c.fx[i] * t);
      // Behind its edge the wall is level for a moment before the snow falls away. There the log lies.
      const backs = [];
      for (let i = 2; i < c.count - 2; i += 2) {
        let most = -Infinity;
        let back = 0;
        for (let t = 0.5; t < 8; t += 0.1) {
          const y = at(i, t);
          if (y > most - 0.12) back = t;
          most = Math.max(most, y);
        }
        if (most - at(i, 0) > 0.9) backs.push([i, back]);
      }
      const far = backs.map((b) => b[1]).sort((a, b) => a - b)[backs.length >> 1];
      for (const [i] of backs) points.push([c.x[i] - c.fz[i] * far, at(i, far - 0.1) + 0.03, c.z[i] + c.fx[i] * far]);
      if (points.length < 3) continue;
      const m = points[points.length >> 1];
      zone(p.name, 300, { x: m[0], z: m[2] }).own((pile) => pile.bar(points, log(0.11), OLD, { round: true, endTone: 'end' }));
    }
  }
}
