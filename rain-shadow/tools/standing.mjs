// Where every point of the clothes is while the character stands like on the owner's sheet. art/skier_sew.py needs to know that:
// it looks up which spot of the cloth lies where the sheet shows a star or a seam, and sews it on there.
//
//   node tools/standing.mjs <work>        writes standing.json into the work folder. Run it after the patterns or the way
//                                         they hang have changed, and then `python art/skier.py <work> <game> sewn`
//
// Places are in the space of the body: x to its right, y up from the floor, z behind it, meters. In the order of the net you see.

import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { root } from './open.mjs';

const work = process.argv[2];
if (!work) throw new Error('Where is the work folder?');
const s = JSON.parse(readFileSync(resolve(root, 'tools/sheet.json'), 'utf8'));
const { createServer } = await import('vite');
const server = await createServer({ root, logLevel: 'error', server: { port: 5800 + Math.floor(Math.random() * 90), hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } });
await server.listen();
const { chromium } = createRequire('file:///')('playwright');
const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('[page error]', e.stack));
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  await page.goto(`http://localhost:${server.httpServer.address().port}/blank.html`);
  const list = await page.evaluate(async (s) => {
    const p = await import('/tools/sheet.page.js');
    await p.setUp(s);
    studio.pose(s.pose, 0);
    await studio.hang(s.hang);
    const floor = (await studio.size()).gear[0][1];
    const a = new Float32Array(await studio.renderer.getArrayBufferAsync(studio.body.cloth.places));
    const way = (-(s.way ?? 0) * Math.PI) / 180;
    const [c, n] = [Math.cos(way), Math.sin(way)];
    const out = [];
    for (let i = 0; i < a.length; i += 4) out.push(a[i] * c + a[i + 2] * n, a[i + 1] - floor, a[i + 2] * c - a[i] * n);
    return out.map((v) => Math.round(v * 1e5) / 1e5);
  }, s);
  writeFileSync(resolve(work, 'standing.json'), JSON.stringify(list));
  const low = [9, 9, 9], high = [-9, -9, -9];
  list.forEach((v, i) => { low[i % 3] = Math.min(low[i % 3], v); high[i % 3] = Math.max(high[i % 3], v); });
  console.log(list.length / 3, 'points from', low.map((v) => v.toFixed(3)).join(' '), 'to', high.map((v) => v.toFixed(3)).join(' '));
} finally {
  await browser.close();
  await server.close();
}
