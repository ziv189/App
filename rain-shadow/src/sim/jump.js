// Leaving the ground, being in the air, and coming back down. The turning itself is in air.js, feet
// and hands in feet.js, and what a landing costs in land.js.

import { flyStep } from './air.js';
import { armInCrest } from './brink.js';
import { scrape } from './bump.js';
import { clearHands, moveFeet } from './feet.js';
import { HAND, onTheArm } from './handplant.js';
import { popThatLands } from './care.js';
import { judge, KEEPS, measureLanding, SHAKES } from './land.js';
import { AIR, FOLDED, GROUND, LEG_MOST } from './legs.js';
import { judgedPop, popLate, popWindow } from './lip.js';
import { HELP, LIMITS, popOf, RAD, SURFACES } from './numbers.js';
import { forgetRail, railsInTheAir } from './rail.js';
import { aimAtRail, giveBack } from './railaim.js';
import { nameSlide } from './railname.js';
import { comesRound } from './railoff.js';
import { hitTree, kickSlab } from './ride.js';
import { higher, loft, lofts } from './rush.js';
import { setUp } from './setup.js';
import { STEEP } from './steep.js';
import { takeOff } from './throw.js';
import { nameTrick } from './tricks.js';
import { fall } from './tumble.js';
import { backOnWall, overTheEdge } from './vert.js';
import { addScaled, clamp, copy, cross, dot, flatten, length, qrotate, ramp, set, toward, turn, vec } from './vec.js';
import * as W from './world.js';

const DOWNWARD = vec(0, -1, 0);
const AHEAD = vec(0, 0, -1);
const _v = vec();
const _g = W.makeSample();

/** Leave the ground. `popped` is how hard you just hopped, 0 if the ground ran out. */
export function leave(s, popped) {
  const a = s.flight;
  const help = HELP[s.help];
  const lim = LIMITS[s.limit];
  s.kick = 0;
  const { v } = s;
  const way = s.switched ? -1 : 1;
  a.lipSpeed = s.speed;
  a.window = popWindow(s);
  a.popped = popped > 0;
  a.popError = a.popped && s.popError < 0 ? s.popError : NaN;
  a.drift = 0;
  a.slowly = 1;
  a.rail = a.leaves = null;
  a.planned = a.beside = a.fromRail = a.quiet = false;
  a.wall = overTheEdge(s);
  a.flat = a.popped && s.lipIn > 0.9; // a hop with nothing ahead
  s.popped = !a.popped && s.popReady > 0; // the pop that waited for this lip
  if (s.popped) {
    popped = s.popReady;
    a.popped = true;
    a.popError = s.popError;
    const early = -a.popError - a.window;
    if (early > 0 && !a.wall) {
      const flat = Math.min(help.landing === 25 ? 2 : 3.4, (57.3 * s.speed * early) / 16) * RAD;
      const level = Math.hypot(v.x, v.z);
      const k = Math.cos(Math.atan2(v.y, level) - flat) / Math.cos(Math.atan2(v.y, level));
      v.x *= k;
      v.z *= k;
      a.drift = Math.min(help.landing === 25 ? 4 : 9, early * 90) * RAD; // tips come up
    }
    if (!lofts(s, a)) v.y += a.wall ? lim.pop * popped : lim.pop * popThatLands(s, popped);
  } else if (!a.popped) {
    a.popError = s.popError < 0 ? s.popError : NaN;
  }
  s.popReady = s.popError = 0;
  if (a.wall) higher(s);
  copy(a.came, v);
  a.quick = s.quick;
  a.lofted = lofts(s, a) && (s.popped || !a.popped) && !s.butter && !a.trip;
  if (a.lofted) loft(s, a, s.popped ? popped : 0);

  a.butter = s.butter;
  a.plant = a.butter || a.trip ? 0 : a.hand || armInCrest(s);
  if (a.butter) s.ahead = s.round;
  if (a.hand) s.on('plant', a.hand);
  else if (a.plant) {
    // The arm stops a part of you, and the rest goes over it the way you were facing.
    const on = 0.85 * s.speed * way;
    set(v, s.f.x * on, v.y + 2.6, s.f.z * on);
    s.on('plant', a.plant);
  }
  if (a.butter || a.plant) s.primed = false; // the crest throws you, not your legs
  s.butter = 0;
  a.vault = a.popped && !a.trip && s.time - s.poled < 0.16 && s.lipIn > 0.7;
  if (a.vault) v.y += 1.9; // up on the pole, with both skis hanging
  a.switched = s.switched;

  // Spin comes from the shoulders, and only if they are still wound at the lip. Let go on the
  // way up the ramp and it's a hop: your mind has changed, and nothing gets thrown (p.53).
  const onTheRamp = popped > 0 && !s.popped && s.lipIn < 1;
  const held = !onTheRamp && s.time - s.windHeld <= 0.085 + s.lag;
  const said = s.said;
  const fresh = !onTheRamp && s.time - said.at < 0.14 + s.lag;
  a.throw.wind = held ? s.wind * s.windDir * (1 - 0.35 * s.tired) : 0; // skis that slip give your shoulders nothing to push on
  a.sideways = Math.abs(a.throw.wind) > 0.2; // and then a rail is met with the skis across it
  a.throw.time = s.windTime;
  a.throw.x = fresh && !a.trip ? said.x : 0;
  a.throw.y = a.trip ? 1 : fresh ? said.y : 0;
  a.throw.set = a.trip ? 1 : ramp(Math.max(popped, s.crouch), 0.1, 0.5);
  a.ahead = s.ahead; // how far the skis already came round on the snow
  s.ahead = 0;
  s.mode = AIR;
  s.wind = s.windTime = s.setting = s.tired = 0;
  s.lipIn = Infinity;
  // Nothing touches the ground any more.
  s.press = s.slipL = s.slipR = s.looseL = s.looseR = 0;
  s.hard = s.dig = s.slab = s.shove = 0;
  clearHands(s);
  set(s.footing, 0, 0, 0);
  takeOff(s, a);
  s.lean = s.leanRate = s.pitch = s.sway = 0;
  s.on('takeoff', popped, a.popError);
  // Loose snow lies on every roof and every cornice, and it comes along.
  if (s.surface.id === SURFACES.tin.id || W.onCliff(s.base.x, s.base.z)) s.on('shed', a.lipSpeed);
  if (popped > 0) s.on('pop', popped, judgedPop(s));
}

