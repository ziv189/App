// The ruler for the character: the one in the game beside the one on the owner's sheet, in the same pose, from the same
// cameras, in the same white light, at the same size. Takes about a minute.
//
//   node tools/sheet.mjs --out folder            writes both.png, lines.png, close.png and sheet.txt into it
//   node tools/sheet.mjs --only front,bust       only some of: front side back bust head skis
//   node tools/sheet.mjs --quick                 half as fine, for a first look
//
// both.png   the sheet on top, ours below
// lines.png  both outlines over each other: blue is the sheet, red is ours. Filled blue: we are too narrow there. Red: too wide
// close.png  pieces side by side and enlarged, the sheet left, ours right
// sheet.txt  the table that is printed here
//
// The sheet belongs to the owner and isn't in the repo: --sheet says where it lies. What was measured on it is in sheet.json,
// with the cameras and the pose. One pixel of the sheet is 2.243 mm.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { args, root } from './open.mjs';

const S = '/tmp/claude-0/s/218736136347/scratchpad';
const file = [args.sheet, process.env.SHEET, `${S}/hero/sheet.png`].find((f) => f && existsSync(f));
if (!file) throw new Error('Where is the sheet? --sheet path/to/sheet.png');
const s = JSON.parse(readFileSync(resolve(root, 'tools/sheet.json'), 'utf8'));
if (args.pose) Object.assign(s.pose, JSON.parse(args.pose));
if (args.light) Object.assign(s.light, JSON.parse(args.light));
const out = resolve(args.out ?? resolve(root, 'shots/sheet'));
const only = (args.only ?? 'front,side,back,bust,head,skis').split(',');
const rough = args.quick ? 2 : 1;
mkdirSync(out, { recursive: true });

const began = Date.now();
const { createServer } = await import('vite');
const server = await createServer({ root, logLevel: 'error', server: { port: 5900 + Math.floor(Math.random() * 90), hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } });
await server.listen();
const { chromium } = createRequire('file:///')('playwright');
const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader'] });
let failed = 0;
const lines = [];
const say = (t = '') => { lines.push(t); console.log(t); };
try {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (!['error', 'warning'].includes(m.type())) return;
    failed = 1;
    console.log(`[${m.type()}]`, m.text().slice(0, 900));
  });
  page.on('pageerror', (e) => { failed = 1; console.log('[page error]', e.stack); });
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  await page.route('**/the-sheet.png', (r) => r.fulfill({ contentType: 'image/png', body: readFileSync(file) }));
  await page.goto(`http://localhost:${server.httpServer.address().port}/blank.html`);
  await page.evaluate(async (s) => {
    const p = await import('/tools/sheet.page.js');
    const image = await createImageBitmap(await (await fetch('/the-sheet.png')).blob());
    await p.setUp(s);
    Object.assign(window, { s, bench: p.makeBench(s, image) });
  }, s);
  for (const name of only) {
    await page.evaluate(async ([name, rough]) => {
      const v = s.views[name];
      if (name === 'skis') studio.pose(s.pose, 0, { skis: v.skis });
      else {
        studio.pose({ ...s.pose, head: { ...s.pose.head, ...v.head } }, 180 - v.turn);
        await studio.hang(s.hang);
        studio.floor ||= (await studio.size()).gear[0][1];
      }
      const px = 2 / rough;
      const [x0, y0, x1, y1] = v.box;
      const part = v.part && [v.part[0] - x0, v.part[1] - y0, v.part[2] - v.part[0], v.part[3] - v.part[1]].map((k) => Math.round(k * px));
      const half = await studio.look({ ...v.eye, tall: (y1 - y0) * (v.meter ?? s.meter), w: Math.round((x1 - x0) * px), h: Math.round((y1 - y0) * px), part });
      bench.lay(name, half, rough);
    }, [name, rough]);
    console.log(`${((Date.now() - began) / 1000).toFixed(0)} s  ${name}`);
  }
  const write = async (name, make) => {
    const url = await page.evaluate(make);
    writeFileSync(resolve(out, name), Buffer.from(url.split(',')[1], 'base64'));
  };
  await page.evaluate(() => bench.finish());
  await write('both.png', () => bench.url(bench.both(1)));
  await write('ours.png', () => bench.url(bench.ours));
  await write('lines.png', () => bench.url(bench.lines()));
  await write('close.png', () => bench.url(bench.close(3)));
  const { widths, off, ours, theirs, marks } = await page.evaluate(() => ({ widths: bench.widths(), off: bench.off, ours: bench.colors('ours'), theirs: bench.colors('theirs'), marks: [bench.marks('theirs'), bench.marks('ours')] }));
  report(widths, off, ours, theirs, marks);
  writeFileSync(resolve(out, 'sheet.txt'), `${lines.join('\n')}\n`);
  console.log(`wrote both.png, ours.png, lines.png, close.png and sheet.txt to ${out} after ${((Date.now() - began) / 1000).toFixed(0)} s`);
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed);

