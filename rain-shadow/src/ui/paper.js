// Odile Marsh's map of 1951 (p.27, p.61, p.71), redrawn in ink. She had only a pen, but every line of it is asked from
// the ground you ski on, so whatever lies wrong in the game lies wrong on paper as well.
//
// She drew the dunes with their steep sides facing east. Everyone says that was a mistake. Leave it that way.

import { makeRandom } from '../sim/random.js';
import { clearings, forest } from '../sim/land/forest.js';
import { DRY_HOLLIS, gx, gz, HOLLIS, mapX, mapZ, RIVER, ROCKS } from '../sim/land/map.js';
import { ground, groomed, ridgeLine, rock, snowLine } from '../sim/land/mountain.js';
import { noise } from '../sim/land/noise.js';
import { lifts } from '../sim/land/places.js';
import { pieces } from '../sim/land/pieces.js';
import { calm, trace } from './sheet/contours.js';
import { legs, makePen, tone } from './sheet/pen.js';

/** Meters of blank paper around the 6,000 by 4,000 of the map, for letters and numbers. */
export const EDGE = { left: 150, top: 130, right: 45, bottom: 45 };
export const WIDE = EDGE.left + 6000 + EDGE.right;
export const HIGH = EDGE.top + 4000 + EDGE.bottom;

const SNOW = 'rgb(250 246 236)'; // as white as this paper gets
const STEP = 50; // meters between two looks at the ground. Coarse, like her walks up there
const COLS = 6000 / STEP + 1;
const ROWS = 4000 / STEP + 1;

/**
 * `letters` are the words that will stand on the drawing: { text, size, X, Z, turn, lower, align }, in meters. Nothing is
 * drawn through them and no tree stands on them. The page writes them itself, but for those with `ink`, which is how
 * strong. `corner` is where the name of the mountain stands.
 */
export function drawMap(canvas, { wide, sharp = 1, letters = [], corner = null }) {
  const size = (wide * sharp) / WIDE; // pixels for a meter
  canvas.width = Math.round(WIDE * size);
  canvas.height = Math.round(HIGH * size);
  const g = canvas.getContext('2d');
  g.setTransform(size, 0, 0, size, EDGE.left * size, EDGE.top * size);
  const pen = makePen(g, makeRandom(1951));
  const open = around(letters);

  g.save();
  g.beginPath();
  g.rect(0, 0, 6000, 4000);
  g.clip();
  grid(pen);
  contours(pen);
  runs(pen);
  river(pen);
  woods(pen, open);
  hem(pen, open);
  ridge(pen);
  built(pen);
  salt(pen, open);
  houses(pen);
  train(pen);
  // Lines stop short of letters. What is rubbed out here, the sand below fills again.
  g.globalCompositeOperation = 'destination-out';
  for (const l of letters) pen.word(l.text, l.X, l.Z, l.size, { ...l, bold: 34 });
  g.globalCompositeOperation = 'destination-over';
  stain(pen);
  g.restore();
  lines(pen);
  frame(pen);
  for (const l of letters) if (l.ink) pen.word(l.text, l.X, l.Z, l.size, { ...l, color: tone(l.ink), bold: 2.4 });
  if (corner) north(pen, corner);
}

/** Answers whether a point on the map is clear of all letters. It looks at a small picture of them. */
function around(letters) {
  const SMALL = 1 / 10; // pixels for a meter
  const look = document.createElement('canvas');
  look.width = 6000 * SMALL;
  look.height = 4000 * SMALL;
  const g = look.getContext('2d', { willReadFrequently: true });
  g.scale(SMALL, SMALL);
  const pen = makePen(g);
  for (const l of letters) pen.word(l.text, l.X, l.Z, l.size, { ...l, bold: 70 });
  const { data } = g.getImageData(0, 0, look.width, look.height);
  return (x, z) => !(data[(Math.floor(z * SMALL) * look.width + Math.floor(x * SMALL)) * 4 + 3] > 40);
}

// -------------------------------------------------------------------------------------------- the ground

function grid(pen) {
  const color = tone(0.13);
  for (let x = 500; x < 6000; x += 500) pen.strokes([x, 0, x, 4000], { wide: 3, color });
  for (let z = 500; z < 4000; z += 500) pen.strokes([0, z, 6000, z], { wide: 3, color });
}