export function airStep(s, h, dt) {
  const a = s.flight;
  if (h.squeeze > 0.05 && s.kneesOpen) s.kneesAt = s.time;
  s.kneesOpen = h.squeeze <= 0.05;
  if (setUp(s, h, dt)) popLate(s);
  if (a.rail !== null) aimAtRail(s, a, dt);
  else giveBack(s, a, dt);
  flyStep(s, a, h, dt);
  if (W.height(s.p.x, s.p.z) > s.p.y - 0.12) {
    if (scrape(s, s.p.x, s.p.z, s.p.y - 0.3, dt)) fall(s, 'wall');
    return;
  }
  // Over one hand the stick and the trigger are still holding the arm down. On Both Feet they move your feet again
  // as soon as it lets go, and then it can go wrong. With help on, nobody has to hurry.
  // Coming off a rail the sticks are still holding your balance. They move your feet once they have been let go, and in
  // a short hop not at all.
  if (a.quiet && a.lands > 0.5 && Math.abs(h.footLX) + Math.abs(h.footLY) + Math.abs(h.footRX) + Math.abs(h.footRY) < 0.6) a.quiet = false;
  if (!a.quiet && (a.hand === 0 || (s.airTime > HAND && HELP[s.help].landing === 0))) moveFeet(s, h, dt);
  s.speed = length(s.v);
  const flat = 1 - Math.min(1, dt * 9); // the skis level out, the feet come together
  s.edgeL *= flat;
  s.edgeR *= flat;
  s.plow *= flat;
  s.spread *= flat;
  s.dragL = toward(s.dragL, 0, dt * 5);
  s.dragR = toward(s.dragR, 0, dt * 5);

  // The skis, seen from the body: straight down the legs.
  const { p, base, q } = s;
  qrotate(_v, q, DOWNWARD);
  base.x = p.x + _v.x * s.leg;
  base.y = p.y + _v.y * s.leg;
  base.z = p.z + _v.z * s.leg;
  if (railsInTheAir(s, h, dt)) return;
  const g = W.sample(base.x, base.z, _g);
  const below = W.height(p.x, p.z);
  if ((!a.wall || a.deck) && (g.y - base.y > 0.5 || (g.y > below + 0.5 && (p.y - below) * Math.max(0.5, g.ny) > 1.35))) {
    // Skis that reach into the wall beside you, or still hang over the edge that you are past: what lies under you counts.
    set(base, p.x, p.y - s.leg, p.z);
    W.sample(p.x, p.z, g);
  }
  const gap = (base.y - g.y) * g.ny;
  const close = p.y - below < 1 && (p.y - below) * g.ny < 0.42; // your body is about to touch, whatever your skis are doing
  const falling = s.v.x * g.nx + s.v.y * g.ny + s.v.z * g.nz < 0.2;
  if (a.wall && !a.deck ? backOnWall(s, a, g) : (gap <= 0 || close) && falling && !onTheArm(s)) touchDown(s, g, h);
  else if (s.airTime > 9) fall(s, 'lost');
  else {
    const tree = W.treeAt(p.x, p.z, 0.24);
    if (tree && p.y - tree.y < tree.height) hitTree(s, tree);
  }
}

