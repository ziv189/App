// Plays the simulation without a screen. A bot is a function that looks at the skier sixty
// times a second, like a person at 60 frames, and fills in a pad.

import { Skier, GROUND, AIR, DOWN } from '../src/sim/skier.js';
import { makePad } from '../src/sim/hands.js';
import { STEP } from '../src/sim/numbers.js';

export { GROUND, AIR, DOWN };

export function drive(bot, options = {}) {
  const { place = 'pour', help = 'session', limit = 'real', seconds = 20, stopAfter = null, setup, watch } = options;
  const s = new Skier();
  s.help = help;
  s.limit = limit;
  const events = [];
  s.on = (type, a, b, c) => {
    const e = { t: s.time, type, a, b, c };
    if (type === 'land' || type === 'fall') Object.assign(e, { last: { ...s.last }, why: s.why, x: s.p.x, speed: s.speed });
    events.push(e);
    if (type === 'takeoff') Object.assign(e, { speed: s.flight.lipSpeed, x: s.p.x, y: s.p.y, L: { ...s.flight.L }, lands: s.flight.lands });
  };
  s.goTo(place);
  events.length = 0;
  if (setup) setup(s);
  const pad = makePad();
  const memory = {};
  const perFrame = Math.round(1 / 60 / STEP);
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) {
    for (const k in pad) pad[k] = 0;
    bot(pad, s, memory, i / 60);
    for (let j = 0; j < perFrame; j++) {
      s.step(pad);
      if (watch) watch(s, pad);
    }
    if (stopAfter && events.some((e) => stopAfter.includes(e.type) && e.t > 0.5)) {
      if (memory.extra === undefined) memory.extra = options.tail ?? 0;
      if (memory.extra <= 0) break;
      memory.extra -= 1 / 60;
    }
  }
  return { s, events, memory };
}

export { aim, hit, hit as straightAir, carve, hold } from './bots.js';