function contours(pen) {
  let net = new Float32Array(COLS * ROWS);
  for (let j = 0, k = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++, k++) net[k] = ground(gx(i * STEP), gz(j * STEP)) + 2260;
  net = calm(net, COLS, ROWS);
  const steep = [];
  for (let high = 1950; high < 2950; high += 50) {
    const main = high % 200 === 0;
    for (const points of trace(net, COLS, ROWS, high)) {
      if (points.length < 5) continue;
      const line = points.map(([i, j]) => [i * STEP, j * STEP]);
      pen.line(line, { wide: main ? 6.5 : 4, color: tone(main ? 0.46 : 0.3) });
      combs(line, steep);
    }
  }
  pen.strokes(steep, { wide: 3.6, color: tone(0.36) });
}

const slope = { dx: 0, dz: 0 };

/** Where it is too steep for snow to rest, short strokes hang down from the line like a comb. */
function combs(line, list) {
  const fine = legs(line, 21);
  for (const [x, z] of fine) {
    if (x < 1300 || x > ridgeLine(z) - 30) continue;
    ground(gx(x), gz(z), slope);
    const steep = Math.hypot(slope.dx, slope.dz);
    if (steep < 0.55 || forest(gx(x), gz(z)) > 0.25) continue;
    const long = Math.min(44, 14 + 90 * (steep - 0.55));
    list.push(x, z, x - (slope.dx / steep) * long, z - (slope.dz / steep) * long);
  }
}

/** Groomed snow: two thin lines with nothing between them. */
function runs(pen) {
  const step = 12;
  const cols = Math.floor(3300 / step);
  const rows = Math.floor(4000 / step);
  const net = new Float32Array(cols * rows);
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) net[k] = groomed(gx(i * step), gz(j * step));
  const { g } = pen;
  g.fillStyle = SNOW;
  for (const points of trace(net, cols, rows, 0)) {
    if (points.length < 12) continue;
    const some = points.filter((_, i) => i % 3 === 0 || i === points.length - 1).map(([i, j]) => [i * step, j * step]);
    g.beginPath();
    some.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    g.fill();
    pen.line(some, { wide: 4, color: tone(0.6), shake: 3 });
  }
}

function river(pen) {
  const at = (z) => {
    const u = Math.min(RIVER.length - 1.001, Math.max(0, z / 200));
    const i = Math.floor(u);
    return RIVER[i] + (RIVER[i + 1] - RIVER[i]) * (u - i);
  };
  for (const off of [-19, 19]) {
    const bank = [];
    for (let z = 0; z <= 4000; z += 50) bank.push([at(z) + off, z]);
    pen.line(bank, { wide: 7, color: tone(0.8), shake: 5 });
  }
  for (let z = 40; z < 3950; z += pen.between(90, 190)) {
    const flow = [];
    const off = pen.between(-8, 8);
    for (let a = 0; a <= 90; a += 30) flow.push([at(z + a) + off, z + a]);
    pen.line(flow, { wide: 3.5, color: tone(0.5), shake: 3 });
  }
}

/** Her spruces, back to front so each one stands in front of the last. */
function woods(pen, open) {
  const { g } = pen;
  const trees = [];
  for (let z = 10; z < 4030; z += 38) {
    for (let x = 250; x < 3300; x += 46) {
      const a = x + pen.between(0, 46);
      const b = z + pen.between(0, 38);
      const thick = forest(gx(a), gz(b));
      if (pen.between(0, 1) > thick * 1.05 || thick < 0.12 || !open(a, b) || !open(a, b - 30)) continue;
      if (groomed(gx(a), gz(b - 10)) > -16 || rock(a, b) > 0.2 || cleared(gx(a), gz(b - 8))) continue;
      trees.push([a, b, pen.between(36, 54)]);
    }
  }
  trees.sort((p, q) => p[1] - q[1]);
  const paper = tone(0);
  const light = tone(0.4);
  const dark = tone(0.6);
  for (const [x, z, h] of trees) {
    const w = h * 0.3;
    g.fillStyle = paper;
    g.strokeStyle = light;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(x - w, z);
    g.lineTo(x, z - h);
    g.lineTo(x + w, z);
    g.fill();
    g.stroke();
    g.strokeStyle = dark;
    g.lineWidth = 6.5;
    g.beginPath();
    g.moveTo(x + 1, z - h + 3);
    g.lineTo(x + w, z);
    g.stroke();
  }
}

