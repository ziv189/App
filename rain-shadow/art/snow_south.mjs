// Where the jumps of the south side are, and where people really come down behind them, for art/snow_south.py.
//
//   node art/snow_south.mjs <folder>        writes south.json into it
//
// Nobody guesses the landings: a skier rolls down every lane in the game's own physics, once without doing anything and
// once with a good pop, and every touch of the snow is written down.

import { mkdirSync, writeFileSync } from 'node:fs';
import { Skier } from '../src/sim/skier.js';
import { makePad } from '../src/sim/hands.js';
import * as W from '../src/sim/world.js';
import { pieces } from '../src/sim/land/pieces.js';
import { LANES, STRIP } from '../src/view/real/snowlanes.js';
import { bots } from '../test/bots.js';

const out = process.argv[2];
mkdirSync(out, { recursive: true });
for (let n = 0; n < W.PARTS; n++) W.prepare(n);

const jumps = pieces.filter((p) => p.kind === 'jump');
const lanes = LANES.map((l) => ({
  ...l,
  jumps: jumps.filter((p) => Math.abs(p.lip.z - l.z) < 1 && p.lip.x < l.x0 && p.lip.x > l.x1).map((p) => ({
    name: p.name, lip: p.lip.x, gap: p.gap, half: p.halfAt(p.marks.lip.s - 0.01), foot: p.frame.x, end: p.frame.x - p.long, steep: p.lip.x - (p.marks.landing.s - p.marks.lip.s), lands: [],
  })),
}));

for (const l of lanes) {
  for (const [options, help] of [[{}, 'session'], [{ squeeze: 0 }, 'session'], [{ late: 0 }, 'cruise']]) {
    const skier = new Skier();
    const pad = makePad();
    skier.help = help;
    skier.goTo(l.name, true);
    const bot = bots.straight(options);
    const memory = {};
    let t = 0;
    let air = false;
    let from = 0;
    for (let i = 0; i < 240 * 45; i++) {
      if (i % 4 === 0) {
        for (const k in pad) pad[k] = 0;
        bot(pad, skier, memory, t);
        if (memory.flew && skier.mode === 0) Object.assign(memory, { flew: false, let: false }); // and the next one
      }
      skier.step(pad);
      t += 1 / 240;
      if (skier.mode === 1 && !air) from = skier.p.x;
      if (skier.mode !== 1 && air && from - skier.p.x > 3) {
        const j = l.jumps.find((q) => Math.abs(q.lip - from) < 3);
        if (j) j.lands.push(Math.round(skier.p.x * 10) / 10);
      }
      air = skier.mode === 1;
      if (skier.p.x < l.x1) break;
    }
  }
  for (const j of l.jumps) console.log(j.name.padEnd(16), 'lip', j.lip.toFixed(1), 'steep', j.steep.toFixed(1), 'half', j.half.toFixed(1), 'gap', j.gap, 'lands', j.lands.map((x) => (j.lip - x).toFixed(0)).join(' '));
}
writeFileSync(`${out}/south.json`, JSON.stringify({ strip: STRIP, lanes }));
