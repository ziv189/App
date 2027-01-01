// The south and the bottom of the forest: Curtain Rod, Thread Count, Under the Bed and what the creek leads to.

import { bareSea, lane, pillow, strip } from './closet-tools.js';

const RAD = Math.PI / 180;
const CREEK = [[1540, 930], [1509, 988], [1480, 1046], [1450, 1090], [1414, 1122], [1380, 1144], [1340, 1158], [1306, 1168]];
const TRUNK = 104; // meters down the creek to where the spruce fell across it
const CELLAR = 226;

// Thread Count: 400 m of trees planted far too close, and one line through them that can be read.
const THREAD = [[1806, 1068], [1434, 1158]];
const LONG = Math.hypot(THREAD[1][0] - THREAD[0][0], THREAD[1][1] - THREAD[0][1]);
/** Which way it goes. */
const WAY = 180 + Math.atan2(THREAD[0][0] - THREAD[1][0], THREAD[1][1] - THREAD[0][1]) / RAD;
const bend = (s) => 6.5 * Math.sin((Math.max(0, s - 20) / 195) * Math.PI * 2);

// Curtain Rod: planks on posts through the trees, 1 to 3 m up, the way people build them for bicycles.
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
  // Snow banks on both sides make the last bit of a tunnel under the trunk.
  const wall = (pen) => pen.lineToHeight(1.4, 34).line(1.4, 0).lineToHeight(0, -46);
  const part = creek.along(TRUNK - 22, TRUNK + 18);
  k.sweep({ name: 'the left bank', path: part, step: 2, from: -9.4, made: 'powder', fade: 9, section: wall });
  k.sweep({ name: 'the right bank', path: part.slice().reverse(), step: 2, from: -9.4, made: 'powder', fade: 9, section: wall });
  // The roof is only there to look at: snow on the branches, and the branches.
  for (let i = 0; i < 4; i++) k.box({ ...at(TRUNK - 13 + i * 7.5), long: 6.2, wide: 9.5, high: 0.9 - (i % 2) * 0.25, on: 3.9, tone: 'snow' });
  // The spruce itself lies across from the right bank to the left one. It can be slid, and it can be ridden under.
  const end = (s, t) => [...creek.point(s, t).slice(0, 2), 0.75];
  k.rail({ name: 'the fallen spruce', kind: 'log', wide: 0.6, points: [end(TRUNK - 12, 9.5), end(TRUNK + 10, -9.5)] });
  k.lump({ name: 'the way onto the spruce', ...at(TRUNK - 15.5, 11.6), long: 4.5, wide: 2.2, high: 0.9, kind: 'hill' });
  k.box({ ...at(TRUNK - 14.5, 12, 45), long: 0.7, wide: 2.8, high: 2.6, tone: 'wood' }); // its roots
  // Where the creek shows through.
  const wet = (s, t, long) => k.field({ name: 'the creek', ...at(s, t), long, wide: 1.5, raise: (a, b, y) => y, made: 'water' });
  wet(TRUNK - 30, 1.2, 9);
  wet(TRUNK, -1.6, 12);
  wet(TRUNK + 34, 1, 10);
  wet(TRUNK + 74, -1.2, 9);
  // Small steps in the bed, so that it never gets boring on the way down.
  for (const [s, t] of [[TRUNK + 30, -1], [TRUNK + 56, 1], [TRUNK + 82, 0]]) k.lump({ name: 'a stone in the creek', ...at(s, t), long: 4.5, wide: 4, high: 0.7, kind: 'hill', drawn: false });
  k.start('bed', {
    ...at(TRUNK - 62), speed: 6, end: 105,
    lines: ['Through the tunnel, along the creek.', 'Over the top: slide the spruce from bank to bank.', 'Swing from one bank to the other all the way down.', 'Then go back and follow the creek.'],
  });
  k.sign({ ...at(TRUNK - 44, 9), text: 'Under the Bed', number: 29 });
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
  parts.forEach(([long, up], i) => {
    const fall = (sea - snow(s + long) - up) / long;
    const tilt = Math.atan(fall) / RAD;
    k.block({ name: 'the rod', ...at(s + long / 2), long, wide, tilt, made: 'wood', top: sea - (long / 2) * fall });
    for (const u of [0.25, 0.8]) for (const t of [-1, 1]) k.box({ ...at(s + long * u, t * (wide / 2 - 0.12)), long: 0.14, wide: 0.14, high: Math.max(0.2, sea - long * u * fall - snow(s + long * u) - 0.1), tone: 'wood' });
    s += long;
    sea -= long * fall;
    if (i === parts.length - 1) return;
    // A gap, and a short plank with snow on it that comes up to meet whoever is late.
    const gap = 2.4;
    const plank = 2.4;
    sea -= 0.8;
    k.block({ name: 'the rod', ...at(s + gap + plank / 2), long: plank + 0.05, wide: wide + 0.3, tilt: -4, made: 'powder', top: sea - (plank / 2) * Math.tan(4 * RAD) });
    s += gap + plank;
    wide = Math.max(1.5, wide - 0.5);
  });
  k.clear({ path: [at(-4), at(s + 6)].map((p) => [p.x, p.z]), half: 3.4 });
  k.clear({ path: [at(s), at(s + 26)].map((p) => [p.x, p.z]), half: 8 });
  const m = at(60);
  k.extra({
    key: 'rod', name: 'Curtain Rod', x: Math.round(m.x), z: Math.round(m.z),
    text: 'Planks on posts through the trees, 1 to 3 m up, with four gaps and no railing.',
  });
  k.start('rod', {
    ...at(-2), speed: 8, end: Math.round(s + 6),
    lines: ['All five planks and the drop at the end, 3 m.', 'Hop off on either side whenever you have had enough. It is soft.', 'Slalom underneath it, between the posts.'],
  });
  k.sign({ ...at(8, -5), text: 'Curtain Rod' });
  return at(s + 26);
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