const cleared = (x, z) => clearings.some((c) => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && c.inside(x, z));

/** Sand is the darker half of the sheet, as if somebody had spilled tea over it. */
function stain(pen) {
  const { g } = pen;
  const edge = [];
  for (let z = -10; z <= 4010; z += 25) edge.push([snowLine(z) + 10, z]);
  g.fillStyle = 'rgb(231 216 184)';
  g.beginPath();
  edge.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
  g.lineTo(6010, 4010);
  g.lineTo(6010, -10);
  g.fill();
}

/** The line where snow becomes sand, sewn with a running stitch, and the sand below it. */
function hem(pen, open) {
  const list = [];
  for (let z = 6; z < 4000; z += 46) list.push(snowLine(z), z, snowLine(z + 27), z + 27);
  pen.strokes(list, { wide: 8, color: tone(0.85) });
  const sand = [];
  for (let n = 0; n < 5200; n++) {
    const z = pen.between(5, 3995);
    const off = pen.between(0, 1) ** 2.1 * 1500;
    const x = snowLine(z) + 22 + off;
    if (!open(x, z)) continue;
    sand.push(x, z, pen.between(1.8, 3.6));
  }
  pen.dots(sand, tone(0.5));
}

// ------------------------------------------------------------------------------------------- rock and sand

/** Map x of the highest point between the two sides, every 25 m. */
function highest() {
  const crest = [];
  for (let z = 0; z <= 4000; z += 25) {
    let best = -Infinity;
    let at = 0;
    const middle = ridgeLine(z);
    for (let x = middle - 180; x <= middle + 200; x += 10) {
      const y = ground(gx(x), gz(z));
      if (y > best) {
        best = y;
        at = x;
      }
    }
    crest.push([at, z]);
  }
  return crest.map(([, z], i) => {
    let sum = 0;
    let all = 0;
    for (let k = Math.max(0, i - 3); k <= Math.min(crest.length - 1, i + 3); k++, all++) sum += crest[k][0];
    return [sum / all, z];
  });
}

function ridge(pen) {
  const crest = highest();
  const fall = [];
  for (let z = 8; z < 4000; z += 15) {
    const x = crest[Math.round(z / 25)][0] + 10;
    const long = pen.between(50, 150);
    fall.push(x, z, x + long, z + pen.between(0, 18));
  }
  pen.strokes(fall, { wide: 4, color: tone(0.55) });
  rocks(pen);
  pen.line(crest.filter((_, i) => i % 2 === 0), { wide: 13, color: tone(0.95), shake: 7, press: 0.5 });
}

/** The ribs between the chutes: rough stone, lit from above, with cracks across it. */
function rocks(pen) {
  const { g } = pen;
  for (const [from, to, middle, wide] of ROCKS) {
    const top = [];
    const foot = [];
    for (let x = from, n = 0; x < to; x += pen.between(13, 24), n++) {
      const u = (x - from) / (to - from);
      const half = wide * 0.5 * Math.min(1, 0.25 + u * 7, 0.2 + (1 - u) * 6);
      const mid = middle + 7 * Math.sin(x / 47);
      top.push([x + pen.between(-4, 4), mid - half * (n % 2 ? pen.between(0.95, 1.2) : pen.between(0.6, 0.85))]);
      foot.push([x + pen.between(-4, 4), mid + half * (n % 2 ? pen.between(0.9, 1.1) : pen.between(0.66, 0.86))]);
    }
    const shape = [...top, [to + 4, middle], ...foot.slice().reverse()];
    g.beginPath();
    shape.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    g.closePath();
    g.fillStyle = tone(0.24);
    g.fill();
    g.strokeStyle = tone(0.8);
    g.lineWidth = 4.5;
    g.stroke();
    g.lineWidth = 8.5;
    g.beginPath();
    foot.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    g.stroke();
    const cracks = [];
    for (let i = 1; i < foot.length - 1; i++) {
      const [x, z] = foot[i];
      const long = (z - top[i][1]) * pen.between(0.3, 0.75);
      cracks.push(x, z, x - pen.between(4, 13), z - long);
    }
    pen.strokes(cracks, { wide: 4.2, color: tone(0.72) });
  }
}

