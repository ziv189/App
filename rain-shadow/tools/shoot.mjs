// Films the real game in a real browser with a bot at the controls, and lays the frames out on
// one sheet so you can look at movement without playing a video.
//
//   node tools/shoot.mjs --bot straight --from 7 --to 11 --every 0.25 --out shots/straight.png
//
// Bots live in test/bots.js. WebGPU here usually runs on the processor, so it is slow but true.

import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(
  process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => {
    const [k, ...v] = a.trim().split(' ');
    return [k, v.join(' ') || 'true'];
  }),
);
const number = (k, d) => (args[k] === undefined ? d : Number(args[k]));

let playwright;
for (const from of [import.meta.url, 'file:///']) {
  try {
    playwright = createRequire(from)('playwright');
    break;
  } catch {}
}
if (!playwright) throw new Error('This needs Playwright. Run: npm i -D playwright');

// Its own quiet server: no hot reload, so editing a file never disturbs a shoot in progress.
const { createServer } = await import('vite');
const server = await createServer({
  root,
  logLevel: 'error',
  server: { port: number('port', 5200 + Math.floor(Math.random() * 3000)), hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
await server.listen();
const port = server.httpServer.address().port;

const width = number('width', 640);
const height = number('height', 400);
// WebGPU without a graphics chip needs all four of these; with fewer, the first frame loses the device.
const gpu = ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader'];
const browser = await playwright.chromium.launch({ args: gpu });
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}]`, m.text().slice(0, 600)));
  page.on('pageerror', (e) => {
    failed = 1;
    console.log('[page error]', e.message);
  });
  await page.goto(`http://localhost:${port}/#lab`);
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  const from = number('from', 0);
  const to = number('to', 6);
  const every = number('every', 0.5);
  const cols = number('cols', 5);
  const out = resolve(root, args.out ?? 'shots/sheet.png');
  mkdirSync(dirname(out), { recursive: true });
  await page.evaluate(
    async ({ bot, options, place, help, limit, eye }) => {
      const { bots } = await import('/test/bots.js');
      const lab = window.lab;
      lab.skier.help = help;
      lab.skier.limit = limit;
      lab.place(place);
      lab.bot = bots[bot](options);
      lab.memory = {};
      lab.t = 0;
      lab.eye = eye;
      lab.log = [];
      const on = lab.skier.on;
      lab.skier.on = (type, a, b, c) => {
        on(type, a, b, c);
        if (type !== 'thump') lab.log.push(`${lab.t.toFixed(2)} ${type} ${a ?? ''} ${b ?? ''} ${c ?? ''} ${type === 'fall' ? lab.skier.why : ''}`);
      };
      lab.frame = () => {
        const dt = 1 / 60;
        for (const k in lab.pad) lab.pad[k] = 0;
        lab.bot(lab.pad, lab.skier, lab.memory, lab.t);
        lab.advance(dt);
        lab.show(dt);
        lab.t += dt;
      };
      lab.photo = async (until) => {
        while (lab.t < until - 1e-6) lab.frame();
        await new Promise((r) => requestAnimationFrame(r));
        lab.stage.draw();
        await lab.stage.renderer.backend.device.queue.onSubmittedWorkDone();
        return lab.t;
      };
    },
    {
      bot: args.bot ?? 'straight',
      options: args.options ? JSON.parse(args.options) : {},
      place: args.place ?? 'pour',
      help: args.help ?? 'session',
      limit: args.limit ?? 'real',
      eye: args.eye ?? 'glide',
    },
  );
  const shots = [];
  let next = from;
  while (next <= to + 1e-6) {
    const t = await page.evaluate((until) => window.lab.photo(until), next);
    shots.push([t, (await page.screenshot({ type: 'png' })).toString('base64')]);
    next += every;
  }
  console.log((await page.evaluate(() => window.lab.log)).join('\n'));
  const sheet = await browser.newPage({ viewport: { width: Math.min(shots.length, cols) * width, height: 100 } });
  await sheet.setContent(
    `<style>body{margin:0;display:grid;grid-template-columns:repeat(${Math.min(shots.length, cols)},${width}px);background:#000}div{position:relative}img{display:block;width:${width}px}b{position:absolute;left:6px;top:4px;font:700 15px sans-serif;color:#ff0;text-shadow:0 0 3px #000}</style>` +
      shots.map(([t, d]) => `<div><img src="data:image/png;base64,${d}"><b>${t.toFixed(2)}</b></div>`).join(''),
  );
  await sheet.waitForTimeout(100);
  writeFileSync(out, await sheet.screenshot({ fullPage: true }));
  console.log('wrote', out);
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed);
