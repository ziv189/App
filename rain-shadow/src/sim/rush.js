// In flow you are faster (score.js says when). `s.rush` is how much of it you have: 1 on the first level, and half of that
// more on each of the next three, so 2.5 at the top. A fifth faster for every whole one: 20, 30, 40 and 50 percent.
//
// On the snow it is as if the whole hill ran that much quicker: same lines, same turns, less time. For that every push on you
// has to be 1.2 squared as strong, or 1.5 squared at the top, the pull of the hill most of all.
//
// Over a lip that would be a crash. Every jump is built for one speed, and a fifth more flies past its landing. So in the
// moment you leave, the speed is turned upward: a few dozen ways to go are tried on paper, and the one with the most air that
// still comes down where your legs can take it is the one you get, as long as nothing stands in its way and the next lip is
// not right behind it. Where the landing is long enough, off a roll of the hill, you keep all of it. Every level is allowed
// more air than the one before.
//
// In a pipe nothing pulls harder, or you would come over the edge too fast to come back. There it is the edge itself that
// throws you faster straight up, and the wall you come down on lies just as steep as always.

import { flown, fly } from './flight.js';
import { STIFF } from './land.js';
import { narrowAt } from './land/brave.js';
import { DRAG_STANDING, FLOW, GRAVITY, HELP, LIMITS, legsOf, popOf, RAD } from './numbers.js';
import { forecast } from './throw.js';
import { makePlace, nearestOn } from './railline.js';
import { clamp, mix, scale, toward } from './vec.js';
import * as W from './world.js';

const GAIN = 0.16; // how fast the extra speed comes, and comes back after a jump has taken some of it: this share of all your speed in a second...
const GAINS = 0.08; // ...and so much more for every level or two: who is half again as fast can't wait three seconds for it
const TURN = 3; // degrees further up, one after the other...
const TURNS = 13;
const HALVES = 5; // ...and how often the speed that stays behind is halved until it is known...
const LEAST = 0.74; // ...but you never get slower than this much of what you would be without flow...
const LEASTS = 0.11; // ...and less so on every level: on flat ground who goes only up has nothing left for the next thing
const SOFT = 0.78; // of what your legs take: there has to be something left for a trick that ends a little crooked
const SURE = 0.9; // of it, where there is nothing else to choose from
const SPARE = 3; // meters past the beginning of a landing
const STEEPEST = 1.6; // meters up for every meter on: a lip is no trampoline
const SIDE = 1.5; // meters that the ground goes up at once, where a tower begins
const ASIDE = 0.5; // meters between you and anything that stands beside your way
const WANTED = 1.45; // times the air of the same jump without flow. If just going on does that, nothing has to be turned...
const ENOUGH = 1.5; // ...and more than this nobody needs...
const HIGHER = 0.62; // ...but the next levels want more of both: so much at the third, and two thirds of that at the second
const FURTHER = 1.6; // times as far as without flow, off a jump. What is more than that goes up
const BIT = 5; // and so many meters, for the small ones
const LONGEST = 5.2; // seconds, whatever the level
const HIGH = 0.0016; // what a meter further up is worth next to a second of air, for a speed squared
const TALL = 2.7; // meters higher than without flow, and no more, on the levels after the first...
const TALLER = 6; // ...and so much more for every whole one of `rush` after that
const ROOM = 1.1; // seconds on the snow that are left before the next lip
const BEHIND = 8; // meters from where you land, to three times that: there the hill has to fall...
const LEVEL = 0.15; // ...so much for every meter
const RUNS_OUT = 0.05; // what is left of that extra speed on the walls gets less by so much in a second
const WALLS = 0.88; // so much of that fifth a wall gives, and your legs give no more than always: with both it was three meters too high
const LESS = 0.6; // m/s, step by step, where a place can't take all of the pop
const AFTER = 0.9; // seconds on from a landing in which a rail is still right behind it...
const BESIDE = 2; // ...and so many meters to the side
const HOP = 0.6; // seconds. Shorter than that it is a bump, and you never meant to jump

