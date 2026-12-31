// "One test run, every time" (p.23): the same 60 seconds of skiing on every machine, and four
// numbers at the end: the usual frame, the slowest 1%, the time each part takes, the memory in use.
//
//   const test = makeSpeedTest(play);
//   test.start();
//   every frame, in place of the normal game:   if (test.frame(t, dt)) read(test.report());
//   test.stop();                                everything is back as it was, also halfway through
//
// First it skis (pilot.js) and takes the time of every frame. Then it goes back to three moments of
// that run, holds them still and measures what each part costs and what each size costs (stills.js).
// report.js turns the numbers into words.

import { STEP } from '../sim/numbers.js';
import * as W from '../sim/world.js';
import { askChipName, meetMachine } from './machine.js';
import { makePilot, RUN } from './pilot.js';
import { median, writeReport } from './report.js';
import { makeChip, makeStills, SHOWN } from './stills.js';

const LATE = 1000 / 60 + 3; // ms: as patient as pace.js
const MOST = 40000; // frames: a minute on a 500 Hz screen, and then some
const LEAD = 2; // seconds of moving picture before each still one, so the spray is in the air
const PLACES = [['in the trees', 'trees'], ['landing on Pour', 'landing'], ['on the sand', 'sand']];

/** `short` makes a quick check of the test itself. Its numbers are worth less than usual. */
export function makeSpeedTest(play, short = {}) {
  const { run = RUN, settle = 3, moments = 3, draws = 40, shrink = 1 } = short;
  const { skier, stage } = play;
  const { renderer } = stage;
  const canvas = renderer.domElement;
  const last = Math.round(run / STEP);

  // One number per frame. Made once, so the test itself makes nothing new while skiing.
  const gap = new Float32Array(MOST); // ms from one frame to the next, as the screen shows them
  const ski = new Float32Array(MOST); // ms of the processor for the simulation
  const move = new Float32Array(MOST); // for moving the body, the camera and the rest
  const call = new Float32Array(MOST); // for telling the graphics chip what to draw
  const drawn = new Uint32Array(MOST); // draw calls
  const shapes = new Uint32Array(MOST); // triangles
  const glow = new Float32Array(MOST); // ms of the graphics chip

  let saved = null; // everything the test changes, as it was before
  let work = null; // what to do in the next frame
  let jobs = []; // and after the run
  let stills = null;
  let chip = null;
  let toGlow = null; // hears how long the chip took for each frame of the run
  let pilot = null;
  let ticks = 0; // steps skied
  let end = last; // and no further than this
  let silent = false; // nobody hears about what the skier does
  let facts = null;
  let text = '';
  let frames = 0;
  let timed = 0;
  let before = 0; // when the last frame was
  let hidden = 0; // how often the page had been hidden by then
  let began = 0;

  /** Only what happens after the first seconds counts. */
  const counting = () => ticks > facts.settle / STEP;

  // ------------------------------------------------------------------------------------ getting ready

  let beats = []; // ms between two pictures on this screen, counted while there is nothing to draw
  let beat = 0;

  function listen(t) {
    if (beat) beats.push(t - beat);
    beat = t;
    if (saved && beats.length < 80) requestAnimationFrame(listen);
  }

  function start() {
    if (saved) return;
    saved = {
      skier: remember(skier),
      slump: { ...W.slump },
      sand: W.isSand(skier.p.x),
      step: Object.hasOwn(skier, 'step') ? skier.step : null,
      tell: skier.on,
      scale: play.scale,
      size: [canvas.width, canvas.height],
      window: `${innerWidth} ${innerHeight}`,
    };
    facts = {
      run, settle: Math.min(settle, run / 4), shrink, shown: { w: Math.round(SHOWN.w / shrink), h: Math.round(SHOWN.h / shrink) }, late: LATE, date: new Date(),
      hidden: 0, unfocused: 0, resized: 0,
      timers: renderer.hasFeature('timestamp-query'), memory: [], machine: {}, stills: [], notes: [],
    };
    text = '';
    frames = timed = beat = before = hidden = began = 0;
    beats = [];
    chip = makeChip(renderer);
    const mine = chip; // an answer to a test that was broken off has nothing to say to this one
    toGlow = { hear: (ms) => { if (mine === chip && timed < MOST) glow[timed++] = ms; } };
    document.addEventListener('visibilitychange', sawHidden);
    addEventListener('resize', sawResize);

    // The pilot sits between the game and the skier. It sees every step, whatever the frame rate.
    const step = skier.step;
    skier.step = (pad) => {
      if (ticks >= end) return;
      pilot.step(pad);
      step.call(skier, pad);
      ticks++;
    };
    skier.on = (type, a, b, c) => {
      if (!silent || type === 'place') saved.tell(type, a, b, c);
    };
    play.scale = 1;
    play.fit();
    play.clear?.(); // no tracks from before, so there is the same to draw every time
    end = last;
    fromTheTop();
    stage.draw();

    // Fetch now what is needed later, or it would arrive in the middle of the run.
    const { machine, notes } = facts;
    let ready = false;
    Promise.all([
      import('./small.js').then((m) => m.makeSmall, () => { notes.push('The part that rebuilds a small picture did not load.'); }),
      meetMachine(renderer, machine),
    ]).then(([makeSmall]) => {
      facts.makeSmall = makeSmall;
      ready = true;
    });
    requestAnimationFrame(listen);
    work = () => {
      if (ready && beats.length >= 60) work = skiing;
    };
  }

  const sawHidden = () => { if (document.hidden) facts.hidden++; };
  const sawResize = () => { if (counting()) facts.resized++; };

  /** At Button Shack, as if the game had just been opened, with a new pilot. */
  function fromTheTop() {
    renew(skier);
    play.place('shack');
    pilot = makePilot(skier);
    ticks = 0;
    play.show(0);
  }

  // ------------------------------------------------------------------------------------- the run

  function skiing(t, dt) {
    began ||= t;
    // The first seconds don't count. Neither does the gap a hidden page leaves behind.
    const counts = counting() && facts.hidden === hidden && frames < MOST;
    hidden = facts.hidden;
    const a = performance.now();
    play.advance(dt);
    const b = performance.now();
    play.show(dt);
    const c = performance.now();
    if (counts) chip.time(stage.draw, toGlow);
    else stage.draw();
    const d = performance.now();
    if (counts) {
      gap[frames] = t - before;
      ski[frames] = b - a;
      move[frames] = c - b;
      call[frames] = d - c;
      drawn[frames] = renderer.info.render.drawCalls;
      shapes[frames] = renderer.info.render.triangles;
      if (frames % 60 === 0) weigh();
      frames++;
    }
    if (ticks >= last) {
      facts.took = t - began;
      work = afterwards;
    }
  }

  function weigh() {
    const heap = performance.memory?.usedJSHeapSize; // only Chrome says
    if (heap) facts.memory.push(heap);
  }

  /** Bytes that antialiasing takes, which three.js leaves out: four colours and four depths a pixel. */
  function smoothEdges() {
    const pixels = canvas.width * canvas.height;
    const deep = [...renderer.info.resources].some((r) => r.size === pixels * 8); // drawn in high range first
    return pixels * 4 * ((deep ? 8 : 4) + 4);
  }

  /** The minute is over. Wait for the last answers, write everything down, plan the still pictures. */
  function afterwards() {
    if (chip.waiting > 0 && chip.answers()) return;
    weigh();
    const total = new Float32Array(frames);
    for (let i = 0; i < frames; i++) total[i] = ski[i] + move[i] + call[i];
    const upTo = (list, n = frames) => Array.from(list.subarray(0, n));
    Object.assign(facts, {
      hz: 1000 / median(beats.slice(5)), frames, gap: upTo(gap), work: upTo(total), chip: upTo(glow, timed),
      ski: upTo(ski), move: upTo(move), call: upTo(call), drawn: upTo(drawn), shapes: upTo(shapes),
      size: { w: canvas.width, h: canvas.height }, graphics: renderer.info.memory.total, edges: smoothEdges(),
      seen: pilot.seen, names: pilot.names, print: pilot.print,
    });

    // Ski it all again without looking. It has to come out the same, to the last bit.
    end = Infinity;
    fromTheTop();
    skip(last);
    facts.again = pilot.print;
    skip(RUN / STEP); // a short check still wants pictures from the whole run
    const ticksAt = pilot.moments;

    stills = makeStills({ play, chip, draws, shrink, makeSmall: facts.makeSmall });
    for (const [name, key] of PLACES.slice(PLACES.length - moments)) {
      const still = { name, parts: {}, sizes: [], often: 0, rounds: 0, draws: 0, shapes: 0 };
      facts.stills.push(still);
      jobs.push(() => goBack(ticksAt[key]), ...stills.steps(still));
    }
    jobs.push(finish);
    work = nextJob;
  }

  /** Ski without looking, much faster than real, and without a sound. */
  function skip(to) {
    silent = true;
    while (ticks < to) skier.step(play.pad);
    silent = false;
  }

  /** Back to one moment, the last two seconds at normal speed so everything is where it should be. */
  function goBack(tick) {
    fromTheTop();
    skip(tick - LEAD / STEP);
    while (ticks < tick) {
      play.advance(4 * STEP);
      play.show(4 * STEP);
    }
    return true;
  }

  function nextJob() {
    if (!chip.answers()) {
      facts.notes.push('The graphics chip stopped answering, so the rest is missing.');
      jobs = [finish];
    }
    if (jobs[0]()) jobs.shift();
  }

  function finish() {
    askChipName(facts.machine);
    facts.stills = facts.stills.filter((still) => still.parts.all);
    text = writeReport(facts);
    work = null;
    return true;
  }

  // ---------------------------------------------------------------------------------- back to normal

  function stop() {
    if (!saved) return;
    document.removeEventListener('visibilitychange', sawHidden);
    removeEventListener('resize', sawResize);
    stills?.dispose();
    play.scale = saved.scale;
    play.fit();
    if (saved.window === `${innerWidth} ${innerHeight}`) renderer.setDrawingBufferSize(...saved.size, 1);

    const { cuts } = skier;
    skier.on = saved.tell;
    play.clear?.();
    play.place(saved.sand ? 'shift' : 'pour'); // for the light and the clothes on that side
    putBack(saved.skier);
    Object.assign(W.slump, saved.slump);
    skier.cuts = cuts + 2; // whoever remembers something of the test has to forget it
    skier.step = () => {};
    play.advance(STEP); // let the game see where the skier is now, without skiing on
    if (saved.step) skier.step = saved.step;
    else delete skier.step;
    for (const button in play.pad) play.pad[button] = 0;
    play.show(0);
    saved = work = stills = pilot = null;
    jobs = [];
  }

  return {
    start,
    stop,
    /** Once per frame. True when there is something to read. */
    frame(t, dt) {
      if (work) {
        if (counting() && !document.hasFocus()) facts.unfocused++;
        work(t, dt);
      }
      before = t;
      return text !== '';
    },
    report: () => text,
    /** True while the skier is held still, so there is nothing to hear either. */
    get still() {
      return work === nextJob;
    },
    /** The bare numbers, for tools. */
    get facts() {
      return facts;
    },
  };
}

