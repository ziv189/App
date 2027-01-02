// The park from close up, in the same ink as the mountain (paper.js). Nothing of it is drawn by hand: every jump, rail,
// pipe and tree is asked from the ground you ski on. So whatever somebody builds is on the map the next time it is opened.

import { makeRandom } from '../sim/random.js';
import { clearings, forest } from '../sim/land/forest.js';
import { gx, gz, mapX, mapZ } from '../sim/land/map.js';
import { ground, groomed } from '../sim/land/mountain.js';
import { lifts } from '../sim/land/places.js';
import { pieces } from '../sim/land/pieces.js';
import { rails } from '../sim/land/rails.js';
import { calm, trace } from './sheet/contours.js';
import { CLOSE } from './sheet/park.js';
import { legs, makePen, tone } from './sheet/pen.js';
import { LEVELS, PARK } from './sheet/zones.js';

const { x0, z0, x1, z1 } = PARK;
const SNOW = 'rgb(250 246 236)';
const FINE = 1 / 3.2; // the pen of the mountain's map, which shows three times as much
const LANES = { firstbite: /^First Bite/, starters: /^Starters/, mains: /^Main Course/, flambe: /^Flambé/ };
const WASH = { green: 'rgb(150 178 120 / 0.5)', blue: 'rgb(120 156 204 / 0.5)', red: 'rgb(208 120 112 / 0.42)', black: 'rgb(70 78 88 / 0.34)' };

const inFrame = (p, by = 0) => mapX(p.x1) > x0 - by && mapX(p.x0) < x1 + by && mapZ(p.z1) > z0 - by && mapZ(p.z0) < z1 + by;

/** The same as `drawMap`. */
export function drawPark(canvas, { wide, sharp = 1, letters = [], corner = null }) {
  const size = (wide * sharp) / CLOSE.wide; // pixels for a meter
  const { edge } = CLOSE;
  canvas.width = Math.round(CLOSE.wide * size);
  canvas.height = Math.round((z1 - z0 + edge.top + edge.bottom) * size);
  const g = canvas.getContext('2d');
  g.setTransform(size, 0, 0, size, (edge.left - x0) * size, (edge.top - z0) * size);
  const pen = makePen(g, makeRandom(1951));
  const open = around(letters);

  g.save();
  g.beginPath();
  g.rect(x0, z0, x1 - x0, z1 - z0);
  g.clip();
  contours(pen);
  runs(pen);
  lanes(g);
  woods(pen, open);
  walls(pen);
  for (const p of pieces) if (p.lip && p.frame && inFrame(p)) jump(pen, p);
  for (const r of rails) if (inFrame(r)) steel(pen, r);
  for (const p of pieces) if (p.kind === 'block' && inFrame(p)) hut(pen, p);
  for (const l of lifts) {
    pen.line(legs([[l.X, l.Z], [l.toX, l.toZ]], 60), { wide: 2.6, color: tone(0.95, 'red'), shake: 1, press: 0.2 });
    pen.dots([l.X, l.Z, 5, l.toX, l.toZ, 5], tone(0.95, 'red'));
  }
  g.globalCompositeOperation = 'destination-out';
  for (const l of letters) pen.word(l.text, l.X, l.Z, l.size, { ...l, bold: 11 });
  g.globalCompositeOperation = 'source-over';
  g.restore();
  frame(pen);
  if (corner) downhill(pen, corner);
}

/** Is this point clear of all letters? */
function around(letters) {
  const SMALL = 0.25;
  const look = document.createElement('canvas');
  look.width = (x1 - x0) * SMALL;
  look.height = (z1 - z0) * SMALL;
  const g = look.getContext('2d', { willReadFrequently: true });
  g.setTransform(SMALL, 0, 0, SMALL, -x0 * SMALL, -z0 * SMALL);
  const pen = makePen(g);
  for (const l of letters) pen.word(l.text, l.X, l.Z, l.size, { ...l, bold: 26 });
  const { data } = g.getImageData(0, 0, look.width, look.height);
  return (x, z) => !(data[(Math.floor((z - z0) * SMALL) * look.width + Math.floor((x - x0) * SMALL)) * 4 + 3] > 40);
}

/** A net over the whole frame: f(x, z) in the game's meters, every `step` meters. */
function net(step, f) {
  const cols = Math.ceil((x1 - x0) / step) + 1;
  const rows = Math.ceil((z1 - z0) / step) + 1;
  const values = new Float32Array(cols * rows);
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) values[k] = f(gx(x0 + i * step), gz(z0 + j * step));
  return { cols, rows, values, at: ([i, j]) => [x0 + i * step, z0 + j * step] };
}

