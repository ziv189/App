// What flow looks like (src/view/flow), in seconds and without the mountain: every shot of the dive, and a jump with all of you who
// have stayed behind in the air.
//
//   node tools/flow.mjs --dive 0.4,0.6,0.9,1.2,1.6,2.2 --out shots/dive.png     seconds into the dive. short0.3 is the short one
//   node tools/flow.mjs --jump 4.7,5.2 --out shots/jump.png                     seconds into a run that begins at Pour
//
// More: --width 640 --height 400 --cols 3

import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { args, number, root } from './open.mjs';

const width = number('width', 640);
const height = number('height', 400);
const cols = number('cols', 3);
const times = (list) => (list ? list.split(',') : []);

const { createServer } = await import('vite');
const server = await createServer({ root, logLevel: 'error', server: { port: 5850 + Math.floor(Math.random() * 90), hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } });
await server.listen();
const { chromium } = createRequire('file:///')('playwright');
const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader'] });
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => {
    if (!['error', 'warning'].includes(m.type())) return;
    failed = 1;
    console.log(`[${m.type()}]`, m.text().slice(0, 900));
  });
  page.on('pageerror', (e) => {
    failed = 1;
    console.log('[page error]', e.stack);
  });
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><body></body>' }));
  await page.goto(`http://localhost:${server.httpServer.address().port}/blank.html`);
  const echo = await page.evaluate(async () => (window.flow = await (await import('/tools/flow.page.js')).start()).echo);
  console.log(`one of you in the air: ${echo.points} points, ${echo.triangles} triangles`);
  const shots = [];
  const keep = async (name) => shots.push([name, (await page.screenshot({ type: 'png' })).toString('base64')]);
  for (const t of times(args.dive)) {
    await page.evaluate(([at, short]) => window.flow.shot(at, short), [Number(t.replace('short', '')), t.startsWith('short')]);
    await keep(t);
  }
  for (const t of times(args.jump)) {
    await page.evaluate((at) => window.flow.jump(at), Number(t));
    await keep(`${t} s`);
  }
  const sheet = await browser.newPage({ viewport: { width: width * cols, height: height * Math.ceil(shots.length / cols) } });
  await sheet.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;background:#333">${shots.map(([name, data]) => `<div style="position:relative;width:${width}px;height:${height}px"><img src="data:image/png;base64,${data}"><b style="position:absolute;left:8px;top:6px;color:#fd0;font:14px monospace">${name}</b></div>`).join('')}</body>`);
  const out = resolve(args.out ?? 'shots/flow.png');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await sheet.screenshot({ type: 'png' }));
  console.log('wrote', out);
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed);
