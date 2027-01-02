// Skis on the ground. The weight rides on springy legs above the boots, and the snow or the sand
// pushes back through the skis (snow.js, sand.js).

import { armInCrest, brinkButter } from './brink.js';
import { lowStep, scrape } from './bump.js';
import { brushOff, lookAfter } from './care.js';
import { settleFeet } from './feet.js';
import { leave } from './jump.js';
import { FOLDED, GROUND, LANDED, LEG_B, LEG_K, LEG_MOST, LOW, SAND_STAND, STAND } from './legs.js';
import { letGoOfCrouch, lookForLip } from './lip.js';
import { DRAG_CROUCHED, DRAG_STANDING, GRAVITY, HELP, legsOf } from './numbers.js';
import { PRESS_TURN, pressEnds, snowButter } from './press.js';
import { onSand } from './sand.js';
import { hurry, pushes } from './rush.js';
import { comeRound, setUp, windUp } from './setup.js';
import { railsOnSnow } from './rail.js';
import { linesUp } from './railside.js';
import { onSnow } from './snow.js';
import { remember } from './marker.js';
import { aimUp, alongWall, followFall, steepness } from './steep.js';
import { glide, overWater } from './water.js';
import { fall } from './tumble.js';
import {
  addScaled, clamp, copy, cross, dot, flatten, length, mix, qaxis, qbasis, qmul, quat, ramp, scale, set, share,
  smooth, tilt, toward, turn, vec,
} from './vec.js';
import * as W from './world.js';

const SHOVES = 1.75; // m/s from one good push at a standstill
const PUSH_TOP = 10.5; // skating gets you no faster than this
const HEAVE = 1; // m/s more to get skis moving that stand in sand: one push has to be enough at Short Shift (p.42)
const SHOVE = 0.34; // seconds from the press until the last of it has arrived
export const STROKE = 0.62; // seconds between strokes when you keep pushing

const HOP = 2.6; // m/s: with nothing ahead a hop is a hop, a quarter of a meter and half a second, on every setting
const TIP_OVER = 5; // rad/s: how fast you can follow ground that bends. A crease takes a moment

const _v = vec();
const _q = quat();
const _g = W.makeSample();