// ------------------------------------------------------------------------------- putting things back

/** Write down everything about a thing, all the way down, so it can be put back exactly. */
function remember(thing, kept = new Map()) {
  if (kept.has(thing) || Object.isFrozen(thing)) return kept;
  kept.set(thing, Array.isArray(thing) ? thing.slice() : { ...thing });
  for (const value of Object.values(thing)) if (value && typeof value === 'object') remember(value, kept);
  return kept;
}

function putBack(kept) {
  for (const [thing, was] of kept) {
    if (Array.isArray(thing)) thing.length = was.length;
    for (const key in thing) if (!(key in was)) delete thing[key];
    Object.assign(thing, was);
  }
}

/** Make a skier the same as a new one, without swapping the objects that others hold on to. */
function renew(skier) {
  const { on } = skier;
  copyInto(skier, new skier.constructor(), new skier.constructor());
  skier.on = on;
}

function copyInto(old, one, two) {
  if (Array.isArray(old)) old.length = one.length;
  for (const key of Object.keys(one)) {
    const value = one[key];
    // What two new skiers share is a table everybody uses. The rest is their own: copy inside it.
    const own = value && typeof value === 'object' && value !== two[key] && old[key] && typeof old[key] === 'object';
    if (own) copyInto(old[key], value, two[key]);
    else old[key] = value;
  }
}
