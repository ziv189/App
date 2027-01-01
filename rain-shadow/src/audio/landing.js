// Coming down, the most important sound in the game: it is the end of every jump.
//
// How far you fell is in its weight, how well you did it is in its shape (p.57). A stomp is one
// round hit and a moment of nothing. Sketchy is two skis arriving in four pieces and fighting on.
// A crash is thumps, and skis and poles going their own way (p.68).

import { clamp, mix } from '../sim/vec.js';
import { hardUnder, STONE, TIN, WOOD } from './hard.js';
import { ANY, under } from './recipes.js';

const SKI = 1.8; // meters from tip to tail

// `weight` and `slap` are how much of the deep and of the hard part, `dark` and `bright` where
// each of them stops (Hz). `apart` is how far the four ends of the skis may come apart, and
// `least` how far they always do, in seconds. `up` is how much snow flies.
const SHAPES = {
  stomped: { weight: 0.77, dark: 300, slap: 0.38, bright: 2500, apart: 0.25, least: 0, up: 0.5 },
  clean: { weight: 1, dark: 420, slap: 0.75, bright: 4500, apart: 0.8, least: 0.014, up: 0.9 },
  'hand drag': { weight: 0.9, dark: 480, slap: 0.75, bright: 5000, apart: 1, least: 0.03, up: 1 },
  sketchy: { weight: 0.72, dark: 620, slap: 0.95, bright: 7500, apart: 1, least: 0.062, up: 1.15 },
  '': { weight: 0.8, dark: 330, slap: 0.5, bright: 2600, apart: 0.5, least: 0.002, up: 0.7 },
};

