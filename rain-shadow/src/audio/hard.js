// The sound of things that don't give (p.54): one long scrape, and what you hear in it is what you slide on. Steel
// rings, a box is hollow, a log is rough, a roof rattles, concrete grinds. The faster you go the higher it gets, and in
// the middle of a swap, with both skis in the air, it is gone.

import { clamp, mix, ramp } from '../sim/vec.js';

/** One voice for each, in the order of `rig.hard`. */
export const STEEL = 0, PLASTIC = 1, WOOD = 2, TIN = 3, STONE = 4;
const MADE = { steel: STEEL, plastic: PLASTIC, wood: WOOD };
const GROUND = { 10: STONE, 11: TIN, 12: STEEL, 13: WOOD, 14: STONE, 19: STONE }; // by the numbers of the surfaces (sim/numbers.js)

/** What is under this skier: one of the above, or -1 for everything that is soft. */
export const hardUnder = (s) => (s.mode === 3 ? MADE[s.railMade] ?? STEEL : GROUND[s.surface] ?? -1);

// How loud each is at 40 km/h (rms), and how far it opens up with speed: from so many Hz by so many.
const LOUD = [0.027, 0.033, 0.034, 0.034, 0.032];
const OPEN = [[2300, 4300], [800, 1500], [1100, 2000], [1500, 3200], [1500, 3400]];
const KMH40 = 11.1;

export function makeHard(rig, r) {
  function update(s) {
    const { v, fast, seen, load, hard } = r;
    const sliding = r.sliding;
    const away = sliding && s.railTime > 0.3 ? ramp(Math.abs(s.swing), 3, 9) : 0; // the skis are off it
    const tip = sliding ? s.railTip : 0;
    const shaky = Math.abs(tip);
    // Skis that lie across scrape with their whole width, straight ones only hiss along.
    const aside = sliding ? Math.abs(Math.sin(s.railTurn)) : r.riding ? ramp(Math.max(Math.abs(s.slipL), Math.abs(s.slipR)), 0.4, 5) : 0;
    const runs = ramp(v, 0.15, 1.8) * Math.pow(v / KMH40, 0.75);
    const much = runs * load * (sliding ? 0.5 + 0.23 * aside : 0.62 + 0.38 * aside) * (1 - 0.94 * away) * (1 + 0.12 * r.grain + 0.3 * shaky * r.wobble) * seen;
    const high = clamp(0.74 + 0.33 * (v / KMH40) + 0.025 * r.wobble + 0.09 * shaky, 0.6, 1.6);
    for (let i = 0; i < LOUD.length; i++) {
      const voice = rig.hard[i];
      voice.scrape.set(LOUD[i] * hard[i] * much, OPEN[i][0] + OPEN[i][1] * Math.min(1.5, fast) * mix(1, 1.25, shaky));
      if (hard[i] > 0.01) voice.speed.to(high);
    }
    if (sliding) rig.hardSide.to(0.55 * tip); // you hear which side you are about to fall off
    else if (r.riding) rig.hardSide.to(0);
  }

  return { update };
}
