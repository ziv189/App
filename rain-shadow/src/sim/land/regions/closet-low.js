// The south and the bottom of the forest: Curtain Rod, Thread Count, Under the Bed and what the creek leads to.

import { ease } from '../shapes.js';
import { bareSea, lane, pillow, strip } from './closet-tools.js';

const RAD = Math.PI / 180;
const CREEK = [[1540, 930], [1509, 988], [1480, 1046], [1450, 1090], [1414, 1122], [1380, 1144], [1340, 1158], [1306, 1168]];
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const TRUNK = 104; // meters down the creek to where the spruce fell across it
const CELLAR = 226;

// Thread Count: 400 m of trees planted far too close, and one line through them that can be read.
const THREAD = [[1806, 1068], [1434, 1158]];
const LONG = Math.hypot(THREAD[1][0] - THREAD[0][0], THREAD[1][1] - THREAD[0][1]);
/** Which way it goes. */
const WAY = 180 + Math.atan2(THREAD[0][0] - THREAD[1][0], THREAD[1][1] - THREAD[0][1]) / RAD;
const bend = (s) => 6.5 * Math.sin((Math.max(0, s - 20) / 195) * Math.PI * 2);

// Curtain Rod: planks through the trees, 1 to 3 m up, the way people build them for bicycles.
const ROD = { x: 1994, z: 840, faces: 235 };

export function shape(k) {
  // Nobody gets onto a plank that starts higher on one side than on the other.
  k.level({ name: 'the way onto the rod', ...k.from(ROD.x, ROD.z, ROD.faces, 7), faces: ROD.faces, long: 13, wide: 8, blend: 9, tilt: 13 });
  k.dig({
    name: 'the creek', path: CREEK, half: 8.5, up: 0.9, flat: 0.32, fade: 22,
    deep: (s) => 1.2 + 2.6 * Math.exp(-(((s - TRUNK) / 55) ** 2)),
  });
  // So many have come this way that it has become a rut, and a rut steers.
  k.dig({ name: 'the thread', path: threadPath(k), half: 6.5, deep: 1, flat: 0.1, up: 0.15, fade: 20 });
}

function underTheBed(k) {
  const creek = lane(k, CREEK, 7.5);
  const at = (s, t = 0, turn = 0) => strip(creek, s, t, turn);
  // Snow banks make a tunnel of it under the trunk. The right one starts long before that, or whoever swings in from the
  // rim would swing out again on the low side.
  const wall = (pen) => pen.lineToHeight(1.4, 34).line(1.4, 0).lineToHeight(0, -46);
  const bend = (from, to) => creek.along(from, to);
  k.sweep({ name: 'the left bank', path: bend(TRUNK - 2, TRUNK + 18), step: 2, from: -9.4, made: 'powder', fade: 7, section: wall });
  k.sweep({ name: 'the right bank', path: bend(40, TRUNK + 18).reverse(), step: 2, from: -11.4, made: 'powder', fade: 10, section: (pen) => pen.lineToHeight(1.4, 19).line(1.4, 0).lineToHeight(0, -46) });
  // The spruce fell down the hill and lies across from the left rim to the top of the right bank, with its thin end in the
  // snow up there. It can be slid, and it can be ridden under.
  const end = (s, t, h) => [...creek.point(s, t).slice(0, 2), h];
  const from = at(TRUNK - 16, -12);
  const to = at(TRUNK + 8, 6.6);
  const faces = (Math.atan2(to.x - from.x, from.z - to.z) / RAD + 360) % 360;
  const on = (s, t = 0) => { const p = k.from(to.x, to.z, faces, s, t); return [p.x, p.z]; };
  const spruce = k.rail({ name: 'the fallen spruce', kind: 'log', wide: 0.6, points: [end(TRUNK - 16, -12, 0.13), end(TRUNK + 8, 6.6, 0.5)] });
  // Where it ends the bank would tip you over, because it leans the way the creek falls. So there the snow is level from
  // side to side, and turns into the hill within sixteen meters. Only behind the bank: nothing of it stands in the creek.
  const last = spruce.y[1] - 0.1;
  k.field({
    name: 'behind the spruce', ...k.from(to.x, to.z, faces, 7.2), faces, long: 16, wide: 12, made: 'powder',
    raise(a, t, y) {
      const s = a + 7.2;
      const hill = bareSea(...on(s)) - 2260;
      const middle = last - s * 0.33;
      const high = middle + (hill - middle) * smooth((s - 1) / 13);
      const outside = smooth((0.574 * s + 0.819 * t + 0.9) / 0.9);
      return y + ease(high - 0.45 * Math.max(0, Math.abs(t) - 1.3) - y + 0.1, 0.2) * outside;
    },
  });
  // Its branches with snow on them are the roof. They are only there to look at.
  for (const u of [0.32, 0.45, 0.58]) {
    const [x, z] = [from.x + (to.x - from.x) * u, from.z + (to.z - from.z) * u];
    const sea = spruce.y[0] + (spruce.y[1] - spruce.y[0]) * u + 2260;
    k.box({ x, z, faces, long: 4, wide: 6.5 - u * 3, high: 0.5, on: sea - 1.05 - k.sea(x, z), tone: 'snow' });
  }
  k.box({ ...k.from(from.x, from.z, faces, 1, -1.9), faces: faces + 20, long: 0.7, wide: 2.2, high: 2, tone: 'wood' }); // what it tore out with it
  // Along the rim to it. What comes after it is in closet-ways.js.
  k.clear({ path: [at(6, -18), at(40, -20), at(62, -23), at(76, -20), from].map((p) => [p.x, p.z]), half: 7 });
  // Where the creek shows through.
  const wet = (s, t, long) => k.field({ name: 'the creek', ...at(s, t), long, wide: 1.5, raise: (a, b, y) => y, made: 'water' });
  wet(TRUNK - 30, 1.2, 9);
  wet(TRUNK, -1.6, 12);
  wet(TRUNK + 34, 1, 10);
  wet(TRUNK + 74, -1.2, 9);
  // Small steps in the bed, so that it never gets boring on the way down.
  for (const [s, t] of [[TRUNK + 30, -1], [TRUNK + 56, 1], [TRUNK + 82, 0]]) k.lump({ name: 'a stone in the creek', ...at(s, t), long: 4.5, wide: 4, high: 0.7, kind: 'hill', drawn: false });
  k.start('bed', {
    ...at(14, -18, 5), speed: 6, end: 145,
    lines: ['Let the hill take you into the creek, and through the tunnel.', 'Over the top: keep left on the rim, and slide the spruce from bank to bank.', 'Swing from one bank to the other all the way down.', 'Then go back and follow the creek.'],
  });
  k.sign({ ...at(34, -28), text: 'Under the Bed', number: 29 });
  trunkMiddle = creek.point(TRUNK - 1).slice(0, 2);
  cellar(k, at);
}

