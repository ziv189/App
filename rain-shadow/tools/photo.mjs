// Takes the opening photo (p.23: "The first screen is a photo and one word, Ski") inside the game
// itself: a mute over Pour, seen from the deck. Run it again when the game looks better.
//
//   node tools/photo.mjs            writes public/photo.jpg

import { resolve } from 'node:path';
import { statSync } from 'node:fs';
import { args, number, root, withGame } from './open.mjs';

args.bot = 'hit';
args.options = '{"feet":[0.8,0.1,-0.7,0],"grab":["rt",0.2,1.7],"crouchAt":0.8,"pushes":0}';
const eye = { from: [4.6, -3.7, -4.6], at: [2.15, -1.35, -0.35], fov: 46, roll: -5 };
const out = resolve(root, args.out ?? 'public/photo.jpg');

const failed = await withGame({ width: 1440, height: 900, sharp: number('sharp', 1.5) }, async (page) => {
  await page.evaluate(([t, from]) => window.lab.photo(t, from), [4.62, eye]);
  await page.screenshot({ type: 'jpeg', quality: 84, path: out });
  console.log('wrote', out, Math.round(statSync(out).size / 1024), 'KB');
});
process.exit(failed);