const _on = makePlace();
const tried = { on: 0, up: 0, load: 0, worth: 0 };
const more = (rush) => Math.max(0, rush - 1);

/** Once every step on the snow, when everything else that pushes on you is known. */
export function hurry(s, out, dt) {
  const goal = 1 + (FLOW.speed - 1) * (s.rush > 1 && narrowAt(s.base.x, s.base.z) ? 1 : s.rush);
  const before = s.quick;
  if (goal === before && goal === 1) return;
  if (s.piped || s.steep > 0) {
    s.quick = toward(before, 1, dt * RUNS_OUT);
    return;
  }
  s.quick = toward(before, goal, dt * (GAIN + GAINS * more(s.rush)));
  if (s.sand) return;
  const { v, n } = s;
  scale(v, s.quick / before);
  const extra = s.quick * s.quick - 1;
  const pull = extra * GRAVITY * n.y;
  out.x += out.x * extra + pull * n.x;
  out.y += out.y * extra + pull * n.y - extra * GRAVITY;
  out.z += out.z * extra + pull * n.z;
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
  const own = LIMITS[s.limit].pop;
  let pop = popOf(s) * strength;
  if (level < 4) {
    v.y += pop;
    return;
  }
  // Somebody who is on the way to a rail has to arrive there, and if it takes that, no faster than without flow.
  s.landIn = 9;
  forecast(s, a);
  if (toSteel(s, a, own * strength)) return;
  const ux = v.x / level;
  const uz = v.z / level;
  // What the same jump would be without flow. A hill is over before all of the extra speed has come, so at the top it is less than that.
  const top = Math.min(1, more(s.rush) / 1.5);
  const quick = 1 + (s.quick - 1) * (1 - 0.3 * top);
  let usual = fly(p.x, p.y, p.z, ux, uz, level / quick, v.y / quick + own * strength).time;
  const jump = W.jumpAt(base.x, base.z);
  if (jump === null && usual < HOP && strength === 0) return;
  const takes = legsOf(s) * STIFF[s.help];
  const plain = flown.drop / (flown.takes * takes); // how hard that one comes down
  tried.on = level / quick;
  tried.up = v.y / quick + own * strength;
  const free = !blocked(p, ux, uz); // does everybody get past whatever stands there?
  let far = along(jump, ux, uz); // and that is where they come down
  if (jump !== null && far < jump.gap + SPARE) {
    far = jump.gap + SPARE; // or should have
    usual = mix(usual, Math.max(usual, (far * quick) / level), top);
  }
  // A landing on the flat gives nobody his speed back. Who came down steep there would creep over the next lip. And in a garden
  // of rails every one of them is where it is for somebody who jumps as far as on the first level. So the others give hardly more.
  const flat = steelSoon(ux, uz, flown.speed * AFTER) || W.height(flown.x + ux * BEHIND, flown.z + uz * BEHIND) - W.height(flown.x + ux * 3 * BEHIND, flown.z + uz * 3 * BEHIND) < LEVEL * 2 * BEHIND;
  if (flat) pop = (own + (popOf(s) - own) * Math.min(1, 1.15 / s.rush)) * strength;
  const higher = HIGHER * more(s.rush) ** 0.6 * (flat ? 0.15 : 1);
  const wanted = Math.min(LONGEST, usual * (WANTED + higher));
  const enough = Math.min(LONGEST, usual * (ENOUGH + higher));
  const up = v.y / quick + own * strength;
  const tall = more(s.rush) === 0 ? Infinity : (up * up) / (2 * GRAVITY) + TALL + TALLER * more(s.rush);
  const total = Math.hypot(level, v.y);
  const angle = Math.atan2(v.y, level);
  let good = 0; // how good the best one so far is: time, and on the higher levels height as well
  /** Try it. 1 if it lands well, 0 if it is too hard or too far, -1 if it comes up short. */
  const tryOut = (turned, keeps) => {
    tried.on = total * keeps * Math.cos(angle + turned);
    tried.up = total * keeps * Math.sin(angle + turned) + pop;
    fly(p.x, p.y, p.z, ux, uz, tried.on, tried.up);
    tried.load = flown.time > LONGEST ? Infinity : flown.drop / (flown.takes * takes);
    const ends = along(jump, ux, uz);
    if (jump !== null && ends < jump.gap + SPARE) return -1;
    if (tried.load > SOFT || tried.up * tried.up > tall * 2 * GRAVITY || (jump !== null && ends > far * FURTHER + BIT)) return 0;
    tried.worth = flown.time + HIGH * more(s.rush) * tried.up * tried.up;
    if (tried.worth <= good) return 1; // there is a better one already, so nobody has to look what stands there
    if (ends > far && (lipSoon(jump, ux, uz) || steelSoon(ux, uz, flown.speed * AFTER))) return 0;
    return free && blocked(p, ux, uz) ? 0 : 1;
  };
  let most = 0; // seconds of the best one so far
  let least = Infinity;
  let best = level;
  let bestUp = v.y + pop;
  for (let i = 0; i < TURNS && most < (i === 1 ? wanted : enough); i++) {
    const turned = i * TURN * RAD;
    // The most speed that still lands well, this far up.
    let low = Math.min(1, (LEAST + LEASTS * more(s.rush)) / s.quick);
    let high = 1;
    let keeps = 1;
    let time = 0;
    let value = 0;
    let steep = false;
    for (let k = 0; k < HALVES; k++) {
      const how = tryOut(turned, keeps);
      if (how === 1) {
        steep = i > 0 && tried.up > tried.on * STEEPEST;
        if (steep) break;
        time = flown.time;
        value = tried.worth;
        if (value > good) {
          best = tried.on;
          bestUp = tried.up;
        }
      } else if (how === 0 && most === 0 && time === 0 && tried.load < least) {
        // Nothing lands well so far. Then at least as soft as it gets.
        least = tried.load;
        best = tried.on;
        bestUp = tried.up;
      }
      if (how === 0) high = keeps;
      else low = keeps;
      if (keeps === 1 && how !== 0) break;
      keeps = (low + high) / 2;
    }
    if (steep) break;
    if (value > good) {
      good = value;
      most = time;
    }
  }
  if (most === 0 && (plain < least || (free && blocked(p, ux, uz, best, bestUp)))) {
    // Whatever flow does is too hard, or ends at a tower. Then over it goes as always.
    best = level / quick;
    bestUp = v.y / quick + own * strength;
  }
  // A badly timed pop tips you slowly, so many degrees in a second. In twice the air that may not be twice as much.
  a.slowly = most > usual ? usual / most : 1;
  s.quick = clamp((s.quick * best) / level, 1, s.quick);
  v.x = ux * best;
  v.z = uz * best;
  v.y = bestUp;
}