// The hut that burned down (p.66). Odile's map still shows it. The cellar is where the creek ends, with her skis inside.
function cellar(k, at) {
  for (const t of [-3.8, 3.8]) k.block({ name: 'the cellar wall', ...at(CELLAR, t), long: 8, wide: 0.5, high: 1.1, tilt: 12, made: 'concrete' });
  for (const [s, t] of [[-4.6, -4.6], [-4.6, 4.6], [4.6, 4.6]]) k.post({ name: 'burned post', ...at(CELLAR + s, t), high: 2.2 + s * 0.1, trunk: 0.13, tone: 'dark' });
  k.box({ ...at(CELLAR + 1, 2.5, 6), long: 0.1, wide: 0.1, high: 2, lean: 8, tone: 'steel' });
  k.box({ ...at(CELLAR + 1.3, 2.5, 6), long: 0.1, wide: 0.1, high: 2, lean: 8, tone: 'steel' });
  k.box({ ...at(CELLAR - 2, -2.6), long: 1.6, wide: 0.9, high: 0.7, tone: 'dark' });
}

function threadPath(k) {
  const list = [];
  for (let s = -6; s <= LONG + 14; s += 10) {
    const p = k.from(THREAD[0][0], THREAD[0][1], WAY, s, bend(s));
    list.push([p.x, p.z]);
  }
  return list;
}

function thread(k) {
  const long = LONG;
  const faces = WAY;
  const at = (s, t = 0) => k.from(THREAD[0][0], THREAD[0][1], faces, s, t);
  const m = at(long / 2);
  k.thicket({ ...m, faces, long: long - 16, wide: 76, apart: 3.9 });
  // The thread itself: slow bends, as wide as two people. A straight cut crosses it again and again.
  const line = lane(k, threadPath(k), 3.5);
  k.clear({ path: [at(20, 0), at(long + 6, 0)].map((p) => [p.x, p.z]), half: 2.2 });
  k.clear({ path: [at(-26, 0), at(6, 0)].map((p) => [p.x, p.z]), half: 9 });
  // Bumps only where the line is straight, because nobody steers in the air.
  for (const s of [112, 308]) k.lump({ name: 'a knot', ...strip(line, s), long: 6, wide: 3.4, high: 0.5, kind: 'hill', drawn: false });
  for (const s of [212, 392]) pillow({ name: 'a stump', ...strip(line, s, 0.3), front: 1.5, wide: 2.3, tilt: 9, most: 11 });
  k.start('thread', {
    ...at(-14), faces, speed: 5, end: 410,
    lines: ['The thread: one slow line that bends through all of it.', 'The needle: straight down the middle, no steering, no second thoughts.', 'Leave both and count trunks. The record is 71.'],
  });
  k.sign({ ...at(-4, 7), faces, text: 'Thread Count', number: 25 });
  return { at, long, faces, line };
}

