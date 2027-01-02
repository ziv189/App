// What flow looks like (src/view/flow), in seconds and without the mountain: every shot of the dive, and a jump with all of you who
// have stayed behind in the air.
//
//   node tools/flow.mjs --dive 0.4,0.6,0.9,1.2,1.6,2.2 --out shots/dive.png     seconds into the dive. short0.3 is the short one
//   node tools/flow.mjs --dive3 0.4,1.2,2.2 --out shots/blood.png               the dive of another level: --dive2, --dive3, --dive4
//   node tools/flow.mjs --flight3 0.1,0.3,0.5 --at 2.6 --out shots/into.png     the same with you, from the moment the camera leaves its
//                                                                               place behind you, so many seconds into a run
//   node tools/flow.mjs --jump 4.7,5.2 --level 3 --out shots/jump.png           seconds into a run that begins at Pour, in this level of flow
//
// --dive is --dive2. Before the seconds of a dive can stand `short`, and also `calm`, as with a steady horizon, and `still`, for a
// heart that doesn't beat. 0.4:2.4:0.05 is every twentieth of a second from 0.4 to 2.4. --behind is a picture of the mountain to come
// out to, and --each shots/x_ also keeps every picture by itself. --level 0,1,2,3,4 shows every moment of the jump in each of them, 0 is
// without flow. More: --width 640 --height 400 --cols 3

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { args, number, root } from './open.mjs';

const width = number('width', 640);
const height = number('height', 400);
const cols = number('cols', 3);
const times = (list) => (list ? list.split(',').flatMap(every) : []);
/** 0.4:2.4:0.05 is every twentieth of a second from 0.4 to 2.4. */
function every(t) {
  const [, how, span] = /^([a-z]*)(.*)$/.exec(t);
  const [from, to, step] = span.split(':').map(Number);
  return step ? Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => how + Number((from + i * step).toFixed(3))) : [t];
}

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
  const shots = [];
  const keep = async (name) => {
    shots.push([name, (await page.screenshot({ type: 'png' })).toString('base64')]);
    if (args.each) writeFileSync(`${args.each}${name.replace(/[^\w.]+/g, '_')}.png`, Buffer.from(shots.at(-1)[1], 'base64'));
  };
  args.dive2 ??= args.dive;
  if (args.dive2 || args.dive3 || args.dive4) {
    const behind = args.behind ? `data:image/${args.behind.split('.').pop().replace('jpg', 'jpeg')};base64,${readFileSync(args.behind).toString('base64')}` : null;
    const bytes = await page.evaluate(async (behind) => (window.dives = await (await import('/tools/flow.page.js')).dives(behind)).bytes, behind);
    console.log(`all dives together: ${Math.round(bytes / 1e6)} MB on the graphics chip`);
    for (const level of [2, 3, 4]) {
      for (const t of times(args[`dive${level}`])) {
        const { drawCalls, triangles } = await page.evaluate(([at, more]) => window.dives.shot(at, more), [Number(t.replace(/[a-z]+/g, '')), { level, short: t.includes('short'), calm: t.includes('calm'), still: t.includes('still') }]);
        console.log(`level ${level}, ${t}: ${drawCalls} draws, ${Math.round(triangles / 1000)},000 triangles`);
        await keep(`${level}: ${t}`);
      }
    }
  }
  if (args.jump || args.flight2 || args.flight3 || args.flight4) {
    const echo = await page.evaluate(async () => (window.flow = await (await import('/tools/flow.page.js')).start()).echo);
    console.log(`one of you in the air: ${echo.points} points, ${echo.triangles} triangles`);
  }
  for (const level of [2, 3, 4]) {
    for (const t of times(args[`flight${level}`])) {
      for (const at of times(args.at ?? '2.6')) {
        await page.evaluate(([t, more]) => window.flow.flight(t, more), [Number(t.replace('short', '')), { level, short: t.startsWith('short'), at: Number(at) }]);
        await keep(`${level}: ${t}, at ${at} s`);
      }
    }
  }
  for (const t of times(args.jump)) {
    for (const level of times(args.level ?? '2')) {
      await page.evaluate(([at, level]) => window.flow.jump(at, { level }), [Number(t), Number(level)]);
      await keep(`${t} s, level ${level}`);
    }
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
