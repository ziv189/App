// The second half of the speed test: a moment of the run, held still and drawn many times.
//
// With one part missing each time, the difference is what that part costs (the table on p.22). At
// three sizes, it shows which one this machine can afford (the table on p.21), and then what play.calm() saves.
// Smaller pictures are drawn the way the game does it when it has to (pace.js): smaller, and stretched by the screen.

import { GPUTimer } from 'three/webgpu';
import { typical } from './report.js';

export const SHOWN = { w: 1920, h: 1200 }; // p.21
const SIZES = [[1920, 0], [1440, 0], [960, 0], [1920, 3]]; // how wide, and which step of play.calm()
const PARTS = ['ground', 'trees', 'skier', 'marks'];

// Left alone with one small picture per frame, a graphics chip slows down to save power, and then
// everything looks dearer than it is. So a group of drawings keeps it busy for about this many ms.
const BUSY = 14;

/**
 * Takes the time of drawings on the graphics chip. Its answers come a few frames later, in the order
 * they were asked for, and go to `whom.hear(ms)`.
 */
export function makeChip(renderer) {
  const timer = new GPUTimer(renderer);
  const waiting = [];
  let busyTo = 0; // the chip had work until here, on its own clock
  let quiet = 0; // frames without an answer

  const answered = (answer) => {
    quiet = 0;
    const whom = waiting.shift();
    if (!answer || !(answer.end >= answer.start)) return; // this browser doesn't tell, or the clock slipped
    if (Math.abs(answer.start - busyTo) > 20000) busyTo = answer.start; // the clock started again
    // A chip starts on the next picture before it is done with this one. Count no moment twice.
    const from = Math.max(answer.start, busyTo);
    busyTo = Math.max(busyTo, answer.end);
    whom.hear(busyTo - from);
  };

  return {
    tells: renderer.hasFeature('timestamp-query'), // or it answers, but says nothing
    time(draw, whom) {
      timer.begin();
      draw();
      waiting.push(whom);
      timer.end().then(answered);
    },
    get waiting() {
      return waiting.length;
    },
    /** Ask once per frame. False when no answer has come for so long that none will. */
    answers() {
      quiet = waiting.length ? quiet + 1 : 0;
      return quiet < 1200;
    },
  };
}

