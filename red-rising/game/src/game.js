(() => {
'use strict';
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const W = WORLD_W, H = WORLD_H, A = 'assets/';
const cv = $('#view'), ctx = cv.getContext('2d');
const CH = 384;                       // terrain chunk size in world units
let S = 1;                            // terrain resolution scale
let META = null;
const IMG = {}, PAT = {};
const chunks = new Map();
const TEX_SCALE = { cobble: 0.34, water: 0.8, snow: 0.75, ice: 0.7, rock: 0.7 };
let tick = 0;

const st = { mode: 'title', x: START[0] * W / 100, y: START[1] * H / 100, face: 'down', moving: false, wade: false, animT: 0, attack: -1,
  zoom: 1, dpr: 1, zone: '', near: null, seen: new Set(), keys: {}, joy: null, camX: 0, camY: 0 };

// ---------------------------------------------------------------- helpers ----
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const toWorld = p => [p[0] * W / 100, p[1] * H / 100];
function curve(pctPts, closed) {      // Catmull-Rom spline -> Path2D plus sampled points
  const pts = pctPts.map(toWorld), n = pts.length, path = new Path2D(), out = [];
  const at = i => closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)];
  path.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    path.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p2[0], p2[1]);
    for (let k = 0; k < 10; k++) { const s = k / 10, u = 1 - s;
      out.push([u * u * u * p1[0] + 3 * u * u * s * c1[0] + 3 * u * s * s * c2[0] + s * s * s * p2[0], u * u * u * p1[1] + 3 * u * u * s * c1[1] + 3 * u * s * s * c2[1] + s * s * s * p2[1]]); }
  }
  if (closed) path.closePath(); else out.push(pts[n - 1]);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of out) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return { path, out, bb: [x0, y0, x1, y1] };
}
function inPoly(x, y, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function distLine(x, y, pts) { let best = 1e9; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1];
  const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); if (d < best) best = d; } return best; }
const hits = (bb, x0, y0, x1, y1, pad = 0) => !(bb[2] + pad < x0 || bb[0] - pad > x1 || bb[3] + pad < y0 || bb[1] - pad > y1);

// ------------------------------------------------------------------ world ----
const REG = [], RIV = [], ROAD = [], OBJ = [], BUILD = [], SPOTS = [];
const grid = new Map(), CELL = 500;
const WALL = { w: 0.088 * W, e: 0.926 * W, n: 0.036 * H, s: 0.951 * H };
const region = name => REG.find(r => r.name === name);
const inReg = (name, x, y) => { const r = region(name); return hits(r.bb, x, y, x, y) && inPoly(x, y, r.out); };
function riverAt(x, y, extra = 0) { for (const r of RIV) if (hits(r.bb, x, y, x, y, r.w) && distLine(x, y, r.out) < r.w / 2 + extra) return r; return null; }
function zoneAt(x, y) {
  for (const n of ['north', 'highlands', 'foothills', 'autumn', 'greatwoods', 'marsh']) if (inReg(n, x, y)) return n;
  if (x > W * 0.66 && y > H * 0.24 && y < H * 0.46) return 'hills';
  return y > H * 0.86 ? 'south' : 'plains';
}