export function groundStep(s, h, dt) {
  const { p, v, n, f, r, base, out } = s;
  const help = HELP[s.help];
  if (overWater(s, dt)) return;
  pressEnds(s, h, dt);
  const letGo = setUp(s, h, dt);
  windUp(s, h, dt);
  settleFeet(s, dt);
  if (s.crouch > 0.15 || s.wind > 0 || (s.tick & 7) === 0) s.lipIn = lookForLip(s);
  if (s.lipIn < 0.1) s.edgeAt = s.time + s.lipIn;
  s.setting = s.crouch * ramp(s.lipIn, 0.75, 0.45);
  lookAfter(s, h, dt);
  s.shaky = Math.max(0, s.shaky - dt / 0.9);
  if (s.surface.rough) s.shaky = Math.max(s.shaky, s.surface.rough * ramp(s.speed, 1, 5)); // down a flight of steps
  // A moment too late to bend your knees is not too late: legs are springs.
  if (s.almost) {
    if (s.time - s.landedAt > 0.15) s.almost = false;
    else if (h.squeeze > 0.05 && s.kneesOpen) {
      s.almost = false;
      s.last.grade = 'stomped';
      s.shaky = 0;
      s.on('knees');
    }
    s.kneesOpen = h.squeeze <= 0.05;
  }

  // Standing about on Cruise and leaning forward: push off for them, in good rhythm.
  if (help.pickGrab && h.weightL > 0.5 && s.crouch < 0.2 && s.speed < 3 && s.time - s.lastPush > STROKE) push(s);

  s.piped = !s.sand && W.pipeAt(base.x, base.z, s.flow);
  // On something that moves, your skis only know how fast you are going over it.
  const { under } = s;
  if (under !== null && under.follow !== null) under.follow(n);
  if (under !== null) set(v, v.x - under.vx, v.y - under.vy, v.z - under.vz);
  if (s.sand) onSand(s, h, help, dt, out);
  else {
    aimUp(s, h);
    onSnow(s, h, help, dt, out);
    followFall(s, out);
    glide(s, out);
  }
  if (under !== null) set(v, v.x + under.vx, v.y + under.vy, v.z + under.vz);
  if (s.care > 0) brushOff(s, out);
  s.gust = W.gust(p.x, p.z, s.time);
  if (s.gust > 0) {
    // The faster you go with it, the less of it you feel.
    const { wind } = W;
    const push = wind.push * s.gust * (1 - wind.sail * s.crouch) * clamp(1 - (v.x * wind.x + v.z * wind.z) / wind.speed, 0, 1);
    out.x += wind.x * push;
    out.z += wind.z * push;
  }
  if (help.pickGrab) {
    const steer = (h.rollL + h.rollR) / 2;
    out.swing += aroundTrees(s, steer) + linesUp(s, steer);
    const hold = s.thick * Math.max(0, s.speed - 7.5) * 0.9;
    if (hold > 0) {
      out.x -= (v.x / s.speed) * hold;
      out.y -= (v.y / s.speed) * hold;
      out.z -= (v.z / s.speed) * hold;
    }
  }

  hurry(s, out, dt);

  // Hands on the snow: squeeze one trigger while leaning that way (p.44).
  const low = Math.abs(s.lean);
  const back = h.sitBack && s.speed > 2 && s.lipIn > 0.9; // p.55, a layback
  const way = s.switched ? -1 : 1; // riding backward it is your other hand that hangs on that side
  const reaches = s.speed > 2 && h.comb * s.lean * way > 0.16 ? h.comb * way : 0;
  const stays = s.pivot !== 0 && h.comb !== 0 && Math.max(s.dragL, s.dragR) > 0.5; // "the hand stays down and the skis swing around it" (p.55)
  const wantL = back || (stays ? s.dragL > s.dragR : reaches < 0) ? 1 : 0;
  const wantR = back || (stays ? s.dragR > s.dragL : reaches > 0) ? 1 : 0;
  s.dragL = toward(s.dragL, wantL, dt * 5);
  s.dragR = toward(s.dragR, wantR, dt * 5);
  s.combed = wantL !== wantR ? s.combed + dt : 0;
  if (armInCrest(s) !== 0) {
    leave(s, 0);
    return;
  }
  const comb = Math.max(s.dragL, s.dragR);
  if (comb > 0) out.swing *= 1 + 0.16 * comb * Math.min(1, low * 2);

  // Turn the skis, tip the body.
  const spinning = s.sand ? brinkButter(s, h, dt) : snowButter(s, dt);
  if (s.mode !== GROUND) return;
  if (spinning) s.setting = 0;
  else if (s.pivot !== 0) {
    const go = Math.min(Math.abs(s.pivot), (s.sand ? 4.2 : s.pressed > 0 ? PRESS_TURN : 7.5) * dt) * Math.sign(s.pivot);
    s.pivot -= go;
    s.pivotWay = Math.sign(go);
    s.pivotAt = s.time;
    s.swing = go / dt;
    if (Math.abs(s.pivot) < 1e-4) s.pivot = s.swing = 0;
  } else s.swing += (out.swing * (1 - 0.5 * s.shaky) - s.swing) * share(dt, out.swingTime);
  if (!spinning) {
    turn(f, n, s.swing * dt);
    comeRound(s, dt);
  }
  const w = out.leanSpeed;
  s.leanRate += ((way * s.leanGoal - s.lean) * w * w - 1.75 * w * s.leanRate) * dt;
  s.lean += s.leanRate * dt;
  s.pitch *= 1 - Math.min(1, dt / 0.13);
  s.sway *= 1 - Math.min(1, dt / 0.16);
  scale(s.footing, 1 - Math.min(1, dt / 0.07));
  const stance = s.sand ? -0.25 : 0;
  s.weight += ((h.weightL + h.weightR) / 2 + stance - s.weight) * share(dt, 0.12);

  // Legs. They hold you up, soak up bumps, and straighten in their own time. After a landing they go on giving
  // for a quarter of a second: in the videos you are at your lowest a third of a second after the skis touch.
  const stand = s.sand ? SAND_STAND : STAND;
  const give = s.give * (1 - ramp(s.time - s.landedAt, 0.28, 0.34));
  const long = s.kick !== 0 || s.butter !== 0; // over a hand, or stretched out over the tips of your skis
  const want = long ? STAND : Math.min(mix(stand, LOW, s.crouch), mix(stand, LANDED, give));
  s.legGoal = toward(s.legGoal, want, dt * (want < s.legGoal ? 2.4 : long ? 4 : 1.15));
  if (s.legGoal > s.leg + 0.06) s.legGoal = Math.max(FOLDED, s.leg + 0.06);
  const rise = dot(v, n);
  const strong = LEG_MOST * legsOf(s);
  s.press = clamp(GRAVITY * n.y + LEG_K * (s.legGoal - s.leg) - LEG_B * rise, 0, strong);

  // Pop. Near a lip it waits for the lip; anywhere else it happens now.
  const popped = letGo && s.crouch > 0.06 && !spinning ? letGoOfCrouch(s) : 0;

  if (s.shove !== 0) {
    addScaled(v, f, shoved(s) - shoved(s, dt));
    if (s.time - s.lastPush > SHOVE + dt) s.shove = 0;
  }

  if (under !== null && popped === 0 && carried(s, dt)) {
    settle(s, h, dt);
    return;
  }

  // On a wall the boots run along it, whatever the legs are doing.
  if ((s.steep > 0 || (s.piped && s.speed > 3)) && popped === 0) {
    const how = alongWall(s, out, dt);
    if (how === 0) settle(s, h, dt);
    else if (how > 0) leave(s, 0);
    else fall(s, 'wall');
    return;
  }

  // Everything that pushes on you.
  const k = length(v) * (mix(DRAG_STANDING, DRAG_CROUCHED, s.crouch) + (s.surface.deep || 0));
  v.x += (n.x * s.press + out.x - v.x * k) * dt;
  v.y += (n.y * s.press + out.y - v.y * k - GRAVITY) * dt;
  v.z += (n.z * s.press + out.z - v.z * k) * dt;
  standStill(s);

  if (popped > 0) {
    // Away from a lip you push straight off the snow. Pushing straight up would brake you downhill.
    const pop = pushes(s, v, n);
    addScaled(v, n, mix(pop, Math.max(pop, s.sand ? 0 : HOP), ramp(s.lipIn, 0.9, 1.3)) * popped);
    addScaled(p, v, dt);
    leave(s, popped);
    return;
  }

  p.x += v.x * dt;
  p.y += v.y * dt;
  p.z += v.z * dt;
  if (W.height(p.x, p.z) > p.y - 0.12) {
    if (scrape(s, p.x, p.z, base.y, dt)) fall(s, 'wall');
    return;
  }

  // Where are the boots now? Straight down through the soles onto the ground.
  const oldY = base.y;
  const climbs = Math.hypot(v.x, v.z) * dt * 2.4 + 0.02;
  let leg = s.leg + rise * dt;
  let g = _g;
  for (let i = 0; i < 2; i++) {
    base.x = p.x - n.x * leg;
    base.z = p.z - n.z * leg;
    g = W.sample(base.x, base.z, _g);
    if (g.y - oldY > climbs) {
      if (lowStep(s, base.x, base.z, oldY)) {
        leg = (p.y - g.y) / n.y; // the knees take it
        break;
      }
      // The boots are in a wall. Nobody ever gets on top of it that way.
      const hard = scrape(s, base.x, base.z, oldY, dt);
      copy(base, p);
      addScaled(base, n, -s.leg);
      if (hard) fall(s, 'wall');
      return;
    }
    leg += (p.y - n.y * leg - g.y) * g.ny;
    if (leg > 1.06) break; // over an edge: looking further down would only put the boots back on top of it
  }

  // Is the ground dropping away faster than legs can follow?
  set(_v, g.nx, g.ny, g.nz);
  if (leg > 1.06 || (dot(v, _v) > 0.95 && leg > s.legGoal - 0.02)) {
    leave(s, 0);
    return;
  }

  base.y = g.y;
  s.steep = steepness(s, g);
  tilt(n, _v, TIP_OVER * dt);
  flatten(f, n);
  cross(r, f, n);
  s.leg = Math.max(FOLDED, leg);
  copy(p, base);
  addScaled(p, n, s.leg);
  s.surface = g.surface;
  s.sand = g.surface.kind === 'sand';
  s.under = g.mover;
  settle(s, h, dt);
}

