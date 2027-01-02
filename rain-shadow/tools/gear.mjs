// Only what the skier wears that isn't cloth, from near, in the white light of the owner's sheet (tools/sheet.mjs has the whole
// character). For whoever works on art/skier_gear*.py.
//
//   node tools/gear.mjs --out shots/gear.png                      head, chain, glove, boot and binding
//   node tools/gear.mjs --only head,glove --clothes               some of them, with the clothes on
//   node tools/gear.mjs --views '[{"name":"x","turn":38,"from":[0,1.7,3],"at":[0,1.65,0],"tall":0.4}]'
//
// turn: how far the skier is turned away from you. from, at: to the right, up, toward you, in meters over the soles.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { args, number, root } from './open.mjs';

const s = JSON.parse(readFileSync(resolve(root, 'tools/sheet.json'), 'utf8'));
const KNOWN = {
  front: { turn: 0, from: [0, 1.70, 6], at: [0, 1.66, 0], tall: 0.42 },
  head: { turn: 38, from: [0, 1.62, 3], at: [0, 1.68, 0], tall: 0.40 },
  side: { turn: 90, from: [0, 1.70, 6], at: [-0.01, 1.66, 0], tall: 0.42 },
  back: { turn: 180, from: [0, 1.75, 6], at: [0, 1.68, 0], tall: 0.34 },
  chain: { turn: 30, from: [0, 1.85, 3], at: [0, 1.56, 0.05], tall: 0.24 },
  top: { turn: 30, from: [0, 3.2, 1.6], at: [0, 1.75, 0], tall: 0.32 },
  glove: { turn: 90, from: [0, 0.9, 6], at: [-0.06, 0.845, 0], tall: 0.26 },
  glovef: { turn: 0, from: [0, 0.9, 6], at: [-0.26, 0.845, 0], tall: 0.26 },
  boot: { turn: 90, from: [0, 0.25, 6], at: [-0.1, 0.07, 0], tall: 0.24 },
  bootf: { turn: 20, from: [0, 0.5, 5], at: [-0.15, 0.06, 0.1], tall: 0.28 },
  bind: { skis: true, from: [-0.0975, -0.06, 6], at: [-0.0975, -0.06, 0], tall: 0.68, wide: 0.5 },
  bindlow: { skis: true, from: [0.9, -1.5, 1.6], at: [-0.0975, -0.06, 0], tall: 0.72 },
};
const views = args.views ? JSON.parse(args.views) : (args.only ?? 'front,head,side,back,chain,glove,glovef,boot,bind').split(',').map((name) => ({ name, ...KNOWN[name] }));
const px = number('px', 560);
const cols = number('cols', 3);
const file = resolve(args.out ?? 'shots/gear.png');

const { createServer } = await import('vite');
const server = await createServer({ root, logLevel: 'error', server: { port: 5700 + Math.floor(Math.random() * 90), hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } });
await server.listen();
const { chromium } = createRequire('file:///')('playwright');
const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader'] });
let failed = 0;
try {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (!['error', 'warning'].includes(m.type())) return;
    failed = 1;
    console.log(`[${m.type()}]`, m.text().slice(0, 900));
  });
  page.on('pageerror', (e) => { failed = 1; console.log('[page error]', e.stack); });
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  await page.goto(`http://localhost:${server.httpServer.address().port}/blank.html`);
  const url = await page.evaluate(async ({ s, views, px, cols, clothes }) => {
    const p = await import('/tools/sheet.page.js');
    await p.setUp(s);
    const { studio } = window;
    const all = new OffscreenCanvas(px * Math.min(cols, views.length), px * Math.ceil(views.length / cols));
    const pen = all.getContext('2d');
    pen.fillStyle = s.ground;
    pen.fillRect(0, 0, all.width, all.height);
    for (const [i, v] of views.entries()) {
      studio.pose({ ...s.pose, head: { ...s.pose.head, ...v.head } }, 180 - (v.turn ?? 0), v.skis ? { skis: s.views.skis.skis } : {});
      if (clothes && !v.skis) await studio.hang(s.hang);
      studio.scene.traverse((o) => { if (o.name === 'clothes' && !clothes) o.visible = false; });
      if (!v.skis) studio.floor ||= (await studio.size()).gear[0][1];
      const half = await studio.look({ from: v.from, at: v.at, tall: v.tall, fov: v.fov, roll: v.roll, w: px * 2, h: px * 2 });
      const c = new OffscreenCanvas(px * 2, px * 2);
      c.getContext('2d').putImageData(p.develop(half, px * 2, px * 2), 0, 0);
      pen.drawImage(c, (i % cols) * px, Math.floor(i / cols) * px, px, px);
      pen.fillStyle = '#333';
      pen.fillText(v.name, (i % cols) * px + 6, Math.floor(i / cols) * px + 12);
    }
    const blob = await all.convertToBlob();
    return new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
  }, { s, views, px, cols, clothes: Boolean(args.clothes) });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`wrote ${file}`);
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed);