function buildWorld() {
  const R = rng(2026);
  for (const r of REGIONS) {
    const c = curve(r.pts, true), blobs = [];
    for (const p of c.out) for (let k = 0; k < 3; k++) blobs.push([p[0] + (R() - 0.5) * 70, p[1] + (R() - 0.5) * 70, 10 + R() * 26]);
    REG.push({ name: r.name, tex: r.tex, path: c.path, out: c.out, bb: [c.bb[0] - 110, c.bb[1] - 110, c.bb[2] + 110, c.bb[3] + 110], blobs });
  }
  for (const r of RIVERS) { const c = curve(r.pts, false); RIV.push({ name: r.name, w: r.w, path: c.path, out: c.out, bb: c.bb }); }
  for (const r of ROADS) { const c = curve(r.pts, false); ROAD.push({ w: r.w, path: c.path, out: c.out, bb: c.bb }); }

  for (const l of LANDMARKS) {
    const [x, y] = toWorld(l.at);
    if (!l.sprite) { SPOTS.push({ place: l.place, x, y, range: 180 }); continue; }
    const size = META.buildings[l.sprite], w = l.w, h = w * size[1] / size[0];
    const b = { t: 'b', img: IMG[l.sprite], x, y, w, h, flip: !!l.flip, tall: true, place: l.place, ground: !!l.ground, sky: !!l.sky };
    if (!l.ground && !l.sky) { b.rx = w * 0.42; b.ry = Math.min(h * 0.24, w * 0.3); b.cy = y - b.ry * 0.9; }
    BUILD.push(b);
    if (l.place) SPOTS.push({ place: l.place, x, y: l.sky ? y : y + 26, range: l.sky ? 260 : Math.max(170, w * 0.5) });
  }

  // scenery
  const N = META.nature;
  const put = (name, x, y, h, solid, tall) => { const r = N[name]; if (!r) return; OBJ.push({ t: 'n', r, x, y, w: r[2] * h / r[3], h, solid: solid || 0, tall: !!tall }); };
  const pick = list => list[Math.floor(R() * list.length)];
  const nearBuilding = (x, y, pad) => BUILD.some(b => !b.sky && Math.abs(x - b.x) < b.w * 0.6 + pad && y > b.y - b.h - pad && y < b.y + 110 + pad) || SPOTS.some(s => Math.hypot(x - s.x, y - s.y) < 90);
  const free = (x, y, pad) => x > WALL.w + 30 && x < WALL.e - 30 && y > WALL.n + 30 && y < WALL.s - 40 && !nearBuilding(x, y, pad) && !riverAt(x, y, 34) && !ROAD.some(r => distLine(x, y, r.out) < r.w / 2 + 34) && Math.hypot(x - st.x, y - st.y) > 160;
  function fill(count, box, test, make, spacing = 0, pad = 30) {
    const placed = []; let tries = 0;
    while (placed.length < count && tries++ < count * 40) {
      const x = (box[0] + R() * (box[2] - box[0])) * W / 100, y = (box[1] + R() * (box[3] - box[1])) * H / 100;
      if (!test(x, y) || !free(x, y, pad)) continue;
      if (spacing && placed.some(p => Math.abs(p[0] - x) < spacing && Math.abs(p[1] - y) < spacing * 0.7)) continue;
      placed.push([x, y]); make(x, y);
    }
  }
  const zone = n => (x, y) => zoneAt(x, y) === n;
  const snowPine = () => pick(['pine4', 'pine5', 'pine6', 'pine7']), greenPine = () => pick(['pine0', 'pine1', 'pine2', 'pine3']);
  fill(230, [9, 3, 93, 13], zone('north'), (x, y) => put(snowPine(), x, y, 170 + R() * 90, 15, true), 95);
  fill(60, [9, 3, 93, 13], zone('north'), (x, y) => put(pick(['rock5', 'rock6', 'rock7', 'bit9', 'bit9']), x, y, 34 + R() * 50, 0), 60);
  fill(80, [19, 11, 73, 42], zone('highlands'), (x, y) => put(greenPine(), x, y, 160 + R() * 80, 15, true), 150, 60);
  fill(55, [19, 11, 73, 42], zone('highlands'), (x, y) => { const h = 44 + R() * 56; put(pick(['rock1', 'rock2', 'rock3', 'rock4']), x, y, h, h * 0.3); }, 120);
  fill(170, [19, 11, 73, 42], zone('highlands'), (x, y) => put(pick(['bit1', 'bit1', 'bit0', 'bit10']), x, y, 30 + R() * 22), 50);
  fill(60, [9, 33, 26, 87], zone('foothills'), (x, y) => { const h = 50 + R() * 60; put(pick(['rock5', 'rock6', 'rock7', 'rock2', 'rock4']), x, y, h, h * 0.3); }, 110);
  fill(55, [9, 33, 26, 87], zone('foothills'), (x, y) => put(R() < 0.5 ? snowPine() : greenPine(), x, y, 160 + R() * 80, 15, true), 130, 50);
  fill(105, [57, 46, 93, 87], zone('greatwoods'), (x, y) => put(pick(['tree2', 'tree2', 'tree4', 'tree1']), x, y, 250 + R() * 110, 26, true), 200, 70);
  fill(40, [65, 54, 87, 75], zone('autumn'), (x, y) => put(pick(['tree0', 'tree0', 'tree1']), x, y, 250 + R() * 100, 26, true), 200, 70);
  fill(90, [57, 46, 93, 87], (x, y) => { const z = zoneAt(x, y); return z === 'greatwoods' || z === 'autumn'; }, (x, y) => put(pick(['bit11', 'bit5', 'bit7', 'bit8', 'rock3']), x, y, 30 + R() * 28), 70);
  fill(30, [66, 24, 92, 46], zone('hills'), (x, y) => put('tree3', x, y, 150 + R() * 55, 16, true), 210, 60);
  fill(170, [66, 24, 92, 46], zone('hills'), (x, y) => put(pick(['bit2', 'bit3', 'bit2', 'bit0']), x, y, 30 + R() * 20), 46);
  fill(110, [28, 77, 69, 87], zone('marsh'), (x, y) => put(pick(['bit4', 'bit4', 'bit6', 'bit4']), x, y, 46 + R() * 30), 56);
  fill(12, [28, 77, 69, 87], zone('marsh'), (x, y) => put('tree5', x, y, 200 + R() * 60, 16, true), 200);
  const open = (x, y) => { const z = zoneAt(x, y); return z === 'plains' || z === 'south'; };
  fill(330, [9, 12, 93, 95], open, (x, y) => put(pick(['bit0', 'bit0', 'bit0', 'bit3', 'bit2', 'bit10']), x, y, 28 + R() * 22), 44);
  fill(34, [9, 12, 93, 95], open, (x, y) => put(pick(['tree4', 'tree2', 'pine0', 'pine2']), x, y, 210 + R() * 110, 20, true), 260, 60);
  fill(30, [9, 12, 93, 95], open, (x, y) => { const h = 40 + R() * 50; put(pick(['rock2', 'rock4', 'rock3', 'bit5', 'bit7']), x, y, h, h * 0.28); }, 200);
  fill(26, [86, 12, 93, 95], (x, y) => inReg('eastwall', x, y) || x > W * 0.9, (x, y) => { const h = 60 + R() * 70; put(pick(['rock0', 'rock8', 'rock9']), x, y, h, h * 0.3); }, 120);
  // the valley's walls: peaks in the west and north, red cliffs in the east
  for (let i = 0, y = 2; y < 100; y += 2.3, i++) { put(pick(['peak0', 'peak1', 'peak2', 'peak3', 'peak4']), (1.8 + (i % 2) * 3.6 + R() * 1.2) * W / 100, y * H / 100, 330 + R() * 150, 0, false); }
  for (let i = 0, x = 9; x < 94; x += 3.4, i++) { put(pick(['peak0', 'peak1', 'peak2', 'peak4']), x * W / 100, (1.9 + (i % 2) * 1.4) * H / 100, 300 + R() * 130, 0, false); }
  for (let i = 0, y = 3; y < 100; y += 2.4, i++) { put(pick(['peak5', 'peak5', 'peak3', 'peak4']), (95 + (i % 2) * 2.6 + R()) * W / 100, y * H / 100, 320 + R() * 150, 0, false); }

  for (const o of OBJ) { const k = Math.floor(o.x / CELL) + ',' + Math.floor(o.y / CELL); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); }
}

