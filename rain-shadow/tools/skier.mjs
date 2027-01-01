// Pictures of the skier alone, close up, in the light of the game. Much quicker than see.mjs, because nothing else is there.
//
//   node tools/skier.mjs --shots '[{"t":1.6},{"t":3.2,"from":[-2.6,0.5,1.5],"at":[0,-0.1,0],"fov":42}]' --out shots/skier.png
//   node tools/skier.mjs --run '{"bot":"hit","options":{"y":-1}}' --times 2,2.4,2.8 --eye '{"from":[3,0.4,2],"at":[0,0,0]}'
//   node tools/skier.mjs --file shots.json          { run, shots, width, height, cols, out } from a file
//
// More: --width 560 --height 560 --cols 4 --plain (an even light that shows the shape) --white (the outfit for the sand)

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { args, number, root } from './open.mjs';

const job = args.file ? JSON.parse(readFileSync(resolve(args.file), 'utf8')) : {};
const width = job.width ?? number('width', 560);
const height = job.height ?? number('height', 560);
const run = job.run ?? (args.run ? JSON.parse(args.run) : { bot: 'hit', options: { pushes: 1, crouchAt: 2.4 } });
if (args.white) run.white = 1;
const eye = args.eye ? JSON.parse(args.eye) : { from: [-2.6, 0.5, 1.5], at: [0, -0.1, 0], fov: 42 };
const shots = job.shots ?? (args.shots ? JSON.parse(args.shots) : (args.times ?? '1.6').split(',').map((t) => ({ t: Number(t) })));

const { createServer } = await import('vite');
const server = await createServer({ root, logLevel: 'error', server: { port: 5950 + Math.floor(Math.random() * 40), hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } });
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
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0;background:#000"></body>' }));
  await page.goto(`http://localhost:${server.httpServer.address().port}/blank.html`);
  await page.evaluate(async (o) => (await import('/tools/skier.page.js')).setUp(o), { plain: Boolean(args.plain || job.plain) });
  await page.evaluate(([w, h]) => window.studio.size(w, h), [width, height]);
  if (args.trace) { // --trace 3.5,240: numbers only, from that second and for so many pictures
    const [from, n] = args.trace.split(',').map(Number);
    const rows = await page.evaluate(([r, f, k]) => window.studio.trace(r, f, k), [run, from, n]);
    for (let i = 0; i < rows.length; i += 6) {
      const part = rows.slice(i, i + 6);
      const mean = (k) => part.reduce((s, r) => s + r[k], 0) / part.length;
      console.log(`${part[0][0].toFixed(2)}s ${['ground', 'air', 'fallen', 'rail'][part[0][1]]} ${mean(2).toFixed(1)} m/s, up ${mean(3).toFixed(1)}, off ${mean(4).toFixed(1)} mm, moving ${mean(5).toFixed(0)} mm/s`);
    }
    await browser.close();
    await server.close();
    process.exit(failed);
  }
  const done = [];
  for (const shot of shots) {
    const cost = await page.evaluate(async ([r, s]) => {
      window.studio.run(r, s.t);
      return window.studio.look(s);
    }, [{ ...run, ...shot.run }, { ...eye, ...shot }]);
    const c = await page.evaluate(() => window.studio.cloth());
    console.log(`${(shot.t).toFixed(2)}s cloth off the pose: half ${c.half.toFixed(1)} mm, most ${c.most.toFixed(1)} mm, broken ${c.broken}, farthest point ${c.size.toFixed(2)} m`);
    done.push([shot.name ?? shot.t.toFixed(2), (await page.screenshot({ type: 'png' })).toString('base64')]);
    if (done.length === 1) console.log(`${cost.drawCalls} things drawn, ${cost.triangles} triangles`);
  }
  const cols = Math.min(done.length, job.cols ?? number('cols', 4));
  const sheet = await browser.newPage({ viewport: { width: cols * width, height: 100 } });
  await sheet.setContent(
    `<style>body{margin:0;display:grid;grid-template-columns:repeat(${cols},${width}px);background:#000}div{position:relative}img{display:block;width:${width}px}b{position:absolute;left:6px;top:4px;font:700 15px sans-serif;color:#ff0;text-shadow:0 0 3px #000}</style>` +
      done.map(([t, d]) => `<div><img src="data:image/png;base64,${d}"><b>${t}</b></div>`).join(''),
  );
  await sheet.waitForTimeout(100);
  const out = resolve(root, args.out ?? job.out ?? 'shots/skier.png');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await sheet.screenshot({ fullPage: true }));
  console.log('wrote', out);
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed);