function rod(k) {
  const at = (s, t = 0) => ({ ...k.from(ROD.x, ROD.z, ROD.faces, s, t), faces: ROD.faces });
  const snow = (s) => bareSea(at(s).x, at(s).z);
  let s = 12;
  let sea = snow(s) + 0.04;
  let wide = 3.2;
  // How long each plank is, and how high over the snow its end stands.
  const parts = [[22, 1.3], [17, 1.9], [17, 2.4], [16, 2.8], [16, 3.1]];
  const planks = [];
  const top = [[s - 2, sea - 0.3]]; // how high the snow lies under them: [meters along, over the sea]
  parts.forEach(([long, up], i) => {
    const fall = (sea - snow(s + long) - up) / long;
    planks.push({ s, long, fall, sea, wide, made: 'wood' });
    top.push([s, sea], [s + long, sea - long * fall]);
    s += long;
    sea -= long * fall;
    if (i === parts.length - 1) return;
    // A gap: a step down onto snow, which leads to a short plank that falls less than all the others.
    const gap = 2.4;
    const plank = 2.4;
    const less = Math.tan(6 * RAD);
    sea -= 0.85;
    top.push([s + gap, sea]);
    planks.push({ s: s + gap, long: plank + 0.05, fall: less, sea, wide: wide + 0.3, made: 'powder' });
    sea -= plank * less;
    s += gap + plank;
    wide = Math.max(1.5, wide - 0.5);
  });
  drift(k, at, top, planks);
  for (const p of planks) {
    k.block({ name: 'the rod', ...at(p.s + p.long / 2), long: p.long, wide: p.wide, tilt: Math.atan(p.fall) / RAD, made: p.made, top: p.sea - (p.long / 2) * p.fall });
  }
  k.clear({ path: [at(-4, 2), at(s + 6, 2)].map((p) => [p.x, p.z]), half: 7.5 });
  k.clear({ path: [at(s), at(s + 26)].map((p) => [p.x, p.z]), half: 8 });
  const m = at(60);
  k.extra({
    key: 'rod', name: 'Curtain Rod', x: Math.round(m.x), z: Math.round(m.z),
    text: 'Planks through the trees, 1 to 3 m up, with four gaps and no railing. Snow has blown up to them on both sides.',
  });
  k.start('rod', {
    ...at(-2), speed: 8, end: Math.round(s + 6),
    lines: ['All five planks and the drop at the end, 3 m.', 'Ride down the snow on either side whenever you have had enough.', 'Cross it from the left: up the drift, and off the planks on the other side.'],
  });
  k.sign({ ...at(8, -5), text: 'Curtain Rod' });
  return at(s + 26);
}

/**
 * The snow under the planks. Without it they would be a wall across the forest, one to three meters high. On the uphill
 * side the wind has filled it in, on the other side it is steeper. `top` is how high it lies along the middle.
 */
function drift(k, at, top, planks) {
  const from = top[0][0];
  const long = top.at(-1)[0] - from;
  const y = (s) => {
    let i = 1;
    while (i < top.length - 1 && top[i][0] < s) i++;
    const [[a, ya], [b, yb]] = [top[i - 1], top[i]];
    return ya + (yb - ya) * Math.min(1, Math.max(0, (s - a) / (b - a))) - 2260;
  };
  const gaps = planks.filter((p) => p.made === 'powder').map((p) => p.s);
  const step = (a) => { for (const g of gaps) if (a > g - 2.37 && a < g) return 0.45 * (1 - (a - g + 2.4) / 2.4); return 0; };
  const level = 1; // meters beside the planks that are as high as they are, for whoever misses one
  const round = 1.6; // how softly it falls away after that
  k.field({
    name: 'snow under the rod', ...at(from + long / 2), long, wide: 24, made: 'powder',
    raise(s, t, now) {
      const a = s + from + long / 2;
      const half = (planks.findLast((p) => p.s <= a + 2.4)?.wide ?? 3.2) / 2;
      const off = Math.max(0, Math.abs(t) - half - level);
      // Level with the wood at its edges, and a little lower under it, so that only wood shows where there is wood. In a
      // gap there is a step down right behind the wood.
      const under = planks.some((p) => a > p.s + 0.1 && a < p.s + p.long - 0.1 && Math.abs(t) < p.wide / 2 - 0.1) ? 0.12 : 0.005 + step(a) * (1 - smooth((Math.abs(t) - half) / level));
      const down = (t < 0 ? 0.42 : 0.6) * (Math.sqrt(off * off + round * round) - round);
      // At the far end only the middle is a drop. The sides have run out by then.
      const left = off === 0 ? 1 : 1 - smooth((a - from - long + 15) / 14) * smooth(off / 2.5);
      return now + ease(y(a) - under - down - now + 0.3, 0.6) * left;
    },
  });
}

let threadLine = null;
let rodEnd = null;

export function build(k) {
  underTheBed(k);
  threadLine = thread(k);
  rodEnd = rod(k);
}

let trunkMiddle = null;
export const parts = { get thread() { return threadLine; }, get rodEnd() { return rodEnd; }, get trunkMiddle() { return trunkMiddle; }, CREEK, TRUNK, CELLAR, ROD };