function blocked(x, y) {
  if (x < WALL.w || x > WALL.e || y < WALL.n || y > WALL.s) return true;
  for (const b of BUILD) if (b.rx) { const dx = (x - b.x) / b.rx, dy = (y - b.cy) / b.ry; if (dx * dx + dy * dy < 1) return true; }
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) { const list = grid.get(i + ',' + j); if (!list) continue;
    for (const o of list) if (o.solid && Math.hypot(x - o.x, y - o.y + 6) < o.solid) return true; }
  return false;
}

// ---------------------------------------------------------------- terrain ----
function renderChunk(cx, cy) {
  const c = document.createElement('canvas'); c.width = c.height = Math.ceil(CH * S);
  const g = c.getContext('2d'), x0 = cx * CH, y0 = cy * CH, x1 = x0 + CH, y1 = y0 + CH;
  g.scale(S, S); g.translate(-x0, -y0);
  g.fillStyle = PAT.grass; g.fillRect(x0, y0, CH, CH);
  for (const r of REG) {
    if (!hits(r.bb, x0, y0, x1, y1)) continue;
    g.fillStyle = PAT[r.tex]; g.fill(r.path);
    g.beginPath();
    for (const b of r.blobs) { if (b[0] + b[2] < x0 || b[0] - b[2] > x1 || b[1] + b[2] < y0 || b[1] - b[2] > y1) continue; g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, 6.2832); }
    g.fill();
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const r of ROAD) { if (!hits(r.bb, x0, y0, x1, y1, r.w)) continue;
    g.strokeStyle = 'rgba(28,18,10,.6)'; g.lineWidth = r.w + 8; g.stroke(r.path); g.strokeStyle = PAT.dirt; g.lineWidth = r.w; g.stroke(r.path); }
  for (const r of RIV) { if (!hits(r.bb, x0, y0, x1, y1, r.w)) continue;
    g.strokeStyle = '#0d3038'; g.lineWidth = r.w + 12; g.stroke(r.path); g.strokeStyle = PAT.water; g.lineWidth = r.w; g.stroke(r.path);
    g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = r.w * 0.45; g.stroke(r.path); }
  g.globalAlpha = 0.09; g.fillStyle = PAT.dots; g.fillRect(x0, y0, CH, CH); g.globalAlpha = 1;
  return c;
}

