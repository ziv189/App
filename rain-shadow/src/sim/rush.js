// In flow you are faster (score.js says when). `s.rush` is how much of it you have, 0 to 1.
//
// On the snow it is as if the whole hill ran a fifth quicker: same lines, same turns, less time. For that every push on you
// has to be 1.2 squared as strong, the pull of the hill most of all.
//
// Over a lip that would be a crash. Every jump is built for one speed, and a fifth more flies past its landing. So in the
// moment you leave, the speed is turned upward: a few dozen ways to go are tried on paper, and the one with the most air that
// still comes down where your legs can take it is the one you get. Where the landing is long enough, off a roll of the
// hill, you keep all of it.
//
// In a pipe nothing pulls harder, or you would come over the edge too fast to come back. There it is the edge itself that
// throws you a fifth faster straight up, and the wall you come down on lies just as steep as always.

import { flown, fly } from './flight.js';
import { STIFF } from './land.js';
import { FLOW, GRAVITY, LIMITS, legsOf, popOf, RAD } from './numbers.js';
import { forecast } from './throw.js';
import { clamp, scale, toward } from './vec.js';
import * as W from './world.js';

const GAIN = 0.16; // how fast the extra speed comes, and comes back after a jump has taken some of it: this share of all your speed in a second
const TURN = 3; // degrees further up, one after the other...
const TURNS = 10;
const STEP = 0.025; // ...and how much of the speed stays behind, step by step...
const LEAST = 0.62; // ...but never more than that
const SOFT = 0.78; // of what your legs take: there has to be something left for a trick that ends a little crooked
const SPARE = 3; // meters past the beginning of a landing
const WANTED = 1.45; // times the air of the same jump without flow. If just going on does that, nothing has to be turned
const ENOUGH = 1.5; // and more than this nobody needs
const RUNS_OUT = 0.05; // what is left of that extra speed on the walls gets less by so much in a second
const WALLS = 0.88; // so much of that fifth a wall gives, and your legs give no more than always: with both it was three meters too high
const HOP = 0.6; // seconds. Shorter than that it is a bump, and you never meant to jump

const tried = { on: 0, up: 0, load: 0 };

/** Once every step on the snow, when everything else that pushes on you is known. */
export function hurry(s, out, dt) {
  const goal = 1 + (FLOW.speed - 1) * s.rush;
  const before = s.quick;
  if (goal === before && goal === 1) return;
  if (s.piped || s.steep > 0) {
    s.quick = toward(before, 1, dt * RUNS_OUT);
    return;
  }
  s.quick = toward(before, goal, dt * GAIN);
  if (s.sand) return;
  const { v, n } = s;
  scale(v, s.quick / before);
  const more = s.quick * s.quick - 1;
  const pull = more * GRAVITY * n.y;
  out.x += out.x * more + pull * n.x;
  out.y += out.y * more + pull * n.y - more * GRAVITY;
  out.z += out.z * more + pull * n.z;
}

/** Over the edge of a wall: straight up, as much faster as you are not yet. */
export function higher(s) {
  const goal = 1 + (FLOW.speed - 1) * WALLS * s.rush;
  if (goal <= s.quick || s.v.y <= 0) return;
  s.v.y *= goal / s.quick;
  s.quick = goal;
}

/** Is this one of the edges that throw you higher? */
export const lofts = (s, a) => s.quick > 1.01 && !a.wall && !a.fromRail && !s.sand && a.hand === 0;

/**
 * Leaving the ground in flow, or popping a moment after that. `strength` is how good the pop was, 0 to 1. `s.v` is how you
 * came over the edge, and then how you fly.
 */
export function loft(s, a, strength) {
  const { v, p, base } = s;
  const level = Math.hypot(v.x, v.z);
  const pop = popOf(s) * strength;
  if (level < 4) {
    v.y += pop;
    return;
  }
  // Somebody who is on the way to a rail has to arrive there.
  s.landIn = 9;
  forecast(s, a);
  if (a.rail !== null) {
    v.y += LIMITS[s.limit].pop * strength;
    return;
  }
  const ux = v.x / level;
  const uz = v.z / level;
  const usual = fly(p.x, p.y, p.z, ux, uz, level / s.quick, v.y / s.quick + LIMITS[s.limit].pop * strength).time;
  if (usual < HOP && strength === 0) return;
  const jump = W.jumpAt(base.x, base.z);
  const takes = legsOf(s) * STIFF[s.help];
  const total = Math.hypot(level, v.y);
  const angle = Math.atan2(v.y, level);
  /** Try it. 1 if it lands well, 0 if it is too hard, -1 if it comes up short. */
  const tryOut = (turned, keeps) => {
    tried.on = total * keeps * Math.cos(angle + turned);
    tried.up = total * keeps * Math.sin(angle + turned) + pop;
    fly(p.x, p.y, p.z, ux, uz, tried.on, tried.up);
    tried.load = flown.drop / (flown.takes * takes);
    if (jump !== null && (flown.x - jump.lip.x) * jump.frame.fx + (flown.z - jump.lip.z) * jump.frame.fz < jump.gap + SPARE) return -1;
    return tried.load <= SOFT ? 1 : 0;
  };
  let most = 0;
  let least = Infinity;
  let best = level;
  let bestUp = v.y + pop;
  let keeps = 1;
  for (let i = 0; i < TURNS && most < usual * (i === 1 ? WANTED : ENOUGH); i++) {
    const turned = i * TURN * RAD;
    // The further up, the less speed it takes, so go on from what was right for the last one.
    let how = tryOut(turned, keeps);
    while (how === 0 && keeps > LEAST) {
      if (most === 0 && tried.load < least) {
        // Nothing lands well so far. Then at least as soft as it gets.
        least = tried.load;
        best = tried.on;
        bestUp = tried.up;
      }
      keeps -= STEP;
      how = tryOut(turned, keeps);
    }
    if (how < 1 || flown.time < most) continue;
    most = flown.time;
    best = tried.on;
    bestUp = tried.up;
  }
  s.quick = clamp((s.quick * best) / level, 1, s.quick);
  v.x = ux * best;
  v.z = uz * best;
  v.y = bestUp;
}
