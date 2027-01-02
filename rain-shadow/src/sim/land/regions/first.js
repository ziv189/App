// Pour and Short Shift, the jump and the dune from stage 1, set into the mountain exactly as they were.

import * as Dune from '../../shortshift.js';
import * as Pour from '../../pour.js';
import { SURFACES } from '../../numbers.js';
import { makeRandom } from '../../random.js';
import { gx, gz } from '../map.js';
import { rough, shaping } from '../mountain.js';
import { add } from '../pieces.js';

export const name = 'first';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const END = Pour.RUN_END;

/** 1 on the run from Button Shack to below Pour, 0 well off it. */
const onRun = (s, t, near, far) => smooth((far - Math.abs(t)) / (far - near)) * smooth((s + 40) / 30) * smooth((END + 25 - s) / 40);

export function shape(k) {
  // A level yard at the foot of Button, where you wait for the lift.
  k.level({ name: 'Button’s yard', x: 1085, z: 3240, faces: 270, long: 80, wide: 44, blend: 34, lift: 3.5, groomed: true });

  // The whole bench of Salt Lick Park lies as deep as Pour's run does...
  const o = { y: 0, slope: 0 };
  const index = shaping.length;
  const TO = END + 260;
  let lower = null; // how far the mountain has to go down along this line, every 20 m
  const ready = () => {
    lower = [];
    for (let s = 0; s <= TO + 20; s += 20) {
      Pour.profiles.hill.at(Math.min(s, END), o);
      lower.push(o.y - rough(-Math.min(s, END), 0, index));
    }
  };
  shaping.push({
    name: 'the park bench', x0: -TO, x1: 90, z0: -330, z1: 330,
    over: () => (x, z, y) => {
      if (!lower) ready();
      const u = Math.min(TO, Math.max(0, -x)) / 20;
      const i = Math.floor(u);
      const w = smooth((330 - Math.abs(z)) / 110) * smooth((x + TO) / (TO - END + 20)) * smooth((90 - x) / 90);
      return y + (lower[i] + (lower[i + 1] - lower[i]) * (u - i)) * w;
    },
  });
  // ...and the run itself is what a groomer left.
  shaping.push({
    name: 'Pour’s run', x0: -END - 30, x1: 45, z0: -90, z1: 90,
    over: () => (x, z, y, out) => {
      const w = onRun(-x, -z, 34, 88);
      if (-x > -12 && -x < END) out.groomed = Math.max(out.groomed, Pour.GROOMED_HALF + 1 - Math.abs(-z - Pour.center(-x)));
      return w <= 0 ? y : y + (Pour.run(-x, -z) - y) * w;
    },
  });
}

