// Odile Marsh's map of 1951 (p.27, p.61, p.71), redrawn in ink every time the page loads. The
// whole mountain is on it, but in stage 1 only three places can be reached.
//
// She drew the dunes with their steep sides facing east. Everyone says that was a mistake.
// Leave it that way.

import { makeRandom } from '../sim/random.js';

const random = makeRandom(1951);
const between = (a, b) => a + (b - a) * random();
const n = (v) => v.toFixed(1);

/** A line drawn by hand: a little unsure of itself. */
function wander(points, shake = 1.6) {
  let d = '';
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    d += `${i ? 'L' : 'M'}${n(x + between(-shake, shake))} ${n(y + between(-shake, shake))}`;
  }
  return d;
}

function curve(fn, from, to, step, shake) {
  const points = [];
  for (let t = from; t <= to; t += step) points.push(fn(t));
  return wander(points, shake);
}

function river() {
  const bank = (off) => curve((y) => [34 + off + Math.sin(y / 74) * 9, y], 0, 800, 16, 0.9);
  return bank(0) + bank(11);
}

function forest() {
  let d = '';
  const run = (x, y) => Math.abs(y - (430 + (x - 300) * 0.12)) < 17 || (x > 214 && x < 470 && y > 612 && y < 742) || Math.hypot(x - 142, y - 432) < 74;
  for (let i = 0; i < 620; i++) {
    const x = between(66, 500);
    const y = between(10, 790);
    if (run(x, y) || (x > 390 && random() < 0.55)) continue;
    const h = between(6, 10);
    d += `M${n(x - h * 0.32)} ${n(y)}L${n(x)} ${n(y - h)}L${n(x + h * 0.32)} ${n(y)}`;
  }
  return d;
}

function town(cx, cy, count, spread) {
  let d = '';
  for (let i = 0; i < count; i++) {
    const x = cx + between(-spread, spread);
    const y = cy + between(-spread, spread) * 0.9;
    const w = between(6, 12);
    const h = between(4, 8);
    d += `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
  }
  return d;
}

function slopes() {
  let d = '';
  for (let i = 0; i < 5; i++) {
    const x = 505 + i * 42;
    d += curve((y) => [x + Math.sin(y / (90 + i * 9) + i) * 15 - Math.exp(-(((y - 400) / 150) ** 2)) * (34 - i * 5), y], 8, 792, 22, 0.8);
  }
  return d;
}

function ridge() {
  const edge = (y) => 712 + Math.sin(y / 60) * 7 + Math.sin(y / 23) * 3;
  let d = curve((y) => [edge(y), y], 4, 796, 9, 1.1);
  for (let y = 10; y < 792; y += 8.5) {
    const l = between(20, 52);
    const x = edge(y) + 3;
    d += `M${n(x)} ${n(y)}q${n(l * 0.5)} ${n(between(-1, 3))} ${n(l)} ${n(between(2, 7))}`;
  }
  return d;
}

/** A crescent with its steep side hatched, on the east. See the top of this file. */
function dune(x, y, w, h) {
  const crest = (t) => [x + w * 0.24 * Math.cos(t * 1.35) - w * 0.1, y + (h / 2) * t];
  let d = curve(crest, -1, 1.01, 0.1, 0.8);
  d += curve((t) => [x - w * 0.5 * Math.cos((t * Math.PI) / 2) * 0.98, y + (h / 2) * t], -1, 1.01, 0.12, 0.8);
  for (let t = -0.86; t <= 0.88; t += Math.min(0.12, 9 / h)) {
    const [cx, cy] = crest(t);
    const l = w * 0.34 * (1 - Math.abs(t) * 0.75);
    d += `M${n(cx + 2)} ${n(cy)}l${n(l)} ${n(between(0.5, 3))}`;
  }
  return d;
}

export function drawMap(svg) {
  const ink = (d, width, opacity, more = '') => `<path d="${d}" stroke-width="${width}" opacity="${opacity}" ${more}/>`;
  const word = (x, y, size, text, turn = 0, opacity = 0.62) =>
    `<text x="${x}" y="${y}" font-size="${size}" opacity="${opacity}" text-anchor="middle"${turn ? ` transform="rotate(${turn} ${x} ${y})"` : ''}>${text}</text>`;

  const dunes = dune(1000, 330, 120, 190) + dune(938, 228, 96, 120) + dune(1086, 214, 104, 150) + dune(1006, 128, 84, 110) + dune(908, 372, 44, 74) + dune(1122, 372, 40, 80) + dune(900, 106, 30, 62);
  const steps = [0, 1, 2, 3, 4].map((i) => curve((t) => [820 + i * 14 - t * t * 9, 510 + t * 40], -1, 1, 0.2, 0.6)).join('');

  svg.innerHTML =
    ink(river(), 1.5, 0.6) +
    ink(forest(), 1, 0.42) +
    ink(town(142, 432, 34, 46), 1.1, 0.6) +
    ink(slopes(), 1, 0.24) +
    ink(ridge(), 1.2, 0.55) +
    ink(dunes, 1.2, 0.5) +
    ink(steps, 1.2, 0.5) +
    ink(town(1000, 652, 10, 62), 1.1, 0.5) +
    ink('M906 474c12 0 15 14 13 28s-9 22-15 21s-11-12-10-26s4-23 12-23z', 1.3, 0.55) +
    // the Nine Minute, under everything
    ink(wander([[176, 446], [420, 488], [660, 531], [884, 571]], 0.5), 1.5, 0.7, 'stroke-dasharray="2 8"') +
    // Salt Lick Park: the run from Button Shack, and Pour
    ink('M480 638C452 634 424 642 402 640C380 638 352 634 316 640M480 668C452 664 424 672 402 670C380 668 352 664 316 670', 1.5, 0.9) +
    ink('M413 646v18M409 646v18M391 646v18', 2.2, 1) +
    ink('M480 646h15v15h-15zM479 647l8-8l9 8', 1.8, 1) +
    ink('M489 634c-4-7 5-9 1-16s5-9 2-17', 1.7, 1, 'style="stroke:var(--orange)"') +
    // Short Shift, and the sail beside it
    ink(dune(1000, 508, 34, 66), 1.8, 1) +
    ink('M1040 540v-36M1040 505l22 9l-22 9', 1.8, 1, 'style="stroke:var(--pink)"') +
    word(142, 356, 34, 'Hollis') +
    word(290, 150, 34, 'The Linen Closet') +
    word(590, 224, 32, 'Cold Storage') +
    word(352, 396, 30, 'The Front') +
    word(356, 598, 32, 'Salt Lick Park', 0, 0.85) +
    word(672, 410, 24, 'The Bell') +
    word(812, 300, 30, 'The Sock Drawer', 78) +
    word(1000, 58, 34, 'The Shift') +
    word(1004, 748, 34, 'Dry Hollis') +
    word(560, 498, 21, 'the Nine Minute', 10) +
    word(24, 700, 21, 'Coldwater', -86) +
    word(552, 744, 38, 'Mount Bellwether', 0, 0.9) +
    word(552, 771, 21, 'O. Marsh, 1951', 0, 0.7);
}