/** What was built there and is big enough to see from up here: dunes, spines, cliffs, pipes. */
function built(pen) {
  for (const p of pieces) {
    if (p.dune || (p.kind === 'field' && isSand(p))) for (const line of crestsOf(p)) dune(pen, line);
    if (!p.curve) continue;
    const c = p.curve;
    const points = [];
    for (let i = 0; i < c.count; i += Math.max(1, Math.round(20 / c.step))) points.push([mapX(c.x[i]), mapZ(c.z[i]), c.rest[i][0], c.fx[i], c.fz[i]]);
    if (p.kind === 'ridge') dune(pen, points);
    else if (p.kind === 'cliff') cliff(pen, points, p.drop);
    else if (p.kind === 'pipe' && points.length > 2) {
      for (const side of [-15, 15]) pen.line(points.map(([x, z, , fx, fz]) => [x - fz * side, z + fx * side]), { wide: 6, color: tone(0.85), shake: 2 });
    }
  }
}

/** One crest: a strong line, a thin one at the foot on the west, and the steep side hatched, on the east. See the top of this file. */
function dune(pen, points) {
  const most = Math.max(...points.map((p) => p[2]));
  if (most < 2.5) return;
  const hatch = [];
  const foot = [];
  for (const [x, z, high, fx, fz] of points) {
    // Of the two sides of a crest, the one that looks more to the east.
    const side = -fz + 0.35 * fx > 0 ? 1 : -1;
    const ox = -fz * side;
    const oz = fx * side;
    const long = high * 1.35 * pen.between(0.8, 1.05);
    if (long > 9) hatch.push(x + ox * 6, z + oz * 6, x + ox * long + 4, z + oz * long + 6);
    foot.push([x - ox * high * 1.5, z - oz * high * 1.5]);
  }
  pen.strokes(hatch, { wide: 4.5, color: tone(0.62) });
  if (most > 12) pen.line(foot, { wide: 4.5, color: tone(0.55), shake: 5 });
  pen.line(points, { wide: Math.min(9.5, 3.4 + most * 0.1), color: tone(0.92), shake: 5, press: 0.5 });
}

const isSand = (p) => mapX(p.x0) > snowLine(mapZ((p.z0 + p.z1) / 2));

/** The crests of dunes that are a formula and not a line: the high points of every row, joined from row to row. */
function crestsOf(p) {
  const wide = 5;
  const high = 4; // meters. Anything lower is a ripple from up here
  const lines = [];
  for (let z = p.z0 + 7; z < p.z1; z += 14) {
    const row = [];
    for (let x = p.x0; x <= p.x1; x += wide) {
      const floor = ground(x, z);
      row.push(p.at(x, z, floor) - floor);
    }
    let top = 0; // the highest since the last dip
    let dip = 0;
    for (let i = 1; i < row.length; i++) {
      if (row[i] > row[top]) top = i;
      if (row[top] > high && (row[i] < row[top] * 0.6 || i === row.length - 1)) {
        const x = mapX(p.x0 + top * wide);
        const point = [x, mapZ(z), row[top], 0, -1]; // as if drawn from south to north
        const line = lines.find((l) => l.at(-1)[1] > mapZ(z) - 30 && Math.abs(l.at(-1)[0] - x) < 24);
        line ? line.push(point) : lines.push([point]);
        dip = i;
        while (dip + 1 < row.length && row[dip + 1] <= row[dip]) dip++;
        top = i = dip;
      }
    }
  }
  return lines.filter((l) => l.length > 3);
}

/** An edge, and teeth on the side where it goes down. */
function cliff(pen, points, drop) {
  const teeth = [];
  const long = 9 + drop * 1.6;
  for (const [x, z, , fx, fz] of points) teeth.push(x, z, x - fz * long, z + fx * long);
  pen.strokes(teeth, { wide: 5, color: tone(0.8) });
  pen.line(points, { wide: 8, color: tone(0.95), shake: 3 });
}

function salt(pen, open) {
  const list = [];
  for (let n = 0; n < 210; n++) {
    const z = pen.between(30, 3980);
    const edge = z < 2670 ? 5700 : 4760;
    const x = pen.between(edge, 5960);
    const long = pen.between(14, 44);
    if (open(x, z) && open(x + long, z)) list.push(x, z, x + long, z);
  }
  pen.strokes(list, { wide: 3.5, color: tone(0.3) });
}

// ------------------------------------------------------------------------------------------ what people built

