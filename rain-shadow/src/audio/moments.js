// What you hear once, at the moment it happens. This file answers everything the game tells.
// Going up is in popping.js, coming down is in landing.js, rails are in railing.js, and the small things are here.
//
// Every sound is put together from a few short ones and comes out a little different each time,
// so that no two pops and no two landings are the same.

import { ramp } from '../sim/vec.js';
import { makePopping } from './popping.js';
import { makeLanding } from './landing.js';
import { makeRailing } from './railing.js';
import { makeMarks } from './marks.js';
import { ANY, under } from './recipes.js';

export function makeMoments(rig, ride, random) {
  const { shorts } = rig;

  /** What the other files play with. */
  const play = {
    shorts, random,
    /** Around 1, by up to `by` either way. */
    about: (by) => 1 + (random() * 2 - 1) * by,
    /** Left or right, 0 or 1. */
    either: () => (random() < 0.5 ? 0 : 1),
    /** A short sound. `speed` higher and shorter, `bright` where it stops (Hz), `side` 0, 1 or any. */
    hit(kind, when, level, speed = 1, bright = 18000, side = -1) {
      shorts.play(kind, when, level * play.about(0.12), speed * play.about(0.05), bright * play.about(0.12), side);
    },
    /** A burst from recipes.js. `side` -1 to 1, `longer` and `higher` stretch it. */
    burst(row, when, level, side = 0, longer = 1, higher = 1) {
      shorts.puff(row, when, level, side, longer, higher * play.about(0.12));
    },
  };
  const { hit, burst, either } = play;
  const popping = makePopping(rig, ride, play);
  const landing = makeLanding(rig, ride, play);
  const railing = makeRailing(rig, ride, play);
  const marks = makeMarks(rig, ride, play);

  /** A tick from the poles once they are in the snow, then the shove that comes with it. */
  function push(gain, pressed, s) {
    const now = pressed + 0.1;
    const strong = 0.3 + 0.7 * Math.min(1, gain / 1.6);
    const first = either();
    const bright = s.sand ? 1500 : s.surface === 2 ? 1100 : 9000;
    hit(shorts.tick, now, 0.15 * strong, 1, bright, first);
    hit(shorts.tick, now + 0.007 + random() * 0.014, 0.12 * strong, 1, bright, 1 - first);
    burst(under(s).shove, now + 0.02, (s.sand ? 0.05 : 0.042) * strong, (first - 0.5) * 0.4);
  }

  /** Both tips buried: a deep dig, and everything you had goes over the top (p.52). */
  function trip(now) {
    hit(shorts.thump, now, 0.36, 0.95, 300);
    burst(ANY.dig, now, 0.12);
    burst(ANY.over, now + 0.05, 0.05);
  }

  /** An arm punched into a dune up to the elbow (p.52): one deep, dry dig on that side. */
  function plant(now, side, s) {
    if (!s.sand) {
      overHand(now, side, s);
      return;
    }
    hit(shorts.thump, now, 0.2, 1.15, 260);
    burst(ANY.dig, now, 0.1, side * 0.4);
  }

  /** The glove takes the weight a moment after the skis have left, and clothes go over the top. */
  function overHand(now, side, s) {
    hit(shorts.pat, now + 0.07, 0.24, 0.8, 5200, side < 0 ? 0 : 1);
    hit(shorts.thump, now + 0.07, 0.07, 1.3, 420);
    burst(under(s).shove, now + 0.09, 0.03, side * 0.4, 2.6, 0.8);
    burst(ANY.cloth, now + 0.38, 0.022, side * 0.1);
  }

  /** A half turn on the ground: the skis swing round, and the sound goes round with them. */
  function pivot(now, s) {
    const way = s.windDir > 0 ? -0.5 : 0.5;
    const ground = under(s);
    burst(ground.turnIn, now, 0.045, way);
    burst(ground.turnOut, now + ground.turnIn.rise, 0.04, -way);
  }

  /** A sheet of sand lets go all at once. At the end it breaks up into lumps (p.51). */
  function slab(starts, now, s) {
    const loud = 0.25 + 0.75 * ramp(s.speed, 2, 9);
    if (starts) {
      hit(shorts.thump, now, 0.27 * loud, 0.72, 260);
      burst(ANY.sheet, now, 0.075 * loud);
      burst(ANY.slide, now + 0.04, 0.03 * loud);
      return;
    }
    hit(shorts.thump, now, 0.17 * loud, 1.15, 280);
    let t = now;
    for (let i = 0; i < 4; i++) {
      burst(ANY.lump, t, (0.06 - 0.01 * i) * loud, (random() - 0.5) * 0.9, 0.7 + 0.6 * random(), 0.8 + 0.4 * random());
      t += 0.05 + 0.08 * random();
    }
  }

  /** Two taps on a bamboo stick. If it also keeps your speed, a third, higher, runs on ahead. */
  function marker(keeps, now, s) {
    const bright = s.sand ? 2600 : 7000;
    hit(shorts.plant, now, 0.2, 1, bright, 0);
    hit(shorts.plant, now + 0.085, 0.13, 1.12, bright, 1);
    if (keeps) hit(shorts.tick, now + 0.17, 0.15, 0.9, 9000, 1);
  }

  /** Back to the marker: a short soft rush, over before you have thought about it (p.68). */
  function back(now) {
    shorts.quiet(now);
    burst(ANY.rushIn, now, 0.03, -0.15);
    burst(ANY.rushOut, now + 0.17, 0.024, 0.15);
  }

  /** Standing there, skis down. */
  function arrive(now, s) {
    const bright = s.sand ? 700 : 1500;
    hit(shorts.slap, now, 0.07, 1.1, bright, 0);
    hit(shorts.slap, now + 0.05, 0.06, 1.15, bright, 1);
  }

  return {
    tell(type, a, b, c, now, s) {
      switch (type) {
        case 'push': return push(a, now, s);
        case 'takeoff': return popping.takeoff(now, s);
        case 'pop': return popping.pop(a, b, now, s);
        case 'grab': return popping.grab(now, s);
        case 'land': return landing.expect(a, b);
        case 'rail': return railing.touch(a, now, s);
        case 'swap': return railing.swap(now);
        case 'offrail': return railing.leave(a, now);
        case 'knees': return landing.knees(now, s);
        case 'fall': return landing.fall(a, b, c, now, s);
        case 'thump': return landing.thump(a, now, s);
        case 'trip': return trip(now);
        case 'pivot': return pivot(now, s);
        case 'slab': return slab(a, now, s);
        case 'crumble': return ride.crumble(a);
        case 'kick': return burst(under(s).shove, now, 0.05, -a * 0.2, 1.4);
        case 'plant': return plant(now, a, s);
        case 'spot': return marks.spot(now);
        case 'tap': return marks.tap(now, s, a);
        case 'marker': return marker(a, now, s);
        case 'back': return back(now);
        case 'arrive':
        case 'place': return arrive(now, s);
        default: return undefined; // somebody added something new: silence is fine
      }
    },

    /** Once per frame, with the newest shot. */
    settle(s, now) {
      landing.settle(s, now);
      popping.settle(s, now);
      railing.settle(s, now);
      marks.settle(s, now);
    },
  };
}
