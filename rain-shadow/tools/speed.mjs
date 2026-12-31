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
  const flags = [
    '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader',
    '--enable-precise-memory-info',
  ];
  const browser = await playwright.chromium.launch({ args: flags });
  // What the made-up chip takes for each part at 1920 by 1200, in ms, and for rebuilding a small picture.
  const slow = number('slow', 1);
  const costs = { ground: 1.24, trees: 0.83, shadows: 0.31, skier: 0.06, marks: 0.17, rest: 0.64, rebuild: 0.9 };
  for (const part in costs) costs[part] *= slow;
  try {
    const [width, height, dpr] = args.pretend ? [1512, 861, 2] : [320, 200, 1];
    const page = await browser.newPage({
      viewport: { width: number('width', width), height: number('height', height) },
      deviceScaleFactor: number('dpr', dpr),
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
    for (const name of ['run', 'moments', 'draws', 'shrink']) {
      if (args[name] || quick[name]) short[name] = number(name, quick[name]);
    }
    const { text, wrong, stills } = await page.evaluate(theTest, short);
    console.log(text);
    if (args.pretend) checkSums(costs, stills, text);
    if (wrong.length) {
      console.log(`\nNOT put back after the test: ${wrong.join('; ')}`);
      process.exitCode = 1;
    } else console.log('\nAfter the test everything was back as it was.');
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
    const { now, scale, pad } = lab;
    const canvas = renderer.domElement;
    const out = {
      skier: JSON.stringify(rest),
      marker: JSON.stringify(skier.marker),
      settings: `${skier.help} ${skier.limit} ${skier.autoCrouch}`,
      hooks: `${Object.hasOwn(skier, 'step')} ${skier.on}`,
      pad: JSON.stringify(pad),
      size: `${scale}: ${canvas.width} by ${canvas.height}, ${camera.fov} ${camera.aspect}`,
      drawing: `${renderer.toneMapping} ${renderer.outputColorSpace}, ${scene.children.length} things`,
      picture: `${now.mode} ${now.sand} ${Math.hypot(now.p.x - skier.p.x, now.p.y - skier.p.y, now.p.z - skier.p.z) < 0.2}`,
      visible: '',
      shadows: '',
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
  const wrong = [];
  for (const k in before) if (before[k] !== after[k]) wrong.push(`${k}: ${before[k].slice(0, 200)} is now ${after[k].slice(0, 200)}`);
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
  const { stage } = lab;
  const { renderer, sun } = stage;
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
  /** One picture: this share of the pixels, and what it costs to make it bigger again. */
  const picture = (share, more) => {
    const a = performance.now();
    while (performance.now() - a < 0.6); // what it takes the processor
    renderer.info.render.drawCalls += 70;
    renderer.info.render.triangles += 200000;
    let ms = costs.rest;
    for (const part of ['ground', 'trees', 'skier', 'marks']) if (seen(part)) ms += costs[part];
    const pixels = (renderer.domElement.width * renderer.domElement.height) / (1920 * 1200);
    work(ms * pixels * share * share + (sun.shadow.autoUpdate ? costs.shadows : 0) + more);
  };
  stage.draw = () => picture(1, 0);
  renderer.render = () => { // only the rebuilt pictures still come this way
    const { sizes } = window.test.facts.stills.find((s) => s.sizes.length < 3);
    picture([1, 2 / 3, 1 / 2][sizes.length], costs.rebuild);
  };
  const round = (ms) => Math.floor(ms * 10) / 10;
  const when = (t) => new Promise((done) => {
    const look = () => (performance.now() > t() ? done() : setTimeout(look, 4));
    look();
  });
  let answers = Promise.resolve(); // one after the other, the way three.js reads them back
  backend.beginTimer = () => (timer = { start: null, end: null });
  backend.endTimer = ({ start, end }) => {
    timer = null;
    answers = answers.then(() => when(() => end + 3));
    return answers.then(() => ({ start: round(start), end: round(end), delta: round(end) - round(start) }));
  };
  backend.device.queue.onSubmittedWorkDone = () => when(() => window.chipBusyTo);
}

/** Did the test find what the made-up chip really costs? */
function checkSums(costs, stills, text) {
  const [, w, h] = /Draw size during the run: (\d+) by (\d+)/.exec(text);
  const scale = (w * h) / (1920 * 1200);
  let worst = 0;
  const check = (found, really) => { worst = Math.max(worst, Math.abs(found - really)); };
  for (const { parts, sizes } of stills) {
    // The spruce are not there at all on the sand, and then they cost nothing.
    const really = { ...costs, trees: parts.trees.chip > costs.trees / 2 ? costs.trees : 0 };
    const sum = really.ground + really.trees + really.skier + really.marks + really.rest;
    for (const part of ['ground', 'trees', 'skier', 'marks', 'rest']) check(parts[part].chip, really[part] * scale);
    check(parts.shadows.chip, costs.shadows);
    check(parts.all.chip, sum * scale + costs.shadows);
    sizes.forEach((s, i) => check(s.chip.ms, sum * [1, 4 / 9, 1 / 4][i] + costs.shadows + (i ? costs.rebuild : 0)));
  }
  const most = 0.03 + 0.03 * (costs.ground + costs.trees + costs.rest);
  const good = worst < most;
  console.log(`\nThe made-up chip: the largest error in any number is ${worst.toFixed(3)} ms.`, good ? 'Good.' : 'The sums are WRONG.');
  if (!good) process.exitCode = 1;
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
    scene, sun, follow: nothing, setMood: nothing, draw: nothing,
    camera: new THREE.PerspectiveCamera(88, 1.6, 0.08, 4000),
    toSun: new THREE.Vector3(0.42, 0.8, 0.44).normalize(),
    renderer: { setDrawingBufferSize: nothing },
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
  const per = ({ skiing, moving }) => `${skiing.toFixed(3)} ms for skiing and ${moving.toFixed(3)} ms for moving things`;
  for (let i = 1; i <= minutes; i++) {
    const before = used();
    const time = minute();
    garbage += Math.max(0, used() - before);
    end = heap();
    total.skiing += time.skiing / minutes;
    total.moving += time.moving / minutes;
    console.log(`minute ${i}: ${mb(end)} MB in use, ${mb(end - start)} more than at the start. A frame took ${per(time)}.`);
  }
  const grew = Math.round((end - start) / minutes / FRAMES);
  console.log(`\nIn ${minutes} minutes of skiing the memory grew by ${mb(end - start)} MB, ${grew} bytes a frame.`);
  console.log(`The last minute had ${pilot.seen.falls} falls in it.`);
  console.log(`The processor, at 60 frames a second: ${per(total)}, ${(total.skiing + total.moving).toFixed(3)} ms a frame together.`);
  console.log(`At least ${Math.round(garbage / minutes / FRAMES)} bytes a frame were made and thrown away.`);
}