function houses(pen) {
  const { g } = pen;
  for (const [x, z, wide, high, turn] of [...HOLLIS, ...DRY_HOLLIS]) {
    g.save();
    g.translate(x, z);
    g.rotate((turn * Math.PI) / 180);
    const w = wide * 0.55;
    const h = high * 0.55;
    g.fillStyle = tone(0);
    g.strokeStyle = tone(0.8);
    g.lineWidth = 4.5;
    g.beginPath();
    g.rect(-w, -h, w * 2, h * 2);
    g.fill();
    g.stroke();
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(w, -h);
    g.lineTo(w, h);
    g.lineTo(-w, h);
    g.stroke();
    g.restore();
  }
}

/** The Nine Minute: track, tunnel, track, and the siding to the pond. */
function train(pen) {
  const { g } = pen;
  const track = (points) => {
    pen.line(legs(points), { wide: 9, color: tone(0.95), shake: 2 });
    const ties = [];
    const fine = legs(points, 30);
    for (let i = 1; i < fine.length; i++) {
      const dx = fine[i][0] - fine[i - 1][0];
      const dz = fine[i][1] - fine[i - 1][1];
      const l = Math.hypot(dx, dz);
      ties.push(fine[i][0] - (dz / l) * 13, fine[i][1] + (dx / l) * 13, fine[i][0] + (dz / l) * 13, fine[i][1] - (dx / l) * 13);
    }
    pen.strokes(ties, { wide: 5, color: tone(0.95) });
  };
  track([[730, 2100], [1020, 2120]]);
  track([[4400, 2760], [4985, 2840]]);
  track([[4400, 2760], [4480, 2748], [4540, 2690], [4570, 2590], [4575, 2450]]);
  const tunnel = legs([[1020, 2120], [4400, 2760]], 44);
  const dash = [];
  for (let i = 0; i < tunnel.length - 1; i += 1) dash.push(tunnel[i][0] + 8, tunnel[i][1] + 1.5, tunnel[i][0] + 30, tunnel[i][1] + 5.6);
  pen.strokes(dash, { wide: 8, color: tone(0.9) });
  g.fillStyle = tone(0.28, 'pink');
  g.strokeStyle = tone(0.95, 'pink');
  g.lineWidth = 8;
  g.beginPath();
  g.ellipse(4498, 2350, 52, 88, 0.06, 0, 7);
  g.fill();
  g.stroke();
}

/** Lifts are the only thing she drew in red. */
function lines(pen) {
  for (const l of lifts) {
    const color = tone(0.95, 'red');
    const points = legs([[l.X, l.Z], [l.toX, l.toZ]], 130);
    pen.line(points, { wide: 8, color, shake: 2.5, press: 0.2 });
    pen.dots([l.X, l.Z, 13, l.toX, l.toZ, 13], color);
  }
}

function frame(pen) {
  const { g } = pen;
  const color = tone(0.9);
  const around = (by, wide) => {
    pen.line(legs([[-by, -by], [6000 + by, -by]], 400), { wide, color, shake: 3 });
    pen.line(legs([[6000 + by, -by], [6000 + by, 4000 + by]], 400), { wide, color, shake: 3 });
    pen.line(legs([[6000 + by, 4000 + by], [-by, 4000 + by]], 400), { wide, color, shake: 3 });
    pen.line(legs([[-by, 4000 + by], [-by, -by]], 400), { wide, color, shake: 3 });
  };
  around(0, 7);
  g.fillStyle = color;
  g.font = '600 66px Overpass, sans-serif';
  g.textAlign = 'center';
  for (let i = 0; i < 12; i++) g.fillText('ABCDEFGHIJKL'[i], 250 + i * 500, -36);
  for (let j = 0; j < 8; j++) g.fillText(String(j + 1), -66, 274 + j * 500);
}

/** An arrow that says where north is, in the corner with the name of the mountain. */
function north(pen, { X, Z }) {
  const color = tone(0.95);
  const x = X + 440;
  pen.line(legs([[x, Z + 430], [x + 4, Z + 272]], 40), { wide: 6, color, shake: 2 });
  pen.strokes([x + 4, Z + 268, x - 20, Z + 314, x + 4, Z + 268, x + 27, Z + 313], { wide: 6, color });
  pen.word('N', x + 58, Z + 384, 92, { color, bold: 1.5 });
}
