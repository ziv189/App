// Is everything ready when the word on the photo is full? Skis through many different moments and says what was still made
// for the first time on the way: every shader, texture or buffer in this list is a stutter somebody will see (p.22). And it
// says how much memory the pictures and shapes take on the graphics chip.
//
//   node tools/ready.mjs
//
// A few small buffers are fine. Shaders, pipelines and textures are not. They come from something that `warmUp` in
// src/view/stage.js has not drawn.

import { withGame } from './open.mjs';

const KINDS = ['createBuffer', 'createTexture', 'createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync', 'createShaderModule'];

await withGame({ width: 320, height: 200 }, async (page) => {
  const { made, memory } = await page.evaluate(ski, KINDS);
  const sum = new Map();
  for (const line of made) sum.set(line, (sum.get(line) ?? 0) + 1);
  console.log(made.length ? 'Still made while skiing:' : 'Nothing was made while skiing.');
  for (const [line, n] of sum) console.log(`  ${n}x ${line}`);
  console.log(`Graphics memory by the count of three.js: ${Math.round(memory.total / 1e6)} MB, ${Math.round(memory.texturesSize / 1e6)} of it pictures.`);
  if (made.some((line) => !line.includes('createBuffer'))) process.exitCode = 1;
});
process.exit();

/** Runs in the page. Nothing is sent to the graphics chip, so this is quick. */
async function ski(kinds) {
  const { lab } = window;
  const { skier, stage } = lab;
  const { renderer } = stage;
  const { makePilot } = await import('/src/perf/pilot.js');
  const made = [];
  let phase = '';
  let thing = '';
  for (const kind of kinds) {
    const real = GPUDevice.prototype[kind];
    GPUDevice.prototype[kind] = function (what) {
      made.push(`${phase}: ${kind} ${kind.includes('Pipeline') ? `for ${thing}` : what?.label ?? ''}`);
      return real.call(this, what);
    };
  }
  const { backend } = renderer;
  const pipeline = backend.createRenderPipeline;
  backend.createRenderPipeline = function (o, ...rest) {
    thing = `${o.object.name || o.object.type} in ${o.object.parent?.name}, ${o.material.name || o.material.type}`;
    return pipeline.call(this, o, ...rest);
  };
  GPUQueue.prototype.submit = () => {};
  const go = (name, seconds, each = () => {}) => {
    phase = name;
    for (let i = 0; i < seconds * 60; i++) {
      for (const k in lab.pad) lab.pad[k] = 0;
      each(i / 60);
      lab.advance(1 / 60);
      lab.show(1 / 60);
      stage.draw();
    }
  };
  lab.place('pour');
  go('first run at Pour', 8, () => { if (skier.lipIn < 1.2) lab.pad.lt = lab.pad.rt = 1; });
  go('a bail', 3, (t) => { if (t < 0.1) lab.pad.bail = 1; });
  go('the marker', 3, (t) => { lab.pad.drop = t < 0.1 || (t > 1 && t < 1.6) ? 1 : 0; });
  go('the dune', 6, (t) => {
    if (t === 0) skier.travel('shift');
    lab.pad.push = (t * 2) % 1 < 0.3 ? 1 : 0;
  });
  for (const level of [1, 2, 3, 0]) {
    lab.calm(level);
    go(`calm step ${level}`, 1, (t) => { if (t === 0 && level === 1) skier.travel('pour'); });
  }
  const { step } = skier;
  const pilot = makePilot(skier);
  lab.place('shack');
  skier.step = (pad) => {
    pilot.step(pad);
    step.call(skier, pad);
  };
  go('the minute of the speed test', 30);
  delete skier.step;
  return { made, memory: renderer.info.memory };
}
