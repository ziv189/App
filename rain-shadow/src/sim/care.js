// On Cruise somebody looks ahead with you (p.45: the game does everything that one stick can't).
//
// The usual way to get hurt on a free run is to come to a jump too fast and fly past its landing, or off a roll nobody had
// seen down onto the flat. So ten times a second a ghost runs on from where you are, over the next edge and down to where it
// lands. If your legs can't take that, the skis brush off some speed in time. Where that would not help, a cliff above flat
// ground for example, it leaves you alone: you wanted to go there.

import { fly } from './flight.js';
import { DRAG_CROUCHED, DRAG_STANDING, GRAVITY, legsOf, LIMITS } from './numbers.js';
import { braveAt } from './land/brave.js';
import { mix, toward } from './vec.js';
import * as W from './world.js';

const STEP = 1 / 40; // seconds
const FAR = 3.6; // seconds ahead
const KNEES = 0.92; // what legs take on Cruise without any help from you (land.js)
const ENOUGH = 0.68; // of that: a landing should be good, not just survived
const BRAKE = 6.5; // m/s²: all that skis can brush off on a groomed slope
const GENTLE = 2.6; // m/s² of it that the plow doesn't give (snow.js)
const LOW = 0.56; // meters from the skis to your middle as you leave
const QUICK = 5; // how much of the brake comes and goes in a second
const SPARE = 4; // meters past the beginning of a landing that have to be left over

const found = { load: 0, jump: null, far: 0 }; // the jump that the last flight went over, and how far from its lip it ended

/**
 * Straight on from here. How hard is the hardest landing on the way, as a share of what your legs take?
 * `brake` is 0 to 1, `pop` how many m/s the legs add at the first edge.
 */
function ghost(s, brake, pop) {
  const { base, v } = s;
  let speed = Math.hypot(v.x, v.z);
  const ux = v.x / speed;
  const uz = v.z / speed;
  let { x, z } = base;
  let y = base.y;
  let up = v.y; // m/s
  let skis = s.care; // it takes skis a moment to start braking, and to stop
  found.load = 0;
  found.jump = null;
  for (let t = STEP; t < FAR; t += STEP) {
    x += ux * speed * STEP;
    z += uz * speed * STEP;
    const floor = W.height(x, z);
    const rise = floor - y;
    if (rise >= up * STEP - 0.5 * GRAVITY * STEP * STEP - 0.004) {
      const level = speed * STEP;
      const long = Math.hypot(level, rise);
      const total = Math.hypot(speed, up);
      skis = toward(skis, brake, STEP * QUICK);
      const rub = s.surface.friction * GRAVITY + (mix(DRAG_STANDING, DRAG_CROUCHED, s.crouch) + (s.surface.deep || 0)) * total * total + skis * BRAKE;
      const left = total * total - 2 * GRAVITY * rise - 2 * rub * long;
      if (left < 9) return found; // nearly standing: nothing will happen any more
      const now = Math.sqrt(left);
      speed = (now * level) / long;
      up = (now * rise) / long;
      y = floor;
      continue;
    }
    // The ground falls away faster than you do. From here on it is your middle that flies, not your boots.
    const jump = W.jumpAt(x, z);
    const total = Math.hypot(speed, up);
    const down = fly(x - (ux * LOW * up) / total, y + (LOW * speed) / total, z - (uz * LOW * up) / total, ux, uz, speed, up + pop);
    pop = 0;
    const load = down.drop / (down.takes * legsOf(s) * KNEES);
    if (jump !== null) {
      // Off a jump only its own landing counts. What comes after that can wait until you are down.
      found.jump = jump;
      found.load = load;
      found.far = (down.x - jump.lip.x) * jump.frame.fx + (down.z - jump.lip.z) * jump.frame.fz;
      return found;
    }
    if (load > found.load) found.load = load;
    if (load > ENOUGH) return found;
    // On along the ground with what the landing leaves you.
    t += down.time;
    ({ x, z, speed } = down);
    y = W.height(x, z);
    up = speed * (W.height(x + ux * 0.5, z + uz * 0.5) - y) * 2;
  }
  return found;
}

const fine = (s, brake, pop) => ghost(s, brake, pop).load <= ENOUGH;

/** Did that flight get over the flat top of its jump, onto the slope behind it? */
const over = () => found.jump === null || found.far > found.jump.gap + SPARE;

/** How hard the skis have to brake now, 0 to 1. */
function needed(s, h) {
  if (s.speed < 7 || braveAt(s.base.x, s.base.z) || s.steep > 0 || s.piped || s.under || s.thick > 0.4) return 0;
  const pop = LIMITS[s.limit].pop;
  const pops = h.squeeze > 0.3 && !s.spent ? pop : 0; // a squeeze left over from the last landing is no pop
  if (fine(s, 0, pops)) return 0;
  if (s.quick > 1.05 && found.jump !== null) return 0; // in flow the lip sees to that itself (rush.js)
  const { load } = found;
  // Coming up short of a landing is never mended by going slower.
  if (!over()) return 0;
  // You may only be short of the landing, and a pop would still get you there.
  if (pops === 0 && fine(s, 0, pop)) return 0;
  if (found.jump !== null) return touch(s, pops);
  if (fine(s, 0.5, pops)) return 0.5;
  if (fine(s, 1, pops)) return 1;
  return found.load < load * 0.8 ? 1 : 0;
}

const TRIES = [0.03, 0.06, 0.1, 0.17, 0.3, 0.5, 1];

/**
 * The lightest brake from here to the lip that makes a landing good, or else the one that makes it softest. A jump is built
 * for one speed, so a little too much is as bad as none: it stops where you would no longer get over the flat top.
 */
function touch(s, pops) {
  let best = 0;
  let least = found.load;
  for (let i = 0; i < TRIES.length; i++) {
    const { load } = ghost(s, TRIES[i], pops);
    if (!over()) break;
    if (load >= least) continue;
    best = TRIES[i];
    least = load;
    if (load <= ENOUGH) break;
  }
  return best;
}

/** Once every step on the ground. `s.care` is how hard it brakes for you. */
export function lookAfter(s, h, dt) {
  if (s.help !== 'cruise') {
    s.care = s.careful = 0;
    return;
  }
  if (s.tick % 24 === 0) s.careful = needed(s, h);
  s.care = toward(s.care, s.careful, dt * QUICK);
}

/** What it takes from your speed on top of the plow. */
export function brushOff(s, out) {
  const take = (s.care * GENTLE) / Math.max(1, s.speed);
  out.x -= s.v.x * take;
  out.y -= s.v.y * take;
  out.z -= s.v.z * take;
}

/**
 * The same for the pop: on Cruise your legs push just as hard as the landing allows. Answers how much of it, 0 to 1. Asked in
 * the moment you leave the ground.
 */
export function popThatLands(s, strength) {
  if (s.help !== 'cruise' || braveAt(s.base.x, s.base.z)) return strength;
  const pop = LIMITS[s.limit].pop;
  let best = 1;
  let least = Infinity;
  for (let k = 1; k > 0.1; k -= 0.15) {
    const { load } = ghost(s, 0, pop * strength * k);
    if (load < least - 0.01) {
      best = k;
      least = load;
    }
    if (load <= ENOUGH) break;
  }
  return strength * best;
}