/** `draws`: draw everything at least this often. `shrink`: divide the sizes, for a quick check. */
export function makeStills({ play, chip, draws, shrink }) {
  const { stage } = play;
  const { renderer } = stage;
  const canvas = renderer.domElement;
  const parts = findParts(play);
  const nobody = { hear() {} };
  let often = 1; // drawings in a group. findPace() sets these two for what comes after it
  let rounds = draws; // groups for each number

  /** Draw without measuring until nothing is being prepared any more. */
  function settle(draw) {
    let drawn = 0;
    let quiet = false;
    return () => {
      if (drawn < 4) draw();
      if (++drawn === 4) renderer.backend.device.queue.onSubmittedWorkDone().then(() => { quiet = true; });
      return quiet;
    };
  }

  /** One group of drawings straight after each other. One number for the chip, one for the processor. */
  function shoot(sample, draw) {
    const size = often;
    let left = size;
    let sum = 0;
    const group = {
      hear(ms) {
        sum += ms;
        if (--left === 0) sample.chip.push(sum / size);
      },
    };
    const a = performance.now();
    for (let i = 0; i < size; i++) {
      renderer.updateFrame(); // or three would take it for the same frame and leave out the shadows
      chip.time(draw, group);
    }
    sample.call.push((performance.now() - a) / size);
  }

  /** `one` for every group, a group in a frame. Never let more than a few of them pile up at the chip. */
  function groups(count, one, done) {
    let turn = 0;
    return () => {
      if (turn < count()) {
        if (chip.waiting < often * 3) one(turn++);
        return false;
      }
      if (chip.waiting > 0) return false;
      done();
      return true;
    };
  }

  /** Find out how many of these drawings it takes to keep the chip busy. */
  function findPace(draw) {
    const taken = newSample();
    const one = () => {
      // One at a time until the chip has said how long that takes.
      const chipTook = taken.chip.at(-1) ?? (chip.tells ? BUSY : 0);
      const longest = Math.max(chipTook, taken.call.at(-1) ?? BUSY);
      often = Math.max(1, Math.min(16, Math.floor(BUSY / longest)));
      shoot(taken, draw);
    };
    return groups(() => Math.min(draws, 12), one, () => {
      rounds = Math.max(Math.ceil(draws * 0.3), Math.ceil(draws / often));
    });
  }

  /**
   * One part missing in turn. The complete picture is drawn last in every frame, so that is all
   * anybody sees: no flicker. Drawing the sun's view of the scene is what shadows cost, and it stays
   * out of the other parts, or trees would be counted twice.
   */
  function takeApart(still) {
    const samples = { all: newSample(), still: newSample() };
    for (const part of PARTS) if (parts[part].length) samples[part] = newSample();
    const names = Object.keys(samples);
    const one = (turn) => {
      const name = names[turn % names.length];
      const missing = parts[name] ?? [];
      const was = missing.map((o) => o.visible);
      const auto = parts.suns.map((sun) => sun.shadow.autoUpdate);
      if (name !== 'all') for (const sun of parts.suns) sun.shadow.autoUpdate = false;
      for (const o of missing) o.visible = false;
      shoot(samples[name], stage.draw);
      missing.forEach((o, i) => { o.visible = was[i]; });
      parts.suns.forEach((sun, i) => { sun.shadow.autoUpdate = auto[i]; });
      renderer.updateFrame();
      chip.time(stage.draw, nobody);
      still.draws = renderer.info.render.drawCalls;
      still.shapes = renderer.info.render.triangles;
    };
    return groups(() => names.length * rounds, one, () => {
      Object.assign(still, { often, rounds, parts: addUp(samples, often) });
    });
  }

  /** The picture at one of the sizes on p.21, and with so many things taken away. */
  function drawAt(still, wide, calm) {
    const w = Math.round(wide / shrink);
    const h = Math.round((wide / shrink / SHOWN.w) * SHOWN.h);
    const taken = newSample();
    const draw = () => {
      if (calm) stage.follow(play.now.p); // some things are only drawn in every second or third picture
      stage.draw();
    };
    const setSize = () => {
      if (canvas.width !== w || canvas.height !== h) renderer.setDrawingBufferSize(w, h, 1);
    };
    const one = () => {
      setSize(); // the game fits the picture to the window again if somebody changes that now
      shoot(taken, draw);
    };
    return [
      () => {
        setSize();
        if (calm) {
          play.calm(calm);
          play.show(0);
        }
        return true;
      },
      settle(draw),
      findPace(draw),
      groups(() => rounds, one, () => {
        still.sizes.push({ wide: w, high: h, calm, chip: typical(taken.chip, 0.1 / often), call: typical(taken.call) });
        if (calm) play.calm(0);
      }),
    ];
  }

  return {
    /** Everything to do with one still picture. Each step runs once a frame until it returns true. */
    steps(still) {
      const steps = [settle(stage.draw), findPace(stage.draw), takeApart(still)];
      for (const [wide, calm] of SIZES) steps.push(...drawAt(still, wide, calm));
      steps.push(() => {
        play.fit();
        return true;
      });
      return steps;
    },
  };
}

const newSample = () => ({ chip: [], call: [] });

/** What each part costs: everything, less everything without it. */
function addUp(samples, often) {
  const got = {};
  for (const name in samples) {
    const chip = typical(samples[name].chip, 0.1 / often);
    got[name] = { chip: chip.ms, sure: chip.sure, call: typical(samples[name].call).ms };
  }
  const less = (a, b) => ({ chip: a.chip - b.chip, sure: Math.hypot(a.sure, b.sure), call: a.call - b.call });
  const out = { all: got.all, shadows: less(got.all, got.still) };
  for (const part of PARTS) if (got[part]) out[part] = less(got.still, got[part]);
  const rest = { ...out.all };
  for (const name in out) {
    if (name === 'all') continue;
    rest.chip -= out[name].chip;
    rest.call -= out[name].call;
    rest.sure = Math.hypot(rest.sure, out[name].sure);
  }
  out.rest = rest;
  return out;
}

/** Which things in the scene belong to which part: play.js says so, as one thing or a list. */
function findParts({ stage, parts = {} }) {
  const found = { suns: [] };
  for (const part of PARTS) found[part] = [parts[part] ?? []].flat();
  stage.scene.traverse((o) => {
    if (o.isLight && o.castShadow && o.shadow) found.suns.push(o);
  });
  return found;
}