// ------------------------------------------------------------------- draw ----
function resize() {
  const r = cv.getBoundingClientRect();
  st.dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.max(2, Math.round(r.width * st.dpr)); cv.height = Math.max(2, Math.round(r.height * st.dpr));
  st.zoom = clamp(Math.min(r.width / 1020, r.height / 600), 0.62, 1.6);
  const s = clamp(Math.round(st.zoom * st.dpr * 4) / 4, 1, 1.5);
  if (s !== S) { S = s; chunks.clear(); }
}
function drawObj(o, alpha) {
  if (alpha < 1) ctx.globalAlpha = alpha;
  if (o.t === 'n') ctx.drawImage(IMG.nature, o.r[0], o.r[1], o.r[2], o.r[3], o.x - o.w / 2, o.y - o.h, o.w, o.h);
  else if (o.flip) { ctx.save(); ctx.translate(o.x, 0); ctx.scale(-1, 1); ctx.drawImage(o.img, -o.w / 2, o.y - o.h, o.w, o.h); ctx.restore(); }
  else ctx.drawImage(o.img, o.x - o.w / 2, o.y - o.h, o.w, o.h);
  ctx.globalAlpha = 1;
}
function drawPlayer(t) {
  const P = META.player, an = P.anims, side = st.face === 'left' || st.face === 'right';
  let list, i;
  if (st.attack >= 0) { list = side ? an.attack_side : an.attack_down; i = Math.min(list.length - 1, Math.floor(st.attack * 14)); }
  else if (st.moving) { list = side ? an.walk_side : st.face === 'up' ? an.walk_up : an.walk_down; i = Math.floor(st.animT * 9) % list.length; }
  else { list = side ? [an.walk_side[1]] : st.face === 'up' ? [an.walk_up[3]] : an.idle_down; i = 0; }
  const f = list[i], sx = (f % P.cols) * P.cell[0], sy = Math.floor(f / P.cols) * P.cell[1], k = 0.68, w = P.cell[0] * k, h = P.cell[1] * k;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(st.x, st.y, 30, 11, 0, 0, 6.2832); ctx.fill();
  ctx.save();
  if (st.wade) { ctx.beginPath(); ctx.rect(st.x - 150, st.y - 210, 300, 194); ctx.clip(); }
  ctx.translate(st.x, st.y);
  if (st.face === 'right') ctx.scale(-1, 1);
  ctx.drawImage(IMG.player, sx, sy, P.cell[0], P.cell[1], -P.foot[0] * k, -P.foot[1] * k, w, h);
  ctx.restore();
  if (st.wade) { ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 2.5; const p = (t * 1.6) % 1;
    for (const q of [p, (p + 0.5) % 1]) { ctx.globalAlpha = 1 - q; ctx.beginPath(); ctx.ellipse(st.x, st.y - 14, 20 + q * 26, 7 + q * 9, 0, 0, 6.2832); ctx.stroke(); } ctx.globalAlpha = 1; }
}
function draw(t) {
  const k = st.zoom * st.dpr, vw = cv.width / k, vh = cv.height / k;
  const camX = st.camX = clamp(st.x - vw / 2, 0, Math.max(0, W - vw)), camY = st.camY = clamp(st.y - vh * 0.56, 0, Math.max(0, H - vh));
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#15110e'; ctx.fillRect(0, 0, cv.width, cv.height);
  let budget = 3; tick++;
  for (let cy = Math.floor(camY / CH); cy <= Math.floor((camY + vh) / CH); cy++) for (let cx = Math.floor(camX / CH); cx <= Math.floor((camX + vw) / CH); cx++) {
    const key = cx + ',' + cy; let c = chunks.get(key);
    if (!c && budget > 0) { c = { cv: renderChunk(cx, cy) }; chunks.set(key, c); budget--; }
    const dx = Math.round((cx * CH - camX) * k), dy = Math.round((cy * CH - camY) * k), ds = Math.ceil(CH * k) + 1;
    if (c) { c.used = tick; ctx.drawImage(c.cv, dx, dy, ds, ds); } else { ctx.fillStyle = '#4f7a3c'; ctx.fillRect(dx, dy, ds, ds); }
  }
  if (chunks.size > 46) { const old = [...chunks.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, chunks.size - 36); for (const [key] of old) chunks.delete(key); }

  ctx.setTransform(k, 0, 0, k, -camX * k, -camY * k);
  const vx1 = camX + vw, vy1 = camY + vh;
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 3; ctx.setLineDash([12, 150]); ctx.lineDashOffset = -t * 42;
  for (const r of RIV) if (hits(r.bb, camX, camY, vx1, vy1, r.w)) ctx.stroke(r.path);
  ctx.restore();

  const list = [];
  for (const b of BUILD) {
    if (b.sky) { ctx.fillStyle = 'rgba(0,0,0,.26)'; ctx.beginPath(); ctx.ellipse(b.x, b.y, b.w * 0.36, b.w * 0.13, 0, 0, 6.2832); ctx.fill(); continue; }
    if (!hits([b.x - b.w / 2, b.y - b.h, b.x + b.w / 2, b.y], camX, camY, vx1, vy1)) continue;
    if (b.ground) drawObj(b, 1); else list.push(b);
  }
  for (let i = Math.floor((camX - 350) / CELL); i <= Math.floor((vx1 + 350) / CELL); i++) for (let j = Math.floor((camY - 60) / CELL); j <= Math.floor((vy1 + 560) / CELL); j++) {
    const cell = grid.get(i + ',' + j); if (cell) for (const o of cell) list.push(o); }
  list.push(st);
  list.sort((a, b) => a.y - b.y);
  for (const o of list) {
    if (o === st) { drawPlayer(t); continue; }
    const hides = o.tall && st.y < o.y - 4 && st.y > o.y - o.h * 0.9 && Math.abs(st.x - o.x) < o.w * 0.4;
    drawObj(o, hides ? 0.45 : 1);
  }
  for (const b of BUILD) if (b.sky) {                      // the floating mountain, above everything
    const top = b.y - 150 - b.h + Math.sin(t * 0.7) * 10;
    const under = Math.abs(st.x - b.x) < b.w * 0.45 && st.y > top && st.y < top + b.h;
    ctx.globalAlpha = under ? 0.4 : 1; ctx.drawImage(b.img, b.x - b.w / 2, top, b.w, b.h); ctx.globalAlpha = 1;
  }
  for (const s of SPOTS) {                                  // markers over places not looked at yet
    if (st.seen.has(s.place) || !hits([s.x, s.y, s.x, s.y], camX, camY, vx1, vy1, 60)) continue;
    const y = s.y - 70 + Math.sin(t * 3 + s.x) * 5;
    ctx.fillStyle = '#e0a22a'; ctx.strokeStyle = '#15110e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s.x, y - 13); ctx.lineTo(s.x + 10, y); ctx.lineTo(s.x, y + 13); ctx.lineTo(s.x - 10, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (st.joy) { ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0); ctx.strokeStyle = 'rgba(241,233,216,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(st.joy.ox, st.joy.oy, 54, 0, 6.2832); ctx.stroke();
    ctx.fillStyle = 'rgba(241,233,216,.55)'; ctx.beginPath(); ctx.arc(st.joy.ox + st.joy.dx, st.joy.oy + st.joy.dy, 24, 0, 6.2832); ctx.fill(); }
}

// ----------------------------------------------------------------- update ----
function update(dt) {
  let ix = 0, iy = 0; const K = st.keys;
  if (K.ArrowLeft || K.KeyA) ix -= 1; if (K.ArrowRight || K.KeyD) ix += 1; if (K.ArrowUp || K.KeyW) iy -= 1; if (K.ArrowDown || K.KeyS) iy += 1;
  if (st.joy) { ix += st.joy.dx / 54; iy += st.joy.dy / 54; }
  const len = Math.hypot(ix, iy);
  if (st.attack >= 0) { st.attack += dt; if (st.attack > 0.5) st.attack = -1; }
  st.moving = len > 0.15 && st.attack < 0;
  if (st.moving) {
    const river = riverAt(st.x, st.y), bridge = BUILD.find(b => b.ground && Math.hypot(st.x - b.x, st.y - (b.y - b.h * 0.5)) < b.w * 0.42);
    st.wade = !!river && !bridge;
    const speed = (st.wade ? 150 : 300) * Math.min(1, len), nx = ix / len, ny = iy / len;
    const tx = st.x + nx * speed * dt, ty = st.y + ny * speed * dt;
    if (!blocked(tx, ty)) { st.x = tx; st.y = ty; } else if (!blocked(tx, st.y)) st.x = tx; else if (!blocked(st.x, ty)) st.y = ty;
    st.face = Math.abs(nx) > Math.abs(ny) * 1.1 ? (nx < 0 ? 'left' : 'right') : (ny < 0 ? 'up' : 'down');
    st.animT += dt * (st.wade ? 0.6 : 1);
  } else st.wade = !!riverAt(st.x, st.y) && !BUILD.find(b => b.ground && Math.hypot(st.x - b.x, st.y - (b.y - b.h * 0.5)) < b.w * 0.42);

  st.clock = (st.clock || 0) + dt;
  if (st.clock > 0.2) { st.clock = 0;
    const z = ZONE_NAMES[zoneAt(st.x, st.y)];
    if (z !== st.zone) { st.zone = z; $('#zone').textContent = z; const el = $('#toast'); el.textContent = z; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
    let best = null, bd = 1e9; for (const s of SPOTS) { const d = Math.hypot(st.x - s.x, st.y - s.y); if (d < s.range && d < bd) { best = s; bd = d; } }
    if (best !== st.near) { st.near = best; const b = $('#btnLook'); b.hidden = !best; if (best) b.textContent = (best.place === 'olympus' ? 'Look up at ' : 'Look at ') + PLACES[best.place].name; }
  }
}

// --------------------------------------------------------------- overlays ----
const screens = ['place', 'map', 'atlas'];
const openScreen = () => screens.find(id => !$('#' + id).hidden);
function show(id) { for (const s of screens) $('#' + s).hidden = s !== id; st.keys = {}; st.joy = null; }
function closeScreen() { const id = openScreen(); if (!id) return; $('#' + id).hidden = true; if (id === 'place' && st.from === 'atlas') { st.from = null; openAtlas(); } }
function save() { try { localStorage.setItem('rr-valley', JSON.stringify({ x: Math.round(st.x), y: Math.round(st.y), seen: [...st.seen] })); } catch (e) { /* storage is optional */ } }

function openPlace(id, from) {
  const p = PLACES[id], reel = $('#reel');
  st.from = from || null;
  $('#placeName').textContent = p.name; $('#placeBlurb').textContent = p.blurb;
  reel.textContent = '';
  p.shots.forEach(([img, cap], i) => {
    const fig = document.createElement('figure'), im = document.createElement('img'), fc = document.createElement('figcaption');
    im.src = A + 'g_' + img + '.webp'; im.alt = p.name + ': ' + cap; if (i > 0) im.loading = 'lazy';
    fc.textContent = cap; fig.append(im, fc); reel.append(fig);
  });
  show('place'); reel.scrollLeft = 0; reelStep(0);
  if (LANDMARKS.some(l => l.place === id)) { st.seen.add(id); save(); }
  $('#placeClose').focus();
}
function reelIndex() { const r = $('#reel'); return Math.round(r.scrollLeft / Math.max(1, r.clientWidth)); }
function reelStep(d) {
  const r = $('#reel'), n = r.children.length, i = clamp(reelIndex() + d, 0, n - 1);
  if (d) r.children[i].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  $('#reelCount').textContent = (i + 1) + ' of ' + n; $('#reelPrev').disabled = i === 0; $('#reelNext').disabled = i === n - 1;
  $('.reel-nav').hidden = n < 2;
}

const MAP_COLORS = { snow: '#e9f0f2', rock: '#a4442f', heather: '#8660ad', dirt: '#7b563a', forest: '#2f4a2c', leaves: '#c98a2b', mud: '#5d4630', cobble: '#9aa0a6', water: '#1f8a96' };
function openMap() {
  const mc = $('#mapCanvas'), s = 0.1, g = mc.getContext('2d');
  mc.width = W * s; mc.height = H * s;
  g.setTransform(s, 0, 0, s, 0, 0); g.fillStyle = '#7fa35a'; g.fillRect(0, 0, W, H);
  for (const r of REG) { g.fillStyle = MAP_COLORS[r.tex]; g.fill(r.path); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const r of ROAD) { g.strokeStyle = '#8a6a45'; g.lineWidth = r.w; g.stroke(r.path); }
  for (const r of RIV) { g.strokeStyle = '#1f8a96'; g.lineWidth = r.w; g.stroke(r.path); }
  g.fillStyle = 'rgba(21,17,14,.5)'; g.fillRect(0, 0, WALL.w, H); g.fillRect(WALL.e, 0, W - WALL.e, H); g.fillRect(0, 0, W, WALL.n);
  g.setTransform(1, 0, 0, 1, 0, 0); g.textAlign = 'center'; g.font = "600 12px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  for (const sp of SPOTS) { const x = sp.x * s, y = sp.y * s, seen = st.seen.has(sp.place);
    g.fillStyle = seen ? '#a8281c' : '#15110e'; g.strokeStyle = '#f1e9d8'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5, 0, 6.2832); g.fill(); g.stroke();
    const label = seen ? PLACES[sp.place].name.toUpperCase() : '?';
    g.lineWidth = 3; g.strokeStyle = 'rgba(241,233,216,.9)'; g.strokeText(label, x, y - 9); g.fillStyle = '#15110e'; g.fillText(label, x, y - 9); }
  g.fillStyle = '#e0a22a'; g.strokeStyle = '#15110e'; g.lineWidth = 3; g.beginPath(); g.arc(st.x * s, st.y * s, 7, 0, 6.2832); g.fill(); g.stroke();
  const total = new Set(SPOTS.map(x => x.place)).size;
  $('#mapCount').textContent = st.seen.size + ' of ' + total + ' places looked at. The gold dot is you.';
  show('map'); $('#mapClose').focus();
}