export function makeLanding(rig, ride, { shorts, random, about, either, hit, burst }) {
  const coming = { now: false, drop: 0.5, grade: '' };

  /** Told of a landing. Wait for this frame's shot, a moment from now: it knows how crooked. */
  function expect(drop, grade) {
    coming.now = true;
    coming.drop = drop;
    coming.grade = grade;
  }

  function settle(s, now) {
    if (!coming.now) return;
    coming.now = false;
    land(coming.drop, coming.grade, now, s);
  }

  function land(drop, grade, now, s) {
    const shape = SHAPES[grade] || SHAPES[''];
    const powder = s.surface === 2;
    // After a stomp the skis are pressed in so deep that for a moment there is nothing at all.
    // Then the zip is back, and louder (p.71: "It all comes back when you land").
    if (grade === 'stomped' && drop > 0.3) rig.touch(1, now + 0.055, 0.014);
    else rig.touch(1, now + 0.02, 0.02 + 0.03 * Math.min(1, drop));
    if (drop < 0.03) return; // the ground coming back is enough

    // The weight of it. Deeper and longer the further you fell.
    const big = Math.min(1.1, Math.pow(drop / 2.6, 0.8));
    const soft = s.sand ? 0.7 : powder ? 0.4 : 1;
    const weight = (0.03 + 0.7 * big) * shape.weight;
    hit(shorts.thump, now, weight, mix(1.35, 0.88, Math.min(1, big)), shape.dark * soft);

    // A ski has two ends and you have two skis, so a landing is four hits. Flat, they are one.
    // Crooked, the ear hears them one by one, and that is how crooked it was. Sand has no slap.
    const first = s.sway === 0 ? either() : s.sway < 0 ? 0 : 1;
    const into = Math.max(2, Math.sqrt(19.6 * drop)); // speed straight into the ground, m/s
    const ends = shape.least + Math.min(0.1, (SKI * Math.abs(Math.sin(s.pitch))) / into) * shape.apart;
    const sides = shape.least * 0.4 + Math.min(0.05, (0.5 * Math.abs(Math.sin(s.sway))) / into) * shape.apart;
    if (!s.sand && !powder) {
      const slap = (0.1 + 0.62 * big) * shape.slap;
      hit(shorts.slap, now, slap, 1, shape.bright, first);
      hit(shorts.slap, now + 0.002 + sides * about(0.3), slap * 0.9, 1.04, shape.bright, 1 - first);
      hit(shorts.slap, now + 0.003 + ends * about(0.3), slap * 0.85, 0.93, shape.bright, first);
      hit(shorts.slap, now + 0.005 + (ends + sides) * about(0.3), slap * 0.8, 0.98, shape.bright, 1 - first);
    }

    // A roof booms, planks knock, and concrete only cracks.
    const hard = hardUnder(s);
    if (hard === TIN) {
      hit(shorts.clang, now, (0.08 + 0.3 * big) * shape.weight, 0.42, 1500, first);
      hit(shorts.clang, now + 0.004 + ends, (0.05 + 0.2 * big) * shape.weight, 0.55, 2100, 1 - first);
    } else if (hard === WOOD) {
      hit(shorts.knock, now, (0.1 + 0.34 * big) * shape.weight, 1.1, 2300);
    } else if (hard === STONE) hit(shorts.clack, now, (0.06 + 0.2 * big) * shape.slap, 0.8, 5600, first);

    // What you landed in goes up, and on sand it goes on pouring.
    const up = (0.03 + 0.12 * big) * shape.up;
    const flies = s.sand ? 1.2 : powder ? 1.3 : hard >= 0 ? 0.4 : 0.55;
    burst(under(s).land, now, up * flies, 0, 1 + big, s.sand || powder ? 1 : shape.bright / 4500);
    if (s.sand) ride.sheet = Math.max(ride.sheet, 0.3 + 0.6 * big);
    else if (!powder && hard < 0) ride.spray = Math.max(ride.spray, 0.6 * big * shape.up);
    burst(ANY.cloth, now + 0.03, 0.012 + 0.03 * big);

    if (grade === 'sketchy') {
      // The other leg arrives late, and then the skis skip left and right until you have them back.
      ride.scrappy = 1;
      hit(shorts.thump, now + ends + 0.02, weight * 0.7, 1.35, 500 * soft);
      let t = now + ends + 0.05;
      let side = first ? 0.7 : -0.7;
      for (let i = 0; i < 6; i++) {
        const loud = (0.13 - 0.013 * i) * (0.55 + 0.5 * big);
        burst(ANY.skip, t, loud, side, 0.7 + 0.6 * random(), (0.65 + 0.75 * random()) * soft);
        side = -side;
        t += 0.045 + 0.04 * random();
      }
    } else if (grade === 'hand drag') {
      ride.scrappy = 0.35;
      const hand = s.dragR > s.dragL ? 1 : 0;
      hit(shorts.pat, now + 0.06, 0.2, 0.9, 3000, hand);
      burst(under(s).glove, now + 0.07, 0.05, hand ? 0.75 : -0.75);
    }
  }

  /** Just in time you bend your knees after all, and the landing goes soft under you. */
  function knees(now, s) {
    ride.scrappy = 0;
    hit(shorts.thump, now, 0.16, 0.8, s.sand ? 170 : 220);
    burst(under(s).knees, now, 0.035);
  }

  /** Skis and poles (p.68: "a yard sale"). All at once first, then one by one. */
  function gear(now, count, level, bright) {
    let t = now + 0.03;
    for (let i = 0; i < count; i++) {
      const pole = random() < 0.4;
      const loud = level * Math.pow(0.9, i) * (0.6 + 0.6 * random());
      hit(pole ? shorts.ring : shorts.clack, t, pole ? loud * 0.5 : loud, 0.85 + 0.5 * random(), bright);
      t += (0.03 + 0.06 * random()) * (1 + i * 0.3);
    }
  }

  /** You, hitting the ground. `hard` 0 to 1. */
  function body(hard, now, s) {
    const soft = s.sand ? 0.7 : s.surface === 2 ? 0.4 : 1;
    hit(shorts.thump, now, 0.18 + 0.36 * hard, mix(1.45, 1, hard), 480 * soft);
    burst(under(s).body, now, 0.047 + 0.077 * hard, (random() - 0.5) * 0.6, 1 + 0.7 * hard);
    burst(ANY.cloth, now + 0.02, 0.03 + 0.03 * hard, (random() - 0.5) * 0.4);
  }

  function fall(impact, kind, off, now, s) {
    rig.touch(0, now, 0.01);
    const hard = clamp(impact / 9, 0, 1);
    if (kind === 'bail') {
      body(0.25 * hard + 0.1, now, s); // you meant to: balled up, no gear flying
      return;
    }
    // Whatever you threw up settles after you.
    if (s.sand) ride.sheet = Math.max(ride.sheet, 0.8);
    else if (hardUnder(s) < 0) ride.spray = Math.max(ride.spray, 0.45);
    if (kind === 'tree') {
      hit(shorts.knock, now, 0.5 + 0.12 * hard, 1, 3200);
      hit(shorts.clack, now + 0.012, 0.2, 0.9, 7000);
      burst(ANY.branches, now + 0.09, 0.07, 0.1);
      gear(now + 0.08, 6, 0.3, 9000);
      return;
    }
    const bright = s.sand ? 2200 : 9000;
    body(Math.max(0.35, hard), now, s);
    hit(shorts.slap, now + 0.004, 0.2 + 0.12 * hard, 0.95, bright * 0.7, 0);
    hit(shorts.slap, now + 0.05 + 0.04 * random(), 0.18, 1.05, bright * 0.7, 1);
    gear(now + 0.06, 2 + 3 * off + Math.round(2 * hard), s.sand ? 0.26 : 0.36, bright);
  }

  /** Every bounce of a tumble. */
  function thump(speed, now, s) {
    body(clamp((speed - 1.5) / 10, 0.05, 1), now, s);
    if (random() < 0.7) gear(now + 0.02, 2, s.sand ? 0.13 : 0.18, s.sand ? 2000 : 8000);
  }

  return { expect, settle, knees, fall, thump };
}