/** Off steel nobody knows how deep it goes behind the next roll. With help on the legs push no harder than they can take again. In m/s. */
export function offSteel(s, v, n, more) {
  const pop = pushes(s, v, n);
  if (pop > LIMITS[s.limit].pop || HELP[s.help].landing === 0) return pop;
  const takes = legsOf(s) * STIFF[s.help];
  for (let less = pop + more; less > 0; less -= LESS) {
    const x = v.x + n.x * less;
    const z = v.z + n.z * less;
    const level = Math.hypot(x, z) || 1;
    fly(s.p.x, s.p.y, s.p.z, x / level, z / level, level, v.y + n.y * less);
    if (flown.drop < flown.takes * takes * SURE || steelSoon(x / level, z / level, flown.speed * AFTER)) return less - more;
  }
  return pop;
}

/**
 * Popping off steel or off the flat in flow: how hard, in m/s. As hard as the legs can, but no harder than lands well and leaves room
 * before the next lip. `n` is which way they push, `v` how you go.
 */
export function pushes(s, v, n) {
  const usual = LIMITS[s.limit].pop;
  let pop = popOf(s);
  if (pop - usual < 0.1) return pop;
  const { p } = s;
  const takes = legsOf(s) * STIFF[s.help];
  for (; pop > usual + LESS; pop -= LESS) {
    const x = v.x + n.x * pop;
    const z = v.z + n.z * pop;
    const level = Math.hypot(x, z);
    if (level < 2) return usual;
    tried.on = level;
    tried.up = v.y + n.y * pop;
    fly(p.x, p.y, p.z, x / level, z / level, tried.on, tried.up);
    // On steel nobody lands soft, and right in front of it there is no time to jump onto it.
    if (steelSoon(x / level, z / level, flown.speed * AFTER)) continue;
    if (flown.drop <= SOFT * flown.takes * takes && !lipSoon(null, x / level, z / level) && !blocked(p, x / level, z / level)) return pop;
  }
  return usual;
}