/** The boots are where they belong. Now the rest of you. */
function settle(s, h, dt) {
  const { p, v, n, f, r, base } = s;
  const forward = dot(v, f);
  s.speed = Math.hypot(forward, dot(v, r));
  if (s.speed > 1.2 && s.butter === 0) s.switched = forward < (s.switched ? 0.3 : -0.3); // spinning on your tips is not riding backward

  // The body leans on its feet; whatever a crooked landing left behind fades out.
  const wobble = s.shaky * 0.16 * Math.sin((s.time - s.landedAt) * 15.7);
  qbasis(s.q, n, f);
  qaxis(_q, f.x, f.y, f.z, s.lean + s.sway + wobble);
  qmul(s.q, _q, s.q);
  qaxis(_q, r.x, r.y, r.z, -s.pitch);
  qmul(s.q, _q, s.q);

  // Hit the brink slowly and it crumbles under you. Hit it fast and it throws you (p.50).
  if (s.sand && s.butter === 0 && s.speed < 3.2 && s.speed > 0.2 && W.onBrink(base.x, base.z)) {
    if (W.crumble(base.z, dt * 2.2) < 1) s.on('crumble', 1 - s.speed / 3.2);
    s.slab = Math.max(s.slab, 0.9); // and the falling sand takes you with it
  }

  if (s.sand && s.dig > 0.82) {
    buryTips(s, h);
    return;
  }
  s.splits = s.spread > 0.93 && s.speed > 4 && !s.sand ? s.splits + dt : 0;
  if (s.splits > 0.7) {
    fall(s, 'splits');
    return;
  }
  const tree = W.treeAt(p.x, p.z, 0.24);
  if (tree && base.y < tree.y + tree.height - 0.05) hitTree(s, tree); // the legs of a bridge or a belt are under you
  else {
    remember(s);
    railsOnSnow(s, h, dt);
  }
  brush(s);
}

