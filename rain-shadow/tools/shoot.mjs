// Films the real game in a real browser with a bot at the controls, and lays the frames out on
// one sheet so you can look at movement without playing a video.
//
//   node tools/shoot.mjs --bot hit --from 3 --to 7 --every 0.25 --out shots/straight.png
//   node tools/shoot.mjs --bot hit --options '{"y":-1}' --place shift --help cruise
//
// Bots live in test/bots.js. --eye '{"from":[6,-2,4],"at":[0,0,0],"fov":40}' films from somewhere
// else: meters in front of the skier, up and to the right.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { args, number, root, withGame } from './open.mjs';

const width = number('width', 640);
const height = number('height', 400);
const eye = args.eye ? JSON.parse(args.eye) : null;

const failed = await withGame({ width, height }, async (page, browser) => {
  const to = number('to', 6);
  const shots = [];
  for (let next = number('from', 0); next <= to + 1e-6; next += number('every', 0.5)) {
    const t = await page.evaluate(([until, from]) => window.lab.photo(until, from), [next, eye]);
    shots.push([t, (await page.screenshot({ type: 'png' })).toString('base64')]);
  }
  console.log((await page.evaluate(() => window.lab.log)).join('\n'));

  const cols = Math.min(shots.length, number('cols', 5));
  const sheet = await browser.newPage({ viewport: { width: cols * width, height: 100 } });
  await sheet.setContent(
    `<style>body{margin:0;display:grid;grid-template-columns:repeat(${cols},${width}px);background:#000}div{position:relative}img{display:block;width:${width}px}b{position:absolute;left:6px;top:4px;font:700 15px sans-serif;color:#ff0;text-shadow:0 0 3px #000}</style>` +
      shots.map(([t, d]) => `<div><img src="data:image/png;base64,${d}"><b>${t.toFixed(2)}</b></div>`).join(''),
  );
  await sheet.waitForTimeout(100);
  const out = resolve(root, args.out ?? 'shots/sheet.png');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await sheet.screenshot({ fullPage: true }));
  console.log('wrote', out);
});
process.exit(failed);
