// Runs the 60-second speed test (p.23) in the local Chromium and prints its report.
//
//   node tools/speed.mjs --quick     every line of the report, in about a minute
//   node tools/speed.mjs             all of it. Without a graphics chip that takes half an hour
//   node tools/speed.mjs --pretend   all of it in real time, with a made-up graphics chip that costs what it
//                                    is told to. So here the numbers can be checked, and they are
//   node tools/speed.mjs --leaks     no browser: ski for ten minutes in Node, see what piles up and how long it takes
//
// More: --run 6 (seconds of skiing) --moments 1 (still pictures, of 3) --draws 4 (of each one)
//       --shrink 4 (sizes divided by this) --width 480 --height 300 --dpr 2 --minutes 3
//       and with --pretend: --hz 120 (what the screen shows) --slow 4 (a chip that takes this much longer)
//
// Hidden test browsers draw without the graphics chip, "and then the numbers mean nothing" (p.23). The real
// ones come from the line on the map, "Run the 60-second speed test", on a real computer.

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
process.exit();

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
  // WebGPU without a graphics chip needs the first four of these, see shoot.mjs.
  const flags = ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--enable-precise-memory-info'];
  const browser = await playwright.chromium.launch({ args: flags });
  // What the made-up chip takes for each part at 1920 by 1200, in ms, and for rebuilding a small picture.
  const slow = number('slow', 1);
  const costs = { ground: 1.24, trees: 0.83, shadows: 0.31, skier: 0.06, marks: 0.17, rest: 0.64, rebuild: 0.9 };
  for (const part in costs) costs[part] *= slow;
  try {
    const small = args.pretend ? [1512, 861, 2] : [320, 200, 1];
    const page = await browser.newPage({
      viewport: { width: number('width', small[0]), height: number('height', small[1]) }, deviceScaleFactor: number('dpr', small[2]),
    });
    page.on('console', (m) => {
      if (!['error', 'warning'].includes(m.type())) return;
      process.exitCode = 1;
      console.log(`[${m.type()}]`, m.text().slice(0, 600));
    });
    page.on('pageerror', (e) => {
      process.exitCode = 1;
      console.log('[page error]', e.stack);
    });
    if (args.pretend) await page.addInitScript(pretendScreen, number('hz', 60));
    await page.goto(`http://localhost:${port}/#lab`);
    await page.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
    if (args.pretend) await page.evaluate(pretendChip, costs);

    const quick = args.quick ? { run: 3, moments: 1, draws: 2, shrink: 8 } : {};
    const short = {};
    for (const name of ['run', 'moments', 'draws', 'shrink']) if (args[name] || quick[name]) short[name] = number(name, quick[name]);
    const { text, wrong, stills } = await page.evaluate(theTest, short);
    console.log(text);
    if (args.pretend) checkSums(costs, stills, text);
    console.log(wrong.length ? `\nNOT put back after the test: ${wrong.join('; ')}` : '\nAfter the test everything was back as it was.');
    if (wrong.length) process.exitCode = 1;
  } finally {
    await browser.close();
    await server.close();
  }
}

/** Runs in the page: does what the game does with the test, and compares before and after. */
async function theTest(short) {
  const { makeSpeedTest } = await import('/src/perf/speedtest.js');
  const { lab } = window;
  const { skier } = lab;
  const { renderer, scene, camera } = lab.stage;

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
  lab.pad.push = 0;
  const look = () => {
    const { cuts, ...rest } = skier; // `cuts` counts how often the skier was put somewhere, so it goes up
    const out = {
      skier: JSON.stringify(rest), marker: JSON.stringify(skier.marker), settings: `${skier.help} ${skier.limit} ${skier.autoCrouch}`,
      scale: lab.scale, size: `${renderer.domElement.width} by ${renderer.domElement.height}`, camera: `${camera.fov} ${camera.aspect}`,
      hooks: `${Object.hasOwn(skier, 'step')} ${skier.on}`, pad: JSON.stringify(lab.pad), things: scene.children.length,
      drawing: `${renderer.toneMapping} ${renderer.outputColorSpace}`, shown: `${lab.now.mode} ${lab.now.sand}`,
      near: Math.hypot(lab.now.p.x - skier.p.x, lab.now.p.y - skier.p.y, lab.now.p.z - skier.p.z) < 0.2, visible: '', shadows: '',
    };
    scene.traverse((o) => {
      out.visible += o.visible ? 1 : 0;
      if (o.isLight && o.shadow) out.shadows += o.shadow.autoUpdate;
    });
    return out;
  };
  const before = look();

  const test = makeSpeedTest(lab, short);
  window.test = test;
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
  const short_ = (x) => String(x).slice(0, 200);
  const wrong = Object.keys(before).filter((k) => before[k] !== after[k]).map((k) => `${k}: ${short_(before[k])} is now ${short_(after[k])}`);
  return { text: test.report(), wrong, stills: test.facts.stills };
}