function report(widths, off, ours, theirs, marks) {
  const views = ['front', 'side', 'back'].filter((v) => widths[v]);
  const pad = (t, n) => String(t).padEnd(n);
  const end = (t, n) => String(t).padStart(n);
  if (views.length) {
    say('WIDTHS as shares of the height: the sheet, ours, and how much ours is off in cm on the character');
    say(pad('', 22) + views.map((v) => pad(v, 24)).join(''));
    s.heights.forEach(([name, at], i) => say(pad(`${name} ${at}`, 22) + views.map((v) => {
      const want = s.widths[v][i], is = widths[v].at[i];
      const d = (is - want) * s.tall * 100;
      return pad(`${want.toFixed(3)} ${is.toFixed(3)} ${end((d > 0 ? '+' : '') + d.toFixed(1), 6)}${Math.abs(d) > 2 ? ' !' : '  '}`, 24);
    }).join('')));
    say(pad('height in meters', 22) + views.map((v) => pad(`${s.tall.toFixed(3)} ${(widths[v].tall * s.meter).toFixed(3)}`, 24)).join(''));
  }
  say();
  say('OUTLINES: how much of the sheet\'s figure we cover, what sticks out of it (shares of its area)');
  for (const [v, o] of Object.entries(off)) say(`${pad(v, 8)} the same ${(o.same * 100).toFixed(1)}%   missing ${(o.missing * 100).toFixed(1)}%   too much ${(o.more * 100).toFixed(1)}%`);
  say();
  say('PLACES in cm: height above the floor, and for signs also left and right of the middle. The sheet, then ours');
  const up = (y) => (y === null || y === undefined ? '   -' : ((s.sole - y) * s.meter * 100).toFixed(1).padStart(6));
  const aside = (x, middle) => ((x - middle) * s.meter * 100).toFixed(1).padStart(6);
  const both = (name, f) => say(pad(name, 40) + marks.map((m) => pad(f(m) ?? 'not found', 44)).join(''));
  for (const v of ['front', 'back']) if (widths[v]) both(`stripes, ${v}: white, navy, white, blue, end`, (m) => m[v]?.map(up).join(' '));
  const box = (b, middle) => b && `${up(b[1])} to ${up(b[3])}, aside ${aside(b[0], middle)} to ${aside(b[2], middle)}`;
  if (widths.front) both('star, white felt', (m) => box(m.star, 190));
  if (widths.back) for (const i of [0, 1]) both(`number on the back, ${i ? 'right' : 'left'} digit`, (m) => box(m.digits[i], 749));
  say();
  say('COLORS in the same boxes: the sheet, ours, and how far apart they are (under 3 nobody sees, over 10 everybody does)');
  const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  say(`${pad('', 22)}${pad('middle', 28)}${pad('dark', 28)}${pad('light', 28)}in EXACT.md`);
  s.colors.forEach((c, i) => {
    const a = theirs[i], b = ours[i];
    if (!a) return;
    const cell = (k) => (a && b ? pad(`${hex(a[k])} ${hex(b[k])} ${end(apart(a[k], b[k]).toFixed(0), 3)}${apart(a[k], b[k]) > 10 ? ' !' : ''}`, 28) : pad(`${hex(a[k])} nothing like it`, 28));
    say(pad(c.name, 22) + cell('middle') + cell('dark') + cell('light') + (c.exact ?? ''));
  });
}
/** How far apart two colors look (CIE 1976). */
function apart(p, q) {
  const lab = (c) => {
    const [x, y, z] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const X = f((0.4124 * x + 0.3576 * y + 0.1805 * z) / 0.9505), Y = f(0.2126 * x + 0.7152 * y + 0.0722 * z), W = f((0.0193 * x + 0.1192 * y + 0.9505 * z) / 1.089);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - W)];
  };
  const a = lab(p), b = lab(q);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
