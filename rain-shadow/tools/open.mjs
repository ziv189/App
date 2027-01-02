// Opens the real game in the local Chromium, held still, for the filming tools. WebGPU here usually
// runs on the processor: true pictures, meaningless frame times.

import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** `--name value` pairs. */
export const args = Object.fromEntries(
  process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => {
    const [k, ...v] = a.trim().split(' ');
    return [k, v.join(' ') || 'true'];
  }),
);
export const number = (k, d) => (args[k] === undefined ? d : Number(args[k]));

function findPlaywright() {
  for (const from of [import.meta.url, 'file:///']) {
    try {
      return createRequire(from)('playwright');
    } catch {}
  }
  throw new Error('This needs Playwright. Run: npm i -D playwright');
}

/**
 * Runs `work(page, browser)` with a bot ready on the page: `lab.photo(t)` skis on to second t and draws.
 * `flags` are extra switches for the browser, `early(page)` runs before the game loads. Answers 1 if the
 * page complained about anything.
 */
export async function withGame({ width, height, sharp = 1, flags = [], early }, work) {
  // Its own quiet server: no hot reload, so editing a file never disturbs a shoot in progress.
  const { createServer } = await import('vite');
  const server = await createServer({
    root,
    logLevel: 'error',
    server: { port: number('port', 5200 + Math.floor(Math.random() * 700)), hmr: false }, // browsers refuse some ports above
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  await server.listen();
  // Without a graphics chip it needs all four of these; with fewer, the first frame loses the device.
  const gpu = ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader'];
  const browser = await findPlaywright().chromium.launch({ args: [...gpu, ...flags] });
  let failed = 0;
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: sharp });
    page.on('console', (m) => {
      if (!['error', 'warning'].includes(m.type())) return;
      failed = 1;
      console.log(`[${m.type()}]`, m.text().slice(0, 600));
    });
    page.on('pageerror', (e) => {
      failed = 1;
      console.log('[page error]', e.stack);
    });
    await early?.(page);
    await page.goto(`http://localhost:${server.httpServer.address().port}/#lab`);
    await page.waitForFunction(() => window.lab?.ready, null, { timeout: 300000 });
    await page.evaluate(putBotOn, {
      bot: args.bot ?? 'straight',
      options: args.options ? JSON.parse(args.options) : {},
      place: args.place ?? 'pour',
      help: args.help ?? 'session',
      limit: args.limit ?? 'real',
    });
    await work(page, browser);
  } finally {
    await browser.close();
    await server.close();
  }
  return failed;
}

/** Runs inside the page. */
async function putBotOn({ bot, options, place, help, limit }) {
  const { bots } = await import('/test/bots.js');
  const lab = window.lab;
  lab.skier.help = help;
  lab.skier.limit = limit;
  lab.place(place);
  lab.bot = bots[bot](options);
  lab.memory = {};
  lab.t = 0;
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
  lab.photo = async (until, eye) => {
    while (lab.t < until - 1e-6) lab.frame();
    if (eye) {
      // A camera of its own, placed from the skier: meters in front, up and to the right.
      const { p, v } = lab.now;
      const l = Math.hypot(v.x, v.z) || 1;
      const put = ([ahead, up, right]) => [p.x + (v.x * ahead - v.z * right) / l, p.y + up, p.z + (v.z * ahead + v.x * right) / l];
      const { camera } = lab.stage;
      camera.position.set(...put(eye.from));
      camera.fov = eye.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(...put(eye.at));
      camera.rotateZ(((eye.roll ?? 0) * Math.PI) / 180);
      camera.updateMatrixWorld();
    }
    await new Promise((r) => requestAnimationFrame(r));
    lab.stage.draw();
    await lab.stage.renderer.backend.device.queue.onSubmittedWorkDone();
    return lab.t;
  };
}
