// Runs the 60-second speed test (p.23) in the local Chromium and prints its report.
//
//   node tools/speed.mjs             all of it. A minute of skiing takes many minutes without a graphics chip
//   node tools/speed.mjs --quick     every line of the report in about half a minute
//   node tools/speed.mjs --blind     the whole run in real time with nothing drawn: is the timing right?
//   node tools/speed.mjs --leaks     no browser: ski for ten minutes in Node, see what piles up and how long it takes
//
// In between: --run 6 (seconds of skiing) --moments 1 (still pictures, of 3) --draws 4 (of each one)
//             --shrink 4 (sizes divided by this) --width 480 --height 300 --hz 120 (pretend the screen does)
// Hidden test browsers draw without the graphics chip, "and then the numbers mean nothing" (p.23). This is
// for checking that the test works. The real numbers come from the button on the map, on a real computer.

import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(
  process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => {
    const [name, ...value] = a.trim().split(' ');
    return [name, value.join(' ') || 'true'];
  }),
);
const number = (name, otherwise) => (args[name] === undefined ? otherwise : Number(args[name]));

if (args.leaks) await huntLeaks(number('minutes', 10));
else await runInBrowser();
process.exit(0);

// ------------------------------------------------------------------------------------- the browser

async function runInBrowser() {
  let playwright;
  for (const from of [import.meta.url, 'file:///']) {
    try {
      playwright = createRequire(from)('playwright');
      break;
    } catch {}
  }
  if (!playwright) throw new Error('This needs Playwright. Run: npm i -D playwright');

  const { createServer } = await import('vite');
  const server = await createServer({
    root,
    logLevel: 'error',
    server: { port: number('port', 5200 + Math.floor(Math.random() * 3000)), hmr: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  await server.listen();
  const { port } = server.httpServer.address();
  // WebGPU without a graphics chip needs all four of these, see shoot.mjs.
  const gpu = ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--enable-precise-memory-info'];
  const browser = await playwright.chromium.launch({ args: gpu });
  let trouble = 0;
  try {
    const page = await browser.newPage({ viewport: { width: number('width', 320), height: number('height', 200) }, deviceScaleFactor: number('dpr', 1) });
    page.on('console', (m) => {
      if (!['error', 'warning'].includes(m.type())) return;
      trouble++;
      console.log(`[${m.type()}]`, m.text().slice(0, 600));
    });
    page.on('pageerror', (e) => {
      trouble++;
      console.log('[page error]', e.stack);
    });
    if (args.hz) await page.addInitScript(pretendScreen, number('hz', 60));
    await page.goto(`http://localhost:${port}/#lab`);
    await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });

    const quick = args.quick ? { run: 6, moments: 1, draws: 3, shrink: 8 } : {};
    const short = { run: number('run', quick.run), moments: number('moments', quick.moments), draws: number('draws', quick.draws), shrink: number('shrink', quick.shrink) };
    for (const key in short) if (short[key] === undefined) delete short[key];
    const { text, wrong } = await page.evaluate(theTest, { short, blind: Boolean(args.blind) });
    console.log(text);
    console.log(wrong.length ? `\nNOT put back after the test: ${wrong.join('; ')}` : '\nAfter the test everything was back as it was.');
    if (wrong.length || trouble) process.exitCode = 1;
  } finally {
    await browser.close();
    await server.close();
  }
}

/** Runs in the page: does what the game does with the test, and compares before and after. */
async function theTest({ short, blind }) {
  const { makeSpeedTest } = await import('/src/perf/speedtest.js');
  const { lab } = window;
  const { stage, skier } = lab;
  const { renderer, scene, camera } = stage;
  if (blind) stage.draw = () => {};

  // Somewhere in the middle of a run, with settings of somebody's own.
  Object.assign(skier, { help: 'feet', limit: 'pushed', autoCrouch: true });
  lab.place('pour');
  lab.scale = 0.9;
  lab.fit();
  for (let i = 0; i < 90; i++) {
    lab.pad.push = i % 40 < 10 ? 1 : 0;
    lab.advance(1 / 60);
    lab.show(1 / 60);
  }
  const look = () => {
    const { cuts, ...rest } = skier; // `cuts` counts how often the skier was put somewhere, so it goes up
    const out = {
      skier: JSON.stringify(rest), scale: lab.scale, size: `${renderer.domElement.width} ${renderer.domElement.height}`,
      camera: `${camera.fov} ${camera.aspect}`, step: String(Object.hasOwn(skier, 'step')), tell: String(skier.on), pad: JSON.stringify(lab.pad),
      drawing: `${renderer.toneMapping} ${renderer.outputColorSpace} ${scene.children.length}`,
      place: JSON.stringify([lab.now.p, lab.now.v, lab.now.q, lab.now.mode, lab.now.sand]), visible: '', shadows: '',
    };
    scene.traverse((o) => {
      out.visible += o.visible ? 1 : 0;
      if (o.isLight && o.shadow) out.shadows += o.shadow.autoUpdate;
    });
    return out;
  };
  lab.pad.push = 0;
  lab.advance(0);
  const before = look();

  const test = makeSpeedTest(lab, short);
  test.start();
  await new Promise((done, failed) => {
    let last = performance.now();
    renderer.setAnimationLoop((t) => {
      const dt = Math.min(0.1, Math.max(0, (t - last) / 1000));
      last = t;
      try {
        if (!test.frame(t, dt)) return;
        renderer.setAnimationLoop(null);
        done();
      } catch (e) {
        renderer.setAnimationLoop(null);
        failed(e);
      }
    });
  });
  test.stop();
  const after = look();
  return { text: test.report(), wrong: Object.keys(before).filter((k) => before[k] !== after[k]).map((k) => `${k}: ${before[k].slice?.(0, 200) ?? before[k]} is now ${after[k].slice?.(0, 200) ?? after[k]}`) };
}

/** Runs in the page before anything else: a screen that shows this many pictures a second. */
function pretendScreen(hz) {
  let n = 0;
  const waiting = [];
  const zero = performance.now();
  const beat = () => {
    // Skip the pictures that were missed, as a real screen does.
    n = Math.max(n + 1, Math.ceil(((performance.now() - zero) * hz) / 1000));
    setTimeout(() => {
      const t = zero + (n * 1000) / hz;
      for (const f of waiting.splice(0)) f(t);
      beat();
    }, Math.max(0, zero + (n * 1000) / hz - performance.now()));
  };
  window.requestAnimationFrame = (f) => waiting.push(f);
  window.cancelAnimationFrame = () => {};
  beat();
}

// ------------------------------------------------------------------------------------------ in Node

/**
 * The same run over and over, with everything that follows the skier but nothing drawn. New objects
 * pile up until the browser stops the game to clear them away (p.22, habit 2), so there should be few.
 */
async function huntLeaks(minutes) {
  const { setFlagsFromString } = await import('node:v8');
  const { runInNewContext } = await import('node:vm');
  setFlagsFromString('--expose-gc');
  const clear = globalThis.gc ?? runInNewContext('gc');
  const THREE = await import('three/webgpu');
  const { makePlay } = await import('../src/play.js');
  const { makePilot, RUN } = await import('../src/perf/pilot.js');

  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(sun, sun.target, new THREE.HemisphereLight());
  const nothing = () => {};
  const stage = {
    scene, sun, camera: new THREE.PerspectiveCamera(88, 1.6, 0.08, 4000), toSun: new THREE.Vector3(0.42, 0.8, 0.44).normalize(),
    renderer: { setDrawingBufferSize: nothing }, follow: nothing, setMood: nothing, draw: nothing,
  };
  const play = makePlay(stage);
  const { skier } = play;
  const step = Object.getPrototypeOf(skier).step;

  const heap = () => {
    clear();
    clear();
    return process.memoryUsage().heapUsed;
  };
  const mb = (bytes) => (bytes / 1e6).toFixed(2);
  let pilot;
  skier.step = (pad) => {
    pilot.step(pad);
    step.call(skier, pad);
  };
  const minute = () => {
    play.place('shack');
    pilot = makePilot(skier);
    let skiing = 0;
    let moving = 0;
    for (let i = 0; i < RUN * 60; i++) {
      const a = performance.now();
      play.advance(1 / 60);
      const b = performance.now();
      play.show(1 / 60);
      skiing += b - a;
      moving += performance.now() - b;
    }
    return { skiing: skiing / (RUN * 60), moving: moving / (RUN * 60) };
  };

  minute(); // the first one still gets faster while it runs
  const start = heap();
  let end = start;
  const total = { skiing: 0, moving: 0 };
  let garbage = 0;
  for (let i = 1; i <= minutes; i++) {
    const before = process.memoryUsage().heapUsed;
    const time = minute();
    garbage += Math.max(0, process.memoryUsage().heapUsed - before);
    end = heap();
    total.skiing += time.skiing / minutes;
    total.moving += time.moving / minutes;
    console.log(`minute ${i}: ${mb(end)} MB in use, ${mb(end - start)} more than at the start. ${time.skiing.toFixed(3)} ms skiing, ${time.moving.toFixed(3)} ms moving things, per frame`);
  }
  console.log(`\nIn ${minutes} minutes of skiing the memory grew by ${mb(end - start)} MB. ${skier.cuts} places, ${pilot.seen.falls} falls in the last minute.`);
  console.log(`Processor per frame at 60 a second: ${total.skiing.toFixed(3)} ms skiing + ${total.moving.toFixed(3)} ms moving things = ${(total.skiing + total.moving).toFixed(3)} ms.`);
  console.log(`About ${Math.round(garbage / minutes / (RUN * 60))} bytes a frame were made and thrown away, at least.`);
}