// ------------------------------------------------------------------------------ a made-up machine

/** Runs in the page before anything else: a screen that shows this many pictures a second. */
function pretendScreen(hz) {
  window.chipBusyTo = 0;
  const waiting = [];
  const zero = performance.now();
  const every = 1000 / hz;
  let n = 0;
  const beat = () => {
    n = Math.max(n + 1, Math.ceil((performance.now() - zero) / every)); // pictures that were missed are gone
    setTimeout(() => {
      // Like in a real browser, no new picture is asked for while the last one is far from done.
      if (window.chipBusyTo - performance.now() < every) for (const f of waiting.splice(0)) f(zero + n * every);
      beat();
    }, Math.max(0, zero + n * every - performance.now()));
  };
  window.requestAnimationFrame = (f) => waiting.push(f);
  window.cancelAnimationFrame = () => {};
  beat();
}

/**
 * Runs in the page: a graphics chip whose true costs are known. Like a real one it answers late, rounds to
 * 0.1 ms, starts on the next picture before it is done with the last, has a hiccup now and then, and slows
 * down when there is little to do.
 */
function pretendChip(costs) {
  const { lab } = window;
  const { renderer, scene, sun } = lab.stage;
  const { backend } = renderer;
  let seed = 3;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let timer = null;
  let load = 0;
  const work = (ms) => {
    const now = performance.now();
    load *= Math.exp(-Math.max(0, now - window.chipBusyTo) / 30);
    const lazy = 1 + 1.2 * Math.max(0, 1 - load / 0.5);
    const long = ms * lazy * (1 + (random() - random()) * 0.03) * (random() < 0.01 ? 1.3 : 1);
    const start = Math.max(now + 0.4, window.chipBusyTo - 0.15);
    window.chipBusyTo = Math.max(now + 0.4, window.chipBusyTo) + long;
    load += (1 - load) * (1 - Math.exp(-long / 30));
    if (timer) {
      timer.start ??= start;
      timer.end = window.chipBusyTo;
    }
  };
  const seen = (part) => [lab.parts[part]].flat().some((o) => o.visible);
  renderer.render = (what) => {
    const a = performance.now();
    while (performance.now() - a < 0.6); // what it takes the processor
    const pixels = (renderer.domElement.width * renderer.domElement.height) / (1920 * 1200);
    const shadows = sun.shadow.autoUpdate ? costs.shadows : 0;
    const picture = ['ground', 'trees', 'skier', 'marks'].reduce((sum, part) => sum + (seen(part) ? costs[part] : 0), costs.rest);
    renderer.info.render.drawCalls += 70;
    renderer.info.render.triangles += 200000;
    if (what === scene) return work(picture * pixels + shadows);
    const share = [1, 2 / 3, 1 / 2][window.test.facts.stills.find((s) => s.sizes.length < 3).sizes.length];
    return work(picture * pixels * share * share + shadows + costs.rebuild);
  };
  const round = (ms) => Math.floor(ms * 10) / 10;
  const when = (t) => new Promise((done) => {
    const look = () => (performance.now() > t() ? done() : setTimeout(look, 4));
    look();
  });
  backend.beginTimer = () => (timer = { start: null, end: null });
  backend.endTimer = ({ start, end }) => {
    timer = null;
    return when(() => end + 3).then(() => ({ start: round(start), end: round(end), delta: round(end) - round(start) }));
  };
  backend.device.queue.onSubmittedWorkDone = () => when(() => window.chipBusyTo);
}

