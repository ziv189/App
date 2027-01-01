// What lies between the places of Cold Storage, so that you never wait more than a few seconds for something to do:
// drifts, little drops, a box, a log. And the few things that stand around.

import { LIP, NOSE } from './cold-ground.js';
import { packed } from './packed.js';

/** A drift across the slope: you roll over it slowly, and it throws you when you are fast. `faces` is down the hill. */
const drift = (k, x, z, faces, wide, high, long = 4.5) => k.lump({ name: 'drift', x, z, faces, wide, long, high, kind: 'dome', front: 0.25 });

export function build(k) {
  drifts(k);
  steps(k);
  slides(k);
  stuff(k);
}

function drifts(k) {
  // From Freezer Door down to the shelves, the spines and Freezer Burn.
  drift(k, 3092, 1352, 272, 15, 1.1);
  drift(k, 3040, 1318, 270, 13, 1.3);
  drift(k, 3072, 1262, 285, 12, 1.1);
  drift(k, 3082, 1436, 268, 13, 1.1);
  drift(k, 2880, 1478, 275, 15, 1.3);
  drift(k, 2724, 1512, 300, 13, 1.1);
  // The Hallway: north along the foot of the ridge, from Freezer Door to The Scoop.
  drift(k, 3150, 1225, 345, 11, 0.9);
  drift(k, 3132, 1110, 345, 11, 0.9);
  drift(k, 3118, 1005, 345, 10, 0.8);
  // In from Static Hut, and on toward The Mattress.
  drift(k, 3010, 690, 190, 12, 0.9);
  drift(k, 2900, 800, 262, 15, 1.2);
  drift(k, 2760, 812, 255, 15, 1.3);
  drift(k, 2640, 830, 250, 14, 1.1);
  // Out of the spines, and down the bowl if you leave Popsicle alone.
  drift(k, 2742, 1184, 275, 15, 1.1);
  drift(k, 2500, 1262, 285, 14, 0.9);
  drift(k, 2420, 1215, 285, 14, 0.9);
  // Between Ice Tray and The Crisper.
  drift(k, 2626, 1026, 268, 9, 0.8);
}

function steps(k) {
  // Two small rock steps in the big open slopes, low enough for anybody.
  k.cliff({ name: 'crumbs', path: [[2818, 1140], [2815, 1172], [2818, 1206]], drop: 1.8, back: 20, fade: 9 });
  k.cliff({ name: 'north step', path: [[2836, 770], [2828, 805], [2822, 842]], drop: 2.4, back: 24, fade: 10 });
  k.cliff({ name: 'south step', path: [[2964, 1428], [2962, 1460], [2966, 1492]], drop: 2, back: 22, fade: 10 });
}

function slides(k) {
  // A box the crew dragged into The Crisper: up, flat, down. You ride straight on, or past it on the left.
  packed(k, k.rail({ name: 'Drawer slide', kind: 'box', points: [[2548.4, 1119, 0.15], [2546.7, 1112, 0.75], [2544.8, 1104, 0.75], [2543.1, 1097, 0.3]] }));
  // A log in the gully below Brain Freeze. The avalanche that made the gully left it there.
  const at = (s, t) => k.from(LIP.x, LIP.z, LIP.faces, s, t);
  drift(k, at(112, -7).x, at(112, -7).z, 300, 6, 0.8);
  const a = at(128, 5);
  const b = at(133, 5);
  const c = at(141, 5.5);
  packed(k, k.rail({ name: 'the log below the gap', kind: 'log', points: [[a.x, a.z, 0.15], [b.x, b.z, 0.5], [c.x, c.z, 0.6]] }));
}

function stuff(k) {
  const sign = (x, z, faces, text, number = 0) => k.sign({ x, z, faces, text, number });
  // Boards look at you as you arrive.
  sign(3188, 1317, 92, 'Freezer Door', 31);
  sign(2994, 1290, 90, 'Three Shelves', 32);
  sign(2716, 1036, 62, 'Ice Tray', 33);
  const nose = (s, t) => k.from(NOSE.x, NOSE.z, NOSE.faces, s, t);
  sign(nose(-34, -11).x, nose(-34, -11).z, 120, 'Popsicle', 34);
  sign(2990, 931, 90, 'Leftovers', 35);
  sign(3012, 1195, 90, 'Best Before', 36);
  const lip = (s, t) => k.from(LIP.x, LIP.z, LIP.faces, s, t);
  sign(lip(-52, 13).x, lip(-52, 13).z, 120, 'Brain Freeze', 37);
  sign(3080, 862, 10, 'The Scoop');
  sign(2646, 1478, 142, 'Freezer Burn');
  sign(2596, 1222, 140, 'The Crisper');

  // The light inside. It is on all night, and nobody has found the switch.
  k.post({ name: 'lamp', x: 3190, z: 1431, high: 6 });
  k.box({ x: 3190, z: 1431, faces: 272, long: 0.5, wide: 1.2, high: 0.5, on: 6, tone: 'snow' });
  // Two floodlights, and what the crew needed to build a lip where there was none.
  for (const t of [-28, 17]) {
    const p = lip(-14, t);
    k.post({ name: 'floodlight', x: p.x, z: p.z, high: 9 });
    k.box({ x: p.x, z: p.z, faces: 300, long: 0.4, wide: 2.4, high: 0.9, on: 8.6, tone: 'dark' });
  }
  // A way through the trees for whoever goes on to Marsh Cabin or The Mattress.
  k.clear({ path: [[2600, 826], [2490, 812], [2380, 762], [2290, 715]], half: 32 });
  const sled = lip(-30, 15);
  k.box({ x: sled.x, z: sled.z, faces: 318, long: 2.2, wide: 0.9, high: 0.5, tone: 'orange' });
  // Snow fences under the ridge. They are why there is a cornice at all.
  for (const [x, z] of [[3210, 1446], [3214, 1461], [3218, 1476]]) k.box({ x, z, faces: 100, long: 0.2, wide: 11, high: 1.3, tone: 'wood' });
  // Defrost (p.65): one run, any line. This is where it ends.
  const l = lip(152, -11);
  const r = lip(152, 11);
  k.post({ name: 'finish', x: l.x, z: l.z, high: 4, tone: 'wood' });
  k.post({ name: 'finish', x: r.x, z: r.z, high: 4, tone: 'wood' });
  k.wire({ points: [[l.x, l.z, 3.8], [r.x, r.z, 3.8]], thick: 0.06 });
}