export function touchDown(s, g, h) {
  const a = s.flight;
  const rest = comesRound(s, a);
  const m = measureLanding(s, a, g);
  const ground = g.surface;
  const sand = ground.kind === 'sand';
  const j = judge(s, m, ground);
  const real = s.airTime > 0.42 || m.drop > 0.6; // anything less is a hop
  const slid = s.slide.line; // off a rail, and now it is time to say what that was

  const last = s.last;
  last.air = s.airTime;
  last.drop = m.drop;
  last.popError = a.popError;
  last.lipSpeed = a.lipSpeed;
  last.far = Math.hypot(s.p.x - a.x, s.p.z - a.z);
  last.degrees = Math.round(Math.abs(a.dips) + Math.abs(a.turns));
  last.load = j.load;
  last.off = j.off;

  if (g.cut && g.ny < 0.75 && real) {
    fall(s, 'edge', m);
    return;
  }
  if (j.kind && (real || (j.kind === 'tilt' && j.off > 2))) {
    fall(s, j.kind, m);
    return;
  }

  // Down on your feet. Soft ground takes the first part of the hit.
  const { v, n, f, r, p, base } = s;
  set(n, g.nx, g.ny, g.nz);
  const down = -dot(v, n);
  if (down > 0) addScaled(v, n, down * (1 - Math.sqrt(Math.min(1, 2.5 / ground.absorbs))));
  qrotate(_v, s.q, AHEAD);
  if (Math.abs(dot(_v, n)) < 0.985) copy(f, _v);
  flatten(f, n);
  cross(r, f, n);
  // Come down crooked and the boots are not under you yet. The body stays where it is; the
  // feet get there over the next tenth of a second.
  const { footing } = s;
  copy(footing, base);
  const wall = n.y < STEEP && !g.cut; // there the ground straight below you says nothing about how far your legs reach
  let leg = wall ? s.leg : clamp((p.y - W.height(p.x, p.z)) * n.y, FOLDED, 1.02);
  let miss = 0;
  for (let i = 0; i < 4; i++) {
    base.x = p.x - n.x * leg;
    base.z = p.z - n.z * leg;
    W.sample(base.x, base.z, g);
    miss = p.y - n.y * leg - g.y;
    leg += miss * g.ny;
  }
  if (Math.abs(miss) * (wall ? n.y : 1) > 0.02 || leg < 0) {
    // In a crease "straight down through your soles" can miss the ground, or end on top of a wall. Then it is just down.
    set(n, 0, 1, 0);
    W.sample(p.x, p.z, g);
    base.x = p.x;
    base.z = p.z;
    leg = p.y - g.y;
  }
  base.y = g.y;
  flatten(f, n);
  cross(r, f, n);
  set(footing, footing.x - base.x, footing.y - base.y, footing.z - base.z);
  s.leg = clamp(leg, FOLDED, 1.02);
  s.legGoal = s.leg;
  copy(p, base);
  addScaled(p, n, s.leg);
  s.surface = g.surface;
  s.sand = g.surface.kind === 'sand';
  s.switched = m.switched;
  s.pitch = m.tipped * RAD;
  s.sway = m.leaned * RAD;
  s.lean = s.leanRate = s.swing = s.pivot = 0;
  if (rest !== 0) {
    turn(f, n, -rest);
    cross(r, f, n);
    s.pivot = rest;
  }

  // Small touches on the way over a bump are not landings.
  const grade = real ? j.grade : slid ? (j.kind ? 'sketchy' : j.grade) : '';
  const keeps = KEEPS[grade] * (1 - 0.25 * Math.sin(Math.abs(m.heading) * RAD)) * (sand ? 0.95 : 1);
  s.shaky = SHAKES[grade];
  const keep = dot(v, n);
  v.x = (v.x - n.x * keep) * keeps + n.x * keep;
  v.y = (v.y - n.y * keep) * keeps + n.y * keep;
  v.z = (v.z - n.z * keep) * keeps + n.z * keep;
  s.mode = GROUND;
  s.press = LEG_MOST * 0.6;
  s.primed = false;
  s.windOld = real && h.wind !== 0;
  s.spent = !a.wall; // in a pipe the squeeze that softened this landing is the crouch for the next wall
  s.gripTop = h.grip;
  s.popReady = s.popError = 0;
  s.said.size = 0;
  s.landedAt = s.time;
  s.give = a.hand !== 0 ? 1 : real ? ramp(m.drop, 0.5, 0.9) * (m.switched ? 0.35 : 1) : 0; // backward, you bow instead
  s.speed = Math.hypot(dot(v, f), dot(v, r));
  if (grade === 'hand drag') {
    if (m.roll < 0) s.dragL = 1;
    else s.dragR = 1;
  }
  last.grade = grade;
  last.name = slid ? nameSlide(s, a, m.switched) : real ? nameTrick(a, s.grabs, s.shape) : '';
  if (slid) forgetRail(s);
  s.almost = real && j.almost;
  a.trip = false;
  a.hand = 0;
  if (sand && m.drop > 1.6 && Math.hypot(n.x, n.z) > 0.5 && s.time - s.slabbed > 4) kickSlab(s);
  s.on('land', m.drop, grade, last.name);
  if (ground.id === SURFACES.tin.id) s.on('shed', 2);
}
