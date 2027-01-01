// On Cruise somebody looks ahead with you (p.45: the game does everything that one stick can't).
//
// The usual way to get hurt on a free run is to come to a jump too fast and fly past its landing, or off a roll nobody had
// seen down onto the flat. So ten times a second a ghost runs on from where you are, over the next edge and down to where it
// lands. If your legs can't take that, the skis brush off some speed in time. Where that would not help, a cliff above flat
// ground for example, it leaves you alone: you wanted to go there.

import { DRAG_STANDING, GRAVITY, LIMITS } from './numbers.js';
import { braveAt } from './land/brave.js';
import { clamp, toward } from './vec.js';
import * as W from './world.js';

const STEP = 1 / 40; // seconds
const FAR = 3.6; // seconds ahead
const KNEES = 0.92; // what legs take on Cruise without any help from you (land.js)
const ENOUGH = 0.8; // of that: a landing should be good, not just survived
const BRAKE = 6.5; // m/s²: all that skis can brush off on a groomed slope
const GENTLE = 2.6; // m/s² of it that the plow doesn't give (snow.js)

const _g = W.makeSample();
const found = { load: 0, t: 0 };

/**
 * Straight on from here. How hard is the hardest landing on the way, as a share of what your legs take, and when?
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
  let air = false;
  found.load = 0;
  found.t = 0;
  for (let t = STEP; t < FAR || (air && t < 7); t += STEP) {
    x += ux * speed * STEP;
    z += uz * speed * STEP;
    const floor = W.height(x, z);
    if (!air) {
      const rise = floor - y;
      if (rise < up * STEP - 0.5 * GRAVITY * STEP * STEP - 0.004) {
        // The ground falls away faster than you do.
        air = true;
        up += pop;
        pop = 0;
      } else {
        const level = speed * STEP;
        const long = Math.hypot(level, rise);
        const total = Math.hypot(speed, up);
        const rub = s.surface.friction * GRAVITY + (DRAG_STANDING + (s.surface.deep || 0)) * total * total + brake * BRAKE;
        const left = total * total - 2 * GRAVITY * rise - 2 * rub * long;
        if (left < 9) return found; // nearly standing: nothing will happen any more
        const now = Math.sqrt(left);
        speed = (now * level) / long;
        up = (now * rise) / long;
        y = floor;
        continue;
      }
    }
    up -= GRAVITY * STEP;
    y += up * STEP;
    const slows = 1 - DRAG_STANDING * Math.hypot(speed, up) * STEP;
    speed *= slows;
    up *= slows;
    if (y > floor) continue;
    W.sample(x, z, _g);
    const hit = -(ux * speed * _g.nx + up * _g.ny + uz * speed * _g.nz);
    const load = (hit * hit) / (2 * GRAVITY) / (_g.surface.absorbs * LIMITS[s.limit].legs * KNEES);
    if (hit > 0 && load > found.load) {
      found.load = load;
      found.t = t;
    }
    if (found.load > ENOUGH) return found;
    air = false;
    y = floor;
    // On along the ground with what the landing leaves you.
    const rise = W.height(x + ux * 0.5, z + uz * 0.5) - floor;
    up = speed * rise * 2;
  }
  return found;
}

const fine = (s, brake, pop) => ghost(s, brake, pop).load <= ENOUGH;

/** How hard the skis have to brake now, 0 to 1. */
function needed(s, h) {
  if (s.speed < 7 || braveAt(s.base.x, s.base.z) || s.steep > 0 || s.piped || s.under || s.thick > 0.4) return 0;
  const pop = LIMITS[s.limit].pop;
  const pops = h.squeeze > 0.3 ? pop : 0;
  if (fine(s, 0, pops)) return 0;
  const { load } = found;
  // You may only be short of the landing, and a pop would still get you there.
  if (pops === 0 && fine(s, 0, pop)) return 0;
  if (fine(s, 0.5, pops)) return 0.5;
  if (fine(s, 1, pops)) return 1;
  return found.load < load * 0.8 ? 1 : 0;
}

/** Once every step on the ground. `s.care` is how hard it brakes for you. */
export function lookAfter(s, h, dt) {
  if (s.help !== 'cruise') {
    s.care = s.careful = 0;
    return;
  }
  if (s.tick % 24 === 0) s.careful = needed(s, h);
  s.care = toward(s.care, s.careful, dt * 5);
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
  for (let k = 1; k > 0.2; k -= 0.25) if (fine(s, 0, pop * strength * k)) return strength * k;
  return strength * clamp(found.load > 1.6 ? 0.2 : 1, 0, 1);
}