/** Close by a trunk you touch its branches, and "trees dump their snow when you brush them" (p.5). */
export function brush(s) {
  if ((s.tick & 7) !== 0 || s.speed < 3 || s.time - s.brushed < 0.35) return;
  const tree = W.treeAt(s.p.x, s.p.z, 1.15);
  if (!tree || tree.name !== 'tree') return;
  s.brushed = s.time;
  s.on('brush', tree.x, tree.y + Math.min(4.2, tree.height * 0.42), tree.z);
}

const GAPS = [0, 0.1, -0.1, 0.2, -0.2, 0.32, -0.32, 0.46, -0.46, 0.62, -0.62];

/**
 * Cruise looks out for trees with you. With a trunk in your way the skis turn a little to the nearest free gap, and to the
 * side you are leaning to before the other one, and a stick held hard against it wins. Where trees stand close on all
 * sides it also takes some speed off, as anybody would in there. In the lanes between them it does neither.
 */
function aroundTrees(s, steer) {
  if (s.speed < 3 || s.lipIn < 0.3 || s.setting > 0.3) {
    s.thick = 0;
    return 0;
  }
  if ((s.tick & 7) === 0) {
    const { p, v } = s;
    const fast = Math.hypot(v.x, v.z) || 1;
    const far = 4 + fast * 1.35;
    const goal0 = -s.dodge;
    let best = Infinity;
    let goal = 0;
    let shut = 0;
    for (let i = 0; i < GAPS.length; i++) {
      const a = GAPS[i];
      const c = Math.cos(a) / fast;
      const n = Math.sin(a) / fast;
      const x = v.x * c - v.z * n; // turned to the right by a
      const z = v.z * c + v.x * n;
      let free = 1;
      while (free < far && !W.treeAt(p.x + x * free, p.z + z * free, 0.62)) free += 0.9;
      if (free < far * 0.8) shut++;
      const cost = Math.abs(a) * 9 - Math.sign(a) * steer * 2.2 + Math.max(0, far - free) * 1.3 - (goal0 * a > 0 ? 1 : 0);
      if (cost < best) {
        best = cost;
        goal = a;
      }
      if (i === 0 && free >= far) break;
    }
    s.dodge = -clamp(goal * 5.5, -2, 2);
    s.thick = ramp(shut / GAPS.length, 0.3, 0.8);
  }
  return s.dodge * (s.dodge * steer > 0 ? 1 - ramp(Math.abs(steer), 0.5, 0.95) : 1); // steering right is negative here
}

/** Jumps are cut square and taller than you (p.11), and so are houses and wagons. Run into one and you bounce off. True if you did. */
export function hitWall(s, dt) {
  const { p, v } = s;
  if (W.height(p.x, p.z) <= p.y - 0.12) return false;
  s.met = W.standsAt(p.x, p.z, p.y - 0.5);
  p.x -= v.x * dt;
  p.z -= v.z * dt;
  v.x *= -0.22;
  v.z *= -0.22;
  return true;
}