/** Did the test find what the made-up chip really costs? */
function checkSums(costs, stills, text) {
  const [, w, h] = /Draw size during the run: (\d+) by (\d+)/.exec(text);
  const scale = (w * h) / (1920 * 1200);
  let worst = 0;
  for (const { parts, sizes } of stills) {
    const sum = Object.keys(parts).reduce((s, part) => s + (part === 'all' || part === 'shadows' || !costs[part] ? 0 : part === 'rest' || parts[part].chip > 0.03 ? costs[part] : 0), 0);
    for (const part in parts) {
      const true_ = part === 'shadows' ? costs.shadows : part === 'all' ? sum * scale + costs.shadows : costs[part] * scale;
      if (part !== 'trees' || parts[part].chip > 0.03) worst = Math.max(worst, Math.abs(parts[part].chip - true_));
    }
    sizes.forEach((s, i) => {
      const share = [1, 2 / 3, 1 / 2][i];
      worst = Math.max(worst, Math.abs(s.chip.ms - (sum * share * share + costs.shadows + (i ? costs.rebuild : 0))));
    });
  }
  const most = 0.03 * (costs.ground + costs.trees + costs.rest) + 0.03;
  console.log(`\nThe made-up chip: the largest error in any number is ${worst.toFixed(3)} ms. ${worst < most ? 'Good.' : `That is more than ${most.toFixed(2)}, so the sums are WRONG.`}`);
  if (!(worst < most)) process.exitCode = 1;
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
  const play = makePlay({
    scene, sun, camera: new THREE.PerspectiveCamera(88, 1.6, 0.08, 4000), toSun: new THREE.Vector3(0.42, 0.8, 0.44).normalize(),
    renderer: { setDrawingBufferSize: nothing }, follow: nothing, setMood: nothing, draw: nothing,
  });
  const { skier } = play;
  const step = Object.getPrototypeOf(skier).step;
  let pilot;
  skier.step = (pad) => {
    pilot.step(pad);
    step.call(skier, pad);
  };

  const FRAMES = RUN * 60;
  const minute = () => {
    play.place('shack');
    pilot = makePilot(skier);
    let skiing = 0;
    let moving = 0;
    for (let i = 0; i < FRAMES; i++) {
      const a = performance.now();
      play.advance(1 / 60);
      const b = performance.now();
      play.show(1 / 60);
      skiing += b - a;
      moving += performance.now() - b;
    }
    return { skiing: skiing / FRAMES, moving: moving / FRAMES };
  };
  const used = () => process.memoryUsage().heapUsed;
  const heap = () => {
    clear();
    clear();
    return used();
  };
  const mb = (bytes) => (bytes / 1e6).toFixed(2);

  minute(); // the first two don't count: the code itself still gets faster, and buffers fill up
  minute();
  const start = heap();
  let end = start;
  let garbage = 0;
  const total = { skiing: 0, moving: 0 };
  for (let i = 1; i <= minutes; i++) {
    const before = used();
    const time = minute();
    garbage += Math.max(0, used() - before);
    end = heap();
    total.skiing += time.skiing / minutes;
    total.moving += time.moving / minutes;
    console.log(`minute ${i}: ${mb(end)} MB in use, ${mb(end - start)} more than at the start. ${time.skiing.toFixed(3)} ms for skiing and ${time.moving.toFixed(3)} for moving things in each frame`);
  }
  console.log(`\nIn ${minutes} minutes of skiing the memory grew by ${mb(end - start)} MB, ${Math.round((end - start) / minutes / FRAMES)} bytes a frame. ${pilot.seen.falls} falls in the last minute.`);
  console.log(`The processor at 60 frames a second: ${total.skiing.toFixed(3)} ms for skiing + ${total.moving.toFixed(3)} ms for moving things = ${(total.skiing + total.moving).toFixed(3)} ms a frame.`);
  console.log(`At least ${Math.round(garbage / minutes / FRAMES)} bytes a frame were made and thrown away.`);
}