function openAtlas() {
  const list = $('#atlasList');
  if (!list.children.length) for (const grp of ATLAS) {
    const sec = document.createElement('section'), h = document.createElement('h3'), note = document.createElement('p'), cards = document.createElement('div');
    sec.className = 'atlas-group'; cards.className = 'cards'; h.textContent = grp.title; note.textContent = grp.note;
    for (const id of grp.places) {
      const b = document.createElement('button'), th = document.createElement('div'), name = document.createElement('span');
      b.type = 'button'; b.className = 'card'; th.className = 'thumb'; name.textContent = PLACES[id].name;
      const i = META.thumbs.index[PLACES[id].shots[0][0]], cols = META.thumbs.cols, rows = META.thumbs.rows;
      if (i !== undefined) { th.style.backgroundSize = (cols * 100) + '% ' + (rows * 100) + '%'; th.style.backgroundPosition = ((i % cols) / (cols - 1) * 100) + '% ' + (Math.floor(i / cols) / Math.max(1, rows - 1) * 100) + '%'; }
      else th.style.backgroundImage = 'none';
      b.append(th, name); b.addEventListener('click', () => openPlace(id, 'atlas')); cards.append(b);
    }
    sec.append(h, note, cards); list.append(sec);
  }
  show('atlas'); $('#atlasClose').focus();
}