function contours(pen) {
  const n = net(16, (x, z) => ground(x, z) + 2260);
  const values = calm(calm(n.values, n.cols, n.rows), n.cols, n.rows);
  for (let high = 1700; high < 2700; high += 10) {
    const main = high % 50 === 0;
    for (const points of trace(values, n.cols, n.rows, high)) {
      if (points.length > 6) pen.line(points.map(n.at), { wide: main ? 1.7 : 1.1, color: tone(main ? 0.34 : 0.2), shake: 1 });
    }
  }
}

function runs(pen) {
  const n = net(6, groomed);
  const { g } = pen;
  g.fillStyle = SNOW;
  const lines = trace(n.values, n.cols, n.rows, 0).filter((l) => l.length > 14).map((l) => l.filter((_, i) => i % 3 === 0 || i === l.length - 1).map(n.at));
  // All of them in one go, so that an island of forest in the snow stays one.
  g.beginPath();
  for (const l of lines) l.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
  g.fill('evenodd');
  for (const l of lines) pen.line(l, { wide: 1.4, color: tone(0.42), shake: 1.2 });
}

/** The four lanes, each in a thin wash of the color that its flags have. */
function lanes(g) {
  for (const key in LANES) {
    const list = pieces.filter((p) => p.lip && LANES[key].test(p.name));
    if (!list.length) continue;
    const from = Math.max(...list.map((p) => mapX(p.x1))) + 16;
    const to = Math.min(...list.map((p) => mapX(p.x0))) - 10;
    const middle = list.reduce((sum, p) => sum + mapZ(p.lip.z), 0) / list.length;
    const half = Math.max(...list.map((p) => (p.z1 - p.z0) / 2)) + 2;
    g.fillStyle = WASH[LEVELS[key]];
    g.beginPath();
    g.roundRect(to, middle - half, from - to, half * 2, half * 0.7);
    g.fill();
  }
}

const cleared = (x, z) => clearings.some((c) => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && c.inside(x, z));

function woods(pen, open) {
  const { g } = pen;
  const trees = [];
  for (let z = z0 + 4; z < z1 + 14; z += 17) {
    for (let x = x0; x < x1; x += 20) {
      const a = x + pen.between(0, 20);
      const b = z + pen.between(0, 17);
      const thick = forest(gx(a), gz(b));
      if (pen.between(0, 1) > thick * 1.1 || thick < 0.1 || groomed(gx(a), gz(b - 4)) > -5 || cleared(gx(a), gz(b - 3))) continue;
      if (a > x1 - 2 || b > z1 - 2 || !open(a, b) || !open(a, b - 12)) continue;
      trees.push([a, b, pen.between(14, 23)]);
    }
  }
  trees.sort((p, q) => p[1] - q[1]);
  g.lineJoin = 'round';
  for (const [x, z, h] of trees) {
    const w = h * 0.3;
    g.fillStyle = tone(0);
    g.strokeStyle = tone(0.26);
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(x - w, z);
    g.lineTo(x, z - h);
    g.lineTo(x + w, z);
    g.fill();
    g.stroke();
    g.strokeStyle = tone(0.42);
    g.lineWidth = 2.1;
    g.beginPath();
    g.moveTo(x + 0.4, z - h + 1);
    g.lineTo(x + w, z);
    g.stroke();
  }
}

/** Pipes with teeth that point into them, and ridges with their lee side hatched. */
function walls(pen) {
  for (const p of pieces) {
    if (!p.curve || !inFrame(p) || mapX(p.x0) > 2250 || (p.kind !== 'pipe' && p.kind !== 'ridge' && p.kind !== 'sweep')) continue;
    const c = p.curve;
    const points = [];
    for (let i = 0; i < c.count; i += Math.max(1, Math.round(5 / c.step))) points.push([mapX(c.x[i]), mapZ(c.z[i]), c.fx[i], c.fz[i]]);
    if (points.length < 3) continue;
    if (p.kind === 'pipe') {
      const half = p.marks?.lip?.s ?? 11;
      const teeth = [];
      for (const side of [-half, half]) {
        const rim = points.map(([x, z, fx, fz]) => [x - fz * side, z + fx * side]);
        pen.line(rim, { wide: 3.4, color: tone(0.95), shake: 0.6 });
        points.forEach(([, , fx, fz], i) => teeth.push(rim[i][0], rim[i][1], rim[i][0] + fz * side * 0.42, rim[i][1] - fx * side * 0.42));
      }
      pen.strokes(teeth, { wide: 1.4, color: tone(0.6) });
    } else if (p.kind === 'ridge') {
      const teeth = [];
      for (const [x, z, fx, fz] of points) teeth.push(x, z, x - fz * 9, z + fx * 9, x, z, x + fz * 9, z - fx * 9);
      pen.strokes(teeth, { wide: 1.2, color: tone(0.5) });
      pen.line(points, { wide: 2.6, color: tone(0.9), shake: 0.8 });
    } else pen.line(points, { wide: 1.5, color: tone(0.5), shake: 1 });
  }
}