export function build(k) {
  // To the millimeter, where you ski it.
  add({
    name: 'Pour’s run', kind: 'run', trees: true, x0: -END - 20, x1: 30, z0: -34, z1: 34,
    at(x, z, y) {
      const w = onRun(-x, -z, 25, 33);
      return w <= 0 ? y : y + (Pour.run(-x, -z) - y) * w;
    },
    made: (x, z) => (Math.abs(z) < 33 && x < 12 && x > -END ? Pour.surface(-x, -z) : null),
  });
  const { lip, landing } = Pour.profiles.jump.marks;
  const rows = [];
  const from = Pour.profiles.jump.startS;
  for (let s = from; s < lip.s - 0.05; s += 0.2) rows.push(s);
  rows.push(lip.s);
  for (let s = lip.s + 0.2; s < lip.s + 30; s += 0.4) rows.push(s);
  for (let s = lip.s + 30; s < Pour.profiles.jump.endS; s += 0.8) rows.push(s);
  add({
    name: 'Pour', kind: 'jump', x0: -Pour.profiles.jump.endS, x1: -from, z0: -12, z1: 12,
    frame: { fx: -1, fz: 0 }, gap: Pour.GAP, lip: { x: -lip.s, z: 0, y: lip.y, s: lip.s }, knuckle: Pour.KNUCKLE_S, soft: lip.s + 44, landing: landing.s,
    halfAt: (s) => Pour.jumpHalf(s).half,
    at: (x, z, y) => y + Pour.raised(-x, -z),
    made: (x, z) => (Pour.raised(-x, -z) > 0.02 ? SURFACES.salted : null),
    cut(x, z) {
      const w = Pour.jumpHalf(-x);
      return Math.abs(z) > w.half + 0.02 && Math.abs(z) < w.edge && Pour.raised(-x, Math.sign(-z) * w.half) > 0.4;
    },
    net: {
      place: (s, t, out) => { out.x = -s; out.z = -t; },
      rows, cuts: [from, lip.s], cols: [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((u) => (s) => u * Pour.jumpHalf(s).half),
      walls: [[(s) => -Pour.jumpHalf(s).edge, (s) => -Pour.jumpHalf(s).half], [(s) => Pour.jumpHalf(s).half, (s) => Pour.jumpHalf(s).edge]],
    },
  });

  plantTrees(k);
  marks(k);

  const X = gx(5030);
  const Z = gz(2600);
  const Y = -200;
  add({
    name: 'Short Shift', kind: 'dune', x0: X - 240, x1: X + 195, z0: Z - 130, z1: Z + 130,
    at: (x, z, y) => Math.max(y, Y + Dune.height(X - x, Z - z)),
    made(x, z, dx, dz) {
      const d = Dune.height(X - x, Z - z);
      return d > 0.02 ? Dune.surface(X - x, Z - z, Math.hypot(dx, dz)) : null;
    },
    dune: true,
    net: {
      // The crest is a curve, and the rows follow it.
      place: (s, t, out) => { out.x = X - s - (t * t) / 260; out.z = Z - t; },
      rows: duneRows(), cols: [-128, -112, -96, -80, -64, -48, -36, -26, -18, -12, -9, -7, -5, -2.5, 0, 2.5, 5, 7, 9, 12, 18, 26, 36, 48, 64, 80, 96, 112, 128],
    },
  });

  k.start('shack', { x: 2134, z: 3240, faces: 270, end: Pour.LIP.s - 6 });
  // Halfway down the run-in and already moving, at the speed one push would have given you there. Four seconds to the lip.
  k.start('pour', { x: 2140 - (Pour.LIP.s - 53), z: 3240, faces: 270, speed: 31 / 3.6, end: 53, gate: [2140 - Pour.GATE.s - 0.4, 3240], lines: [
    'Straight over it first. Crouch on the way in, let go at the edge, ride away.',
    'Lean back as you let go and it is a back flip. Wind up on the way in and it spins.',
    'Straight on after the landing, the run goes down the whole park to the pipe.',
    'From Button Shack you come faster than you need to. Brake a little.',
  ] });
  k.start('shift', { x: 5030 - Dune.START_S, z: 2600, faces: 270, end: Dune.BRINK.s - Dune.START_S, lines: [
    'One push, roll over the crest, and the steep side is your landing.',
    'Fast and with a pop you land where it gets flat, and sand stops you within a few meters.',
    'So slowly that the brink gives way, and ride down on what falls.',
    'An arm into the crest, and over it.',
  ] });
}

/** Up the long back in big steps, then finer toward the hit and the brink, and down the face. */
function duneRows() {
  const rows = [];
  for (let s = -188; s < -16; s += 12) rows.push(s);
  for (let s = -16; s < Dune.BRINK.s - 3; s += 2) rows.push(s);
  for (let s = Dune.BRINK.s - 3; s < Dune.BRINK.s + 3; s += 0.4) rows.push(s);
  for (let s = Dune.BRINK.s + 3; s < Dune.TOE.s + 30; s += 3) rows.push(s);
  return rows;
}

/**
 * Dye and bamboo, the way shapers do it. The lip and the knuckle are painted so you see them from the top. Two thinner
 * lines on the way in, 0.6 seconds apart, are where the ramp presses on your legs: with the lip that makes three beats,
 * and the third is where you let go. Poles stand beside the landing: from the lip you see their tops long before you see
 * the snow, so you know where down is.
 */
function marks(k) {
  const across = (s, half, wide, strong) => k.dye({ points: [[2140 - s, 3240 - half], [2140 - s, 3240 + half]], wide, strong });
  across(Pour.LIP.s - 0.28, 3.2, 0.5, 1);
  across(Pour.KNUCKLE_S, 5, 0.32, 0.8);
  for (const before of [8.4, 17.6]) across(Pour.LIP.s - before, 2.2, 0.3, 0.6);
  const pole = (s, beside, high) => {
    for (const t of [-1, 1]) k.box({ x: 2140 - s, z: 3240 - t * (Pour.jumpHalf(s).half + beside), faces: 270, long: 0.065, wide: 0.065, high, tone: 'steel' });
  };
  for (const past of [0, 4, 8, 12, 16]) pole(Pour.KNUCKLE_S + past, 0.5, 2.2);
  pole(Pour.LIP.s - 0.3, 0.75, 3.1);
}

/** Both edges of the upper run, and an island in the middle of it with gaps you can ski through. */
function plantTrees(k) {
  const random = makeRandom(1951); // the year Odile drew the first map
  const plant = (s, t, tall) => k.tree({ x: 2140 - s, z: 3240 - t, tall });
  for (let s = 14; s < 236; s += 2.1) {
    for (const side of [-1, 1]) {
      for (let row = 0; row < 4; row++) {
        if (random() > (row < 2 ? 0.42 : 0.62)) continue;
        const t = Pour.center(s) + side * (Pour.TREE_LINE + row * 4.4 + random() * 3.6);
        plant(s + random() * 2, t, 6 + random() * 7 + row * 0.5);
      }
    }
  }
  for (const [s, off] of Pour.ISLAND) plant(s, Pour.center(s) + off, 7 + random() * 4);
}