/**
 * On a wagon or a belt, standing still is going where it goes, however steep that is, until you push off or jump. True if
 * it carries you in this step.
 */
function carried(s, dt) {
  const { p, v, n, f, r, base, under } = s;
  if (s.time - s.lastPush < 0.5 || Math.hypot(n.x, n.z) > under.holds) return false;
  if (Math.hypot(v.x - under.vx, v.y - under.vy, v.z - under.vz) > under.catches) return false;
  const g = W.sample(base.x + under.vx * dt, base.z + under.vz * dt, _g);
  if (g.mover !== under) return false; // here it ends, and you ride on
  set(v, under.vx, under.vy, under.vz);
  set(base, base.x + v.x * dt, g.y, base.z + v.z * dt);
  tilt(n, set(_v, g.nx, g.ny, g.nz), TIP_OVER * dt);
  flatten(f, n);
  cross(r, f, n);
  s.leg = toward(s.leg, s.legGoal, dt * 1.5);
  s.press = GRAVITY * n.y;
  copy(p, base);
  addScaled(p, n, s.leg);
  s.steep = 0;
  return true;
}

/** Nobody slides off while standing about. A push or a proper slope gets you going. */
export function standStill(s) {
  const { v, n } = s;
  if (s.under !== null) return; // what moves under you takes you along (carried)
  if (s.speed > 0.35 || length(v) > 0.4 || s.time - s.lastPush < 0.4) return;
  const downhill = Math.hypot(n.x, n.z); // sine of the slope
  if (downhill < (s.sand ? 0.34 : 0.2) || Math.abs(s.f.x * n.x + s.f.z * n.z) < 0.1) {
    const c = dot(v, n);
    set(v, n.x * c, n.y * c, n.z * c);
  }
}

/** Tap in rhythm to skate and pole (p.44), or keep holding. Mashing does nothing for you. */
export function push(s) {
  const rhythm = clamp((s.time - s.lastPush) / 0.5, 0.12, 1);
  const way = s.switched && s.speed > 0.6 ? -1 : 1;
  const going = dot(s.v, s.f) * way;
  const off = s.sand ? HEAVE * clamp(1 - Math.abs(going) / 2, 0, 1) : 0;
  const worth = (SHOVES + off) * rhythm * clamp(1 - going / PUSH_TOP, 0, 1);
  s.shove = s.shove - shoved(s) + worth * way; // with whatever is still to come of the last one
  s.lastPush = s.time;
  if (worth < 0.05) return; // too fast for your poles, so they stay out of the snow
  s.stroke = s.time;
  s.pushes++;
  s.on('push', worth);
}

/** How much of the last push has arrived, now or a moment ago. It swells and fades like arms on two poles. */
function shoved(s, ago = 0) {
  return s.shove * smooth((s.time - ago - s.lastPush) / SHOVE);
}

export function kickSlab(s) {
  s.slab = 3;
  s.carpet = true;
  s.slabbed = s.time;
  s.on('slab', 1);
}

/** p.51: bury both tips on purpose at the bottom of a face and all your speed goes over. */
export function buryTips(s, h) {
  if ((h.weightL + h.weightR) / 2 < 0.7 || s.speed < 7) {
    fall(s, 'tips');
    return;
  }
  const { v, f } = s;
  const speed = dot(v, f);
  addScaled(v, f, -speed * 0.45);
  v.y += Math.min(6.5, Math.abs(speed) * 0.45);
  s.flight.trip = true;
  leave(s, 1);
  s.on('trip');
}

export function hitTree(s, tree) {
  const { v, p } = s;
  const dx = p.x - tree.x;
  const dz = p.z - tree.z;
  const l = Math.hypot(dx, dz) || 1;
  const into = -(v.x * dx + v.z * dz) / l;
  if (into <= 0) return;
  const hurts = HELP[s.help].pickGrab ? 4.6 : 2.6; // m/s straight into it. Less is a shoulder on the bark
  const back = into > hurts ? 1.25 : 1;
  v.x += (dx / l) * into * back;
  v.z += (dz / l) * into * back;
  s.met = tree.name;
  if (into > hurts) fall(s, 'tree');
}
