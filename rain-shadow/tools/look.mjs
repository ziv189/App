// A picture from anywhere on the map, without skiing there.
//
//   node tools/look.mjs --views views.json --out shots [--width 800] [--height 500]
//
// Each view is { name, from: [map x, map z, meters over the ground], to: [the same], fov }.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { args, number, root, withGame } from './open.mjs';

const views = JSON.parse(readFileSync(resolve(args.views), 'utf8'));
const only = args.only ? args.only.split(',') : null;
const out = resolve(root, args.out ?? 'shots');
mkdirSync(out, { recursive: true });
const failed = await withGame({ width: number('width', 800), height: number('height', 500) }, async (page) => {
  const times = await page.evaluate(async (o) => (await import('/tools/look.page.js')).setUp(window.lab, o), {
    parts: (args.parts ?? 'forest,things').split(','), fog: args.fog ? args.fog.split(',').map(Number) : [300, 9000], mood: args.mood,
  });
  console.log(Object.entries(times).map(([k, v]) => `${k} ${v.toFixed(0)} ms`).join(', '));
  for (const v of views) {
    if (only && !only.includes(v.name)) continue;
    const t = Date.now();
    const r = await page.evaluate((view) => window.look.at(view), v);
    const file = resolve(out, `${v.name}.png`);
    writeFileSync(file, await page.screenshot({ type: 'png' }));
    const say = (o) => `${o.calls} calls ${o.triangles} triangles`;
    console.log(`${v.name}: forest and things ${say(r.mine)}, without forest ${say(r.noForest)}, with my ground ${say(r.all)}, update ${r.update.toFixed(2)} ms, took ${Date.now() - t} ms`);
  }
  const memory = await page.evaluate(() => JSON.stringify(window.lab.stage.renderer.info.memory));
  console.log(memory);
});
process.exit(failed);