// ------------------------------------------------------------------ input ----
function swing() { if (st.mode === 'play' && !openScreen() && st.attack < 0) st.attack = 0; }
function look() { if (st.mode === 'play' && !openScreen() && st.near) openPlace(st.near.place); }
window.addEventListener('keydown', e => {
  if (openScreen()) {
    if (e.code === 'Escape') closeScreen();
    else if (!$('#place').hidden && e.code === 'ArrowRight') { reelStep(1); e.preventDefault(); }
    else if (!$('#place').hidden && e.code === 'ArrowLeft') { reelStep(-1); e.preventDefault(); }
    return;
  }
  if (st.mode !== 'play') return;
  if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
  st.keys[e.code] = true;
  if (e.code === 'KeyE' || e.code === 'Enter') look();
  else if (e.code === 'Space') swing();
  else if (e.code === 'KeyM') openMap();
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
window.addEventListener('keyup', e => { st.keys[e.code] = false; });
window.addEventListener('blur', () => { st.keys = {}; st.joy = null; });
cv.addEventListener('pointerdown', e => { if (st.mode !== 'play' || openScreen()) return; const r = cv.getBoundingClientRect(); st.joy = { id: e.pointerId, ox: e.clientX - r.left, oy: e.clientY - r.top, dx: 0, dy: 0 }; cv.setPointerCapture(e.pointerId); $('#help').classList.add('gone'); });
cv.addEventListener('pointermove', e => { const j = st.joy; if (!j || j.id !== e.pointerId) return; const r = cv.getBoundingClientRect(); let dx = e.clientX - r.left - j.ox, dy = e.clientY - r.top - j.oy; const d = Math.hypot(dx, dy); if (d > 54) { dx *= 54 / d; dy *= 54 / d; } j.dx = dx; j.dy = dy; });
for (const type of ['pointerup', 'pointercancel']) cv.addEventListener(type, e => { if (st.joy && st.joy.id === e.pointerId) st.joy = null; });
$('#btnLook').addEventListener('click', look);
$('#btnBlade').addEventListener('click', swing);
$('#btnMap').addEventListener('click', openMap);
$('#btnAtlas').addEventListener('click', openAtlas);
$('#btnAtlas2').addEventListener('click', openAtlas);
$('#placeClose').addEventListener('click', closeScreen);
$('#mapClose').addEventListener('click', closeScreen);
$('#atlasClose').addEventListener('click', closeScreen);
$('#reelPrev').addEventListener('click', () => reelStep(-1));
$('#reelNext').addEventListener('click', () => reelStep(1));
$('#reel').addEventListener('scroll', () => reelStep(0), { passive: true });
window.addEventListener('resize', resize);

// ------------------------------------------------------------------- boot ----
function loadImage(name, file) { return new Promise((ok, fail) => { const im = new Image(); im.onload = () => { IMG[name] = im; ok(); }; im.onerror = () => fail(new Error('Could not load ' + file)); im.src = A + file; }); }
function makePatterns() {
  const tex = IMG.textures, size = tex.height;
  for (const [name, i] of Object.entries(META.textures)) { const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(tex, i * size, 0, size, size, 0, 0, size, size); PAT[name] = ctx.createPattern(c, 'repeat');
    const sc = TEX_SCALE[name] || 0.6; if (PAT[name].setTransform) PAT[name].setTransform(new DOMMatrix().scaleSelf(sc, sc)); }
  const d = document.createElement('canvas'); d.width = d.height = 12; const g = d.getContext('2d'); g.fillStyle = '#000'; g.beginPath(); g.arc(6, 6, 1.7, 0, 6.2832); g.fill(); PAT.dots = ctx.createPattern(d, 'repeat');
}
function startGame() {
  if (st.mode === 'play') return;
  st.mode = 'play'; $('#title').hidden = true; $('#hud').hidden = false; resize();
  setTimeout(() => $('#help').classList.add('gone'), 9000);
}
let last = 0;
function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (st.mode === 'play') { if (!openScreen()) update(dt); draw(now / 1000); } requestAnimationFrame(frame); }

async function boot(saved) {
  const btn = $('#btnStart');
  try {
    META = await (await fetch(A + 'assets.json')).json();
    const files = [['textures', 'textures.webp'], ['player', 'player.webp'], ['nature', 'nature.webp'], ...Object.keys(META.buildings).map(id => [id, 'b_' + id + '.webp'])];
    let done = 0;
    await Promise.all(files.map(([n, f]) => loadImage(n, f).then(() => { btn.textContent = 'Loading ' + (++done) + ' of ' + files.length; })));
  } catch (err) { btn.textContent = 'Could not load the art. Reload to try again.'; return; }
  try { const old = saved && saved.x ? saved : JSON.parse(localStorage.getItem('rr-valley') || 'null'); if (old) { for (const id of old.seen || []) if (PLACES[id]) st.seen.add(id); if (old.x && old.y) { st.sx = old.x; st.sy = old.y; } } } catch (e) { /* start fresh */ }
  makePatterns(); buildWorld();
  if (st.sx && !blocked(st.sx, st.sy)) { st.x = st.sx; st.y = st.sy; }
  resize();
  btn.disabled = false; btn.textContent = st.sx ? 'Return to the valley' : 'Enter the valley';
  btn.addEventListener('click', startGame);
  setInterval(() => { if (st.mode === 'play') save(); }, 5000);
  window.__valley = { st, startGame, blocked, openPlace, openMap, openAtlas, OBJ, BUILD };
  if (saved && saved.playing) startGame();
  requestAnimationFrame(frame);
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ x: st.x, y: st.y, seen: [...st.seen], playing: st.mode === 'play' }));
if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
})();