/**
 * Is there a rail that you would be on without flow, or that you are on your way to? Then you go there: with the usual pop, with less
 * of it, or as if there were no flow at all. True if that is settled.
 */
function toSteel(s, a, pop) {
  const { v, p } = s;
  const { x, y, z } = v;
  const level = Math.hypot(x, z);
  if (a.rail === null) {
    fly(p.x, p.y, p.z, x / level, z / level, level / s.quick, y / s.quick + pop);
    if (!steelSoon(x / level, z / level, 1)) return false;
  }
  for (let k = 1; k > 0; k = k === 1 ? 1 / s.quick : 0) {
    for (let less = pop; less >= 0; less -= Math.max(0.5, pop / 3)) {
      v.x = x * k;
      v.y = y * k + less;
      v.z = z * k;
      forecast(s, a);
      if (a.rail === null) continue;
      if (k < 1) s.quick = 1;
      return true;
    }
    if (s.quick < 1.01) break;
  }
  // It is there, and nobody aims for you: then the way everybody flies there is the best one.
  v.x = x / s.quick;
  v.y = y / s.quick + pop;
  v.z = z / s.quick;
  s.quick = 1;
  return true;
}

/** How far past the lip the last flight came down, or how far along its way if there is no jump here. */
const along = (jump, ux, uz) => (jump === null ? flown.x * ux + flown.z * uz : (flown.x - jump.lip.x) * jump.frame.fx + (flown.z - jump.lip.z) * jump.frame.fz);

/** Would you be over the next lip before you have got your breath back? */
function lipSoon(jump, ux, uz) {
  for (let t = 0; t <= ROOM; t += ROOM / 3) {
    const next = W.jumpAt(flown.x + ux * flown.speed * t, flown.z + uz * flown.speed * t);
    if (next !== null && next !== jump) return true;
  }
  return false;
}

/** Does the last flight that was tried come down on a rail, or does one begin in front of you not so many meters further on? */
function steelSoon(ux, uz, reach) {
  for (let on = 0; on <= reach; on += reach / 2) {
    const list = W.railsNear(flown.x + ux * on, flown.z + uz * on);
    if (list === undefined) continue;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      nearestOn(r, flown.x, flown.z, _on);
      if (Math.hypot(_on.x - flown.x, _on.z - flown.z) < BESIDE) return true;
      for (let end = 0; end < r.count; end += r.count - 1) {
        const dx = r.x[end] - flown.x;
        const dz = r.z[end] - flown.z;
        if (dx * ux + dz * uz > 0 && dx * ux + dz * uz < reach && Math.abs(dz * ux - dx * uz) < BESIDE) return true;
      }
    }
  }
  return false;
}

/** Does a tree, a post or the side of a tower stand in the way of the flight that was just tried? */
function blocked(p, ux, uz, on = tried.on, up = tried.up) {
  let x = p.x;
  let y = p.y;
  let z = p.z;
  const dt = 1 / 30;
  let floor = W.height(x, z);
  for (let t = dt; t < flown.time; t += dt) {
    x += ux * on * dt;
    z += uz * on * dt;
    up -= GRAVITY * dt;
    y += up * dt;
    const slows = 1 - DRAG_STANDING * Math.hypot(on, up) * dt;
    on *= slows;
    up *= slows;
    const tree = W.treeAt(x, z, ASIDE);
    if (tree !== null && y - tree.y < tree.height + ASIDE) return true;
    const before = floor;
    floor = W.height(x, z);
    if (floor - before > SIDE && y - floor < 1) return true;
  }
  return false;
}
