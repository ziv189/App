// A picture of anything on the mountain, from anywhere. For whoever builds something and wants to look at it.
//
//   node tools/see.mjs --from 1560,3318,4 --to 1440,3300,0            a camera here, looking there. Map coordinates,
//                                                                     and meters over the ground (or 2900m: over the sea)
//   node tools/see.mjs --at 1545,3300,270,6                           the way you see it while skiing: map x, map z, the
//                                                                     way you face, meters a second
//   node tools/see.mjs --place sink                                   the same, where the map puts you down
//   node tools/see.mjs --views '[{"at":[1545,3300,270,6]},{"from":[1560,3318,4],"to":[1440,3300,0],"lens":60}]'
//
// More: --out shots/see.png --width 800 --height 500 --cols 2 --lens 60 (degrees from top to bottom) --clear (no haze)
//       --ski 1.5 (seconds of skiing straight on before the picture)
//
// Several pictures end up on one sheet. It also says how much the graphics chip had to draw for each of them.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { args, number, root, withGame } from './open.mjs';

const width = number('width', 800);
const height = number('height', 500);
const list = (v) => v.split(',').map((s) => (s.trim().endsWith('m') ? s.trim() : Number(s)));
const views = args.views ? JSON.parse(args.views) : [
  args.from ? { from: list(args.from), to: list(args.to) } : args.at ? { at: list(args.at) } : { place: args.place ?? 'pour' },
];
for (const v of views) Object.assign(v, { lens: v.lens ?? number('lens', 0), ski: v.ski ?? number('ski', 0), clear: v.clear ?? Boolean(args.clear) });
args.place = 'pour';
args.bot = 'stand';

/** Runs in the page: puts the camera there and draws. Answers what it cost. */
async function look(view) {
  const { lab } = window;
  const { camera, renderer } = lab.stage;
  const W = await import('/src/sim/world.js');
  const { gx, gz } = await import('/src/sim/land/map.js');
  const { arrow } = await import('/src/sim/land/frames.js');
  const { fitLens } = await import('/src/view/glide.js');
  const body = lab.body.group;
  body.visible = !view.from;
  if (view.from) {
    const put = ([X, Z, up]) => [gx(X), typeof up === 'string' ? parseFloat(up) - 2260 : W.height(gx(X), gz(Z)) + up, gz(Z)];
    const a = put(view.from);
    const b = put(view.to);
    camera.fov = view.lens || 55;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    camera.position.set(...a);
    camera.lookAt(...b);
    camera.updateMatrixWorld();
    lab.watchFrom(a, b);
  } else {
    fitLens(camera, innerWidth, innerHeight);
    if (view.lens) {
      camera.fov = view.lens;
      camera.updateProjectionMatrix();
    }
    if (view.place) lab.place(view.place);
    else {
      const [X, Z, faces, speed = 0] = view.at;
      const [fx, fz] = arrow(faces);
      lab.skier.stand(gx(X), gz(Z), fx, fz);
      if (speed) lab.skier.roll(fx * speed, 0, fz * speed);
      lab.settle();
    }
    for (let i = 0; i < 2 + view.ski * 60; i++) lab.frame();
  }
  lab.stage.haze?.(view.clear ? 20 : 1);
  await new Promise((r) => requestAnimationFrame(r));
  lab.stage.draw();
  const { drawCalls, triangles } = renderer.info.render; // now, because the next picture starts counting again
  await renderer.backend.device.queue.onSubmittedWorkDone();
  return { drawCalls, triangles };
}

const failed = await withGame({ width, height }, async (page, browser) => {
  const shots = [];
  for (const view of views) {
    const cost = await page.evaluate(look, view);
    const name = view.name ?? (view.from ? `${view.from} to ${view.to}` : view.place ?? view.at.join());
    console.log(`${name}: ${cost.drawCalls} things drawn, ${Math.round(cost.triangles / 1000)} thousand triangles`);
    shots.push([name, (await page.screenshot({ type: 'png' })).toString('base64')]);
  }
  const cols = Math.min(shots.length, number('cols', 2));
  const sheet = await browser.newPage({ viewport: { width: cols * width, height: 100 } });
  await sheet.setContent(
    `<style>body{margin:0;display:grid;grid-template-columns:repeat(${cols},${width}px);background:#000}div{position:relative}img{display:block;width:${width}px}b{position:absolute;left:6px;top:4px;font:700 13px sans-serif;color:#ff0;text-shadow:0 0 3px #000}</style>` +
      shots.map(([name, d]) => `<div><img src="data:image/png;base64,${d}"><b>${name}</b></div>`).join(''),
  );
  await sheet.waitForTimeout(100);
  const out = resolve(root, args.out ?? 'shots/see.png');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await sheet.screenshot({ fullPage: true }));
  console.log('wrote', out);
});
process.exit(failed);
