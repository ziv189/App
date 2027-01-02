// The skeleton for Blender: where every bone is on somebody standing straight, and how all of them move through a few real
// runs. The clothes are draped on these (art/skier_hang.py).
//
//   node tools/bones.mjs <folder>
//
// Writes bones.json and moves.bin: for each picture (30 a second) all matrices of 16 numbers, measured from the skier, then
// 12 more: the skier's place, speed in three directions, seconds since the start, what they are doing (0 on the ground, 1 in
// the air, 2 fallen), seconds since the last touchdown, and the snow's up.

import { mkdirSync, writeFileSync } from 'node:fs';
import { AIR, GROUND, ride, startAt } from '../test/coach.js';
import { carve, hit } from '../test/bots.js';
import { makeShot, takeShot } from '../src/sim/shot.js';
import { makePose } from '../src/view/body/pose.js';
import { BONES, PLACES, SIZE } from '../src/view/body/skeleton.js';

const out = process.argv[2] ?? 'art/out';
mkdirSync(out, { recursive: true });

const bot = (b) => {
  const memory = {};
  return (pad, t, s) => b(pad, s, memory, t);
};
const off = (o, more) => {
  const play = bot(hit({ pushes: 0, crouchAt: 0.1, ...o }));
  return {
    seconds: 5.5,
    setup: (s) => s.goTo('pour', true),
    from: 2.2,
    player: (pad, t, s) => {
      play(pad, t, s);
      more?.(pad, t, s);
    },
  };
};
const held = (keys, feet = [0, 0, 0, 0]) => (pad, t, s) => {
  if (s.mode !== AIR || s.airTime < 0.3 || s.airTime > 1.6) return;
  for (const k of keys) pad[k] = 1;
  [pad.lx, pad.ly, pad.rx, pad.ry] = feet;
};

const RUNS = {
  jump: { seconds: 11, player: bot(hit({ pushes: 2 })) },
  turns: { seconds: 9, player: bot(carve({ size: 0.9 })) },
  hard: { seconds: 9, player: bot(carve({ size: 1, period: 3.4 })) },
  stand: { seconds: 1, player: () => {} },
  spin: off({ hold: 0.4, dir: -1, tuck: [0.2, 0.9, 0.8] }),
  cork: off({ hold: 0.9, x: -0.35, y: -0.55, tuck: [0.25, 0.4, 0.8] }, (pad, t, s) => {
    if (s.mode === AIR && s.airTime > 0.4 && s.airTime < 1.5) Object.assign(pad, { lt: 0, rt: 1, lx: 0.9, ly: 0.2, rx: -0.9, ry: 0 });
  }),
  flip: off({ y: -1, tuck: [0.3, 0.9, 1] }),
  safety: off({}, held(['rt'])),
  mute: off({}, held(['rt'], [0.9, 0.2, -0.9, 0])),
  japan: off({}, held(['lt'], [-0.8, -0.8, 0, 0])),
  nose: off({}, held(['lt'], [0, 0.9, 0, 0.9])),
  tail: off({}, held(['rt'], [0, -1, 0, -1])),
  both: off({}, held(['lt', 'rt'], [0, -0.7, 0, -0.7])),
  crash: off({ hold: 0.33, y: -1 }),
  plant: {
    seconds: 8.6,
    player: (pad, t, s) => {
      if (t < 6.2 || t > 8 || s.mode !== GROUND) return;
      pad.lx = pad.rx = -0.9;
      pad.lt = 1;
      if (t > 7 && t < 7.1) pad.push = 1;
    },
  },
  layback: {
    seconds: 2.5,
    setup: (s) => startAt(s, { x: -300, z: 0, speed: 8 }),
    player: (pad, t) => {
      if (t > 0.2 && t < 0.45) pad.lt = pad.rt = 0.95;
      if (t > 0.5) Object.assign(pad, { ly: -1, ry: -1, lt: 1, rt: 1 });
    },
  },
};

const LONG = BONES.length * 16 + 12;
const rows = [];
const runs = {};
for (const [name, o] of Object.entries(RUNS)) {
  const shot = makeShot();
  const body = makePose();
  body.m.poles = true; // skating moves the legs too much for a pose that everything else is mixed from
  const first = rows.length;
  let n = 0;
  ride({
    ...o,
    watch: (s, t) => {
      if (n++ % 4 !== 0) return;
      takeShot(shot, s);
      body.update(shot, n === 1 ? 0 : 1 / 60);
      if ((n - 1) % 8 !== 0) return;
      const row = new Float32Array(LONG);
      row.set(body.bones);
      row.set([s.p.x, s.p.y, s.p.z, s.v.x, s.v.y, s.v.z, t, s.mode, body.m.landed, s.n.x, s.n.y, s.n.z], BONES.length * 16);
      rows.push(row);
    },
  });
  runs[name] = [first, rows.length - first];
}
const all = new Float32Array(rows.length * LONG);
rows.forEach((r, i) => all.set(r, i * LONG));
writeFileSync(`${out}/moves.bin`, new Uint8Array(all.buffer));
writeFileSync(`${out}/bones.json`, JSON.stringify({ size: SIZE, bones: BONES, places: PLACES.map((p) => [p.x, p.y, p.z]), long: LONG, pictures: rows.length, runs }));
console.log(Object.entries(runs).map(([k, [a, c]]) => `${k} ${a}+${c}`).join(', '));
