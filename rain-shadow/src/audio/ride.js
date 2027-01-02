// What you hear all the time. Once per frame this looks at the shot, works out what matters to an
// ear, and hands it to four files that turn the knobs of the rig:
//
//   snow.js   one long zip, higher on salted snow; in powder nothing, then your own breathing
//   sand.js   rain on a tent, or a washboard on ripples (p.50). Nothing in it comes from snow
//   hard.js   rails, roofs, roads: one long scrape that rings, booms or rattles
//   air.js    wind and jacket. They are the speedometer (p.7), and at the top they nearly stop
//
// With your eyes shut you should know the ground, the speed and which ski is about to slip
// (p.46, p.71). Levels are averages (rms) where 1 is as loud as a computer goes: 0.03 is a
// comfortable hiss.

import { clamp, ramp, share } from '../sim/vec.js';
import { makeSnow } from './snow.js';
import { makeSand } from './sand.js';
import { makeAir } from './air.js';
import { hardUnder, makeHard } from './hard.js';

const KMH60 = 16.7; // "fast" is 1 at 60 km/h

// What the ground sounds like, by its number: how much there is in it of groomed snow, salted snow, powder, loose sand
// and rippled sand. The first five are what they are, and the others are somewhere between them. Hard things have nothing
// of it: those are in hard.js.
const LIKE = [
  [1, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 1, 0], [0, 0, 0, 0, 1],
  [0.45, 0.6, 0, 0, 0], // hardpack
  [0.4, 0, 0.55, 0, 0], // slab
  [0, 0.8, 0, 0, 0], // ice
  [0.1, 1, 0, 0, 0], [0.5, 0.7, 0, 0, 0], // salt, and the flat of it
  [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], // rock, tin, steel, wood, concrete
  [0, 0.3, 0.5, 0, 0], [0, 0.3, 0.5, 0, 0], // water, with salt in it and without
  [0, 0, 0.4, 0, 0], // the big bag
  [0.55, 0.3, 0.25, 0, 0], // raked snow
  [0, 0, 0, 0, 0], // a flight of steps
];

export function makeRide(rig, random) {
  // One object, filled again every frame. The browser can change its numbers in place, so nothing
  // new is made while skiing. They start as fractions so that it knows to expect fractions.
  const r = {
    dt: 0.5,
    riding: false, sliding: false, flying: false, down: false,
    v: 0.5, // m/s
    fast: 0.5, // 1 at 60 km/h
    run: 0.5, // how loud anything sliding is at this speed
    heavy: 0.5, // how many times your own weight is on the skis
    load: 0.5, // the same, as the ear takes it
    near: 0.5, // 0 to 1 over the last half second before the ground falls away
    snow: 0.5, sand: 0.5, // how much of each is under you
    on: new Float64Array(5), // the same one by one, in the order of LIKE
    hard: new Float64Array(5), // and how much there is of steel, plastic, wood, tin and stone
    seen: 0.5, // 0 while the picture is covered on the way back to the marker
    grain: 0.5, wobble: 0.5, gust: 0.5, gustHz: 0.5, // slow wandering, -1 to 1
    // Set by moments.js: things that go on for a while after they happen.
    floor: 0.07, // how much wind is left at the top of a jump
    spray: 0.5, // snow still in the air
    sheet: 0.5, // sand still sliding
    scrappy: 0.5, // skis still fighting after a sketchy landing
    crumbling: 0.5, // how fast the brink is going
    spot: 0.5, // seconds that the wind still holds its breath with you
  };
  const snow = makeSnow(rig, r);
  const sand = makeSand(rig, r);
  const hard = makeHard(rig, r);
  const air = makeAir(rig, r);
  r.spot = 0;
  let cuts = -1;

  // Nothing outdoors stays the same for long. Each of these drifts to a new place now and then.
  const drift = new Float64Array(4);
  const heading = new Float64Array(4);
  const until = new Float64Array(4);
  function wander(i, slowest) {
    until[i] -= r.dt;
    if (until[i] <= 0) {
      until[i] = slowest * (0.3 + 0.7 * random());
      heading[i] = random() * 2 - 1;
    }
    drift[i] += (heading[i] - drift[i]) * share(r.dt, slowest * 0.35);
    return drift[i];
  }

  /** Somewhere else all of a sudden: forget everything that was still ringing or falling. */
  function forget(s) {
    for (let i = 0; i < 5; i++) {
      r.on[i] = LIKE[s.surface][i];
      r.hard[i] = i === hardUnder(s) ? 1 : 0;
    }
    r.spray = r.sheet = r.scrappy = r.crumbling = 0;
    snow.forget();
    sand.forget();
    air.forget(s);
  }

  r.update = (s, dt, now) => {
    if (s.cuts !== cuts) {
      cuts = s.cuts;
      forget(s);
    }
    rig.at(now);
    r.dt = dt;
    r.riding = s.mode === 0;
    r.sliding = s.mode === 3;
    r.flying = s.mode === 1;
    r.down = s.mode === 2;
    r.v = s.speed;
    r.fast = s.speed / KMH60;
    r.seen = 1 - s.veil;
    r.gust = wander(0, 1.6);
    r.gustHz = wander(1, 0.9);
    r.grain = wander(2, 0.35);
    r.wobble = wander(3, 0.12);

    // Crossing from one surface to the next takes a moment.
    const k = share(dt, 0.045);
    // Off a rail or a roof, what gets ready in the air is snow. Steel under your skis is there at once.
    const what = hardUnder(s);
    const like = LIKE[r.flying && what >= 0 ? 0 : s.surface];
    for (let i = 0; i < 5; i++) {
      r.on[i] += (like[i] * (r.sliding ? 0 : 1) - r.on[i]) * k;
      const goal = i === what && !r.flying ? 1 : 0;
      r.hard[i] += (goal - r.hard[i]) * (goal > 0 ? share(dt, 0.008) : k);
    }
    r.snow = r.on[0] + r.on[1];
    r.sand = r.on[3] + r.on[4];

    // In the air the ground is kept ready, as if you were just touching it, so that it is all
    // there the moment you land.
    r.run = ramp(r.v, 0.15, 1.8) * Math.pow(r.fast, 0.75) * (1 + 0.1 * r.grain);
    r.heavy = r.riding || r.sliding ? clamp(s.press / 9.81, 0.12, 3.4) : 1;
    r.load = Math.pow(r.heavy, 0.55);
    r.near = r.riding ? ramp(s.lipIn, 0.6, 0.02) * ramp(r.v, 3, 7) : 0;

    r.scrappy *= 1 - share(dt, 0.22);
    r.crumbling *= 1 - share(dt, 0.2);
    r.spot = Math.max(0, r.spot - dt);
    snow.update(s);
    sand.update(s);
    hard.update(s);
    air.update(s);
    rig.touch(r.riding || r.sliding ? 1 : 0, now);
    rig.thrown.to(r.flying ? 0.02 : 1);
  };

  /** Told every step while the brink gives way: 0 to 1, how fast. */
  r.crumble = (amount) => {
    r.crumbling = Math.max(r.crumbling, 0.35 + 0.65 * amount);
  };

  return r;
}