/** A jump from above: the ramp, its lip, and the way you fly to where the landing begins. Small ones are drawn a little larger. */
function jump(pen, p) {
  const { g } = pen;
  const { fx, fz } = p.frame;
  const X = mapX(p.lip.x);
  const Z = mapZ(p.lip.z);
  const half = Math.max(5, Math.min(12, (p.z1 - p.z0) * 0.2));
  const at = (s, t) => [X + fx * s - fz * t, Z + fz * s + fx * t];
  const gap = p.gap ?? 10;
  const back = -Math.max(8, Math.min(18, gap * 0.45));
  g.fillStyle = tone(0.34);
  g.beginPath();
  g.moveTo(...at(back, -half * 0.8));
  g.lineTo(...at(0, -half));
  g.lineTo(...at(0, half));
  g.lineTo(...at(back, half * 0.8));
  g.fill();
  const hatch = [];
  const land = Math.max(9, gap * 0.55);
  for (let t = -half * 1.3; t <= half * 1.3; t += 3.4) hatch.push(...at(gap + 1, t), ...at(gap + land * (1 - 0.25 * Math.abs(t / half)), t));
  pen.strokes(hatch, { wide: 1.1, color: tone(0.5) });
  pen.strokes([...at(0, -half), ...at(0, half)], { wide: 3.6, color: tone(1) });
  // The flight, as a thrown line of dashes.
  const dashes = [];
  const side = Math.sign(fx || 1) * Math.min(13, gap * 0.28);
  const way = (u) => at(gap * u, side * 4 * u * (1 - u));
  const many = Math.max(3, Math.round(gap / 5));
  for (let i = 0; i < many; i++) dashes.push(...way(i / many), ...way((i + 0.55) / many));
  pen.strokes(dashes, { wide: 1.4, color: tone(0.85) });
}

function steel(pen, r) {
  if (r.length < 2.5) return;
  const points = Array.from({ length: r.count }, (_, i) => [mapX(r.x[i]), mapZ(r.z[i])]);
  const color = r.kind === 'box' ? tone(0.95, 'orange') : r.kind === 'log' ? 'rgb(120 84 52)' : tone(0.95);
  pen.line(points, { wide: r.kind === 'box' || r.kind === 'log' ? 4.2 : 3, color, shake: 0.3, press: 0.1 });
}

function hut(pen, p) {
  const { g } = pen;
  const { frame: f, long, wide } = p;
  if (!f || !(Math.max(long, wide) > 3)) return;
  const corner = (s, t) => [mapX(f.px(s, t)), mapZ(f.pz(s, t))];
  const box = [corner(-long / 2, -wide / 2), corner(long / 2, -wide / 2), corner(long / 2, wide / 2), corner(-long / 2, wide / 2)];
  g.fillStyle = tone(0.06);
  g.strokeStyle = tone(0.9);
  g.lineWidth = 2;
  g.beginPath();
  box.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
  g.closePath();
  g.fill();
  g.stroke();
}

function frame(pen) {
  const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
  for (let i = 0; i < 4; i++) pen.line(legs([corners[i], corners[i + 1]], 130), { wide: 2.4, color: tone(0.9), shake: 1 });
}

/** Which way is down, and how long a hundred meters are. */
function downhill(pen, { X, Z }) {
  const color = tone(0.9);
  pen.word('downhill', X, Z, 52, { color, bold: 0.8 });
  const at = Z + 26;
  pen.line(legs([[X + 90, at], [X - 90, at]], 30), { wide: 2.2, color, shake: 1 });
  pen.strokes([X - 92, at, X - 74, at - 10, X - 92, at, X - 74, at + 10], { wide: 2.2, color });
  const foot = Z + 72;
  pen.strokes([X - 50, foot, X + 50, foot, X - 50, foot - 6, X - 50, foot + 6, X + 50, foot - 6, X + 50, foot + 6], { wide: 1.8, color });
  pen.word('100 m', X, foot + 40, 34, { color, bold: 0.6 });
}
