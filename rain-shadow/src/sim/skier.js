// The skier: one body on two feet, 240 steps a second (p.22).
//
// On the ground the weight rides on springy legs above the boots, and the snow or sand pushes
// back through the skis (snow.js, sand.js). In the air it is a spinning top (air.js) with two
// feet and two hands (feet.js), and coming down is judged in land.js. This file decides which
// of those is happening, and what it takes to go from one to the other.

import {
  DRAG_CROUCHED, DRAG_STANDING, GRAVITY, HELP, LIMITS, MARKER_HOLD, MARKER_TIME, POP_EARLY,
  POP_LATE, POP_PERFECT, POP_REACH, RAD, STEP, SKIS, SURFACES, WIND_FULL,
} from './numbers.js';
import * as W from './world.js';
import { copyPad, makeHands, makePad, readHands } from './hands.js';
import { onSnow } from './snow.js';
import { onSand } from './sand.js';
import { flyStep, lateThrow, makeFlight, measureLanding, takeOff } from './air.js';
import { clearHands, makeHand, moveFeet, settleFeet } from './feet.js';
import { judge, KEEPS, SHAKES } from './land.js';
import { nameTrick } from './tricks.js';
import { whyYouFell } from './fall.js';
import {
  addScaled, clamp, copy, cross, dot, flatten, length, mix, qaxis, qbasis, qmul, qnormalize,
  qrotate, qspin, quat, ramp, scale, set, share, toward, turn, vec,
} from './vec.js';

export const GROUND = 0;
export const AIR = 1;
export const DOWN = 2; // fell over

// Height of your middle above the skis.
export const STAND = 0.92;
export const LOW = 0.55;
const SAND_STAND = 0.8; // on sand you ride with your knees bent all the time (Video 3)
const FOLDED = 0.36; // knees in your chest, nothing left to give
const LEG_K = 260;
const LEG_B = 26;
const LEG_MOST = 52; // m/s²: with half a metre of travel this just survives a 2.5 m drop

const PUSH = 1.75; // m/s from one good push at a standstill
const PUSH_TOP = 7.5; // skating gets you no faster than this
const STROKE = 0.62; // seconds between strokes when you keep pushing

const DOWN_TIME = 1.04; // how long you get to watch yourself fall
const FADE = MARKER_TIME - DOWN_TIME - 0.01; // then this long to be back on the marker, with a hair to spare
const AGAIN = 0.35; // after a fall, any button from here on means: again
const COME_ROUND = 90 * RAD; // how far a full wind-up brings the skis round before they leave

const IDLE = 1.4; // on Cruise, this long stopped at the bottom takes you back by itself

const _v = vec();
const _q = quat();
const _g = W.makeSample();
const DOWNWARD = vec(0, -1, 0);
const AHEAD = vec(0, 0, -1);
const UPWARD = vec(0, 1, 0);

export class Skier {
  constructor() {
    this.limit = 'real';
    this.help = 'session';
    this.autoCrouch = false;

    this.tick = 0;
    this.time = 0;
    this.mode = GROUND;
    this.p = vec(); // the middle of you
    this.v = vec();
    this.base = vec(); // the snow between your boots
    this.footing = vec(); // how far the boots still are from there, just after a crooked landing
    this.n = vec(0, 1, 0); // which way the ground faces
    this.f = vec(0, 0, -1); // where the skis point
    this.r = vec(1, 0, 0);
    this.q = quat(); // the whole body
    this.surface = SURFACES.salted;
    this.sand = false;
    this.ski = SKIS.no4;

    this.leg = STAND;
    this.legGoal = STAND;
    this.press = GRAVITY;
    this.swing = 0; // turning speed of the skis, left positive
    this.lean = 0; // to the body's right
    this.leanRate = 0;
    this.leanGoal = 0;
    this.pitch = 0; // what is left of a crooked landing
    this.sway = 0;
    this.shaky = 0; // 1 right after a sketchy one, fading
    this.weight = 0; // tails -1 to tips 1
    this.crouch = 0;
    this.deepest = 0; // how low you were a moment ago, which is what a pop has to spend
    this.tuck = 0;
    this.edgeL = this.edgeR = 0;
    this.loadL = this.loadR = 0.5;
    this.slipL = this.slipR = 0;
    this.looseL = this.looseR = 0;
    this.plow = this.spread = this.hard = this.dig = 0;
    this.splits = 0;
    this.switched = false;
    this.speed = 0;
    this.dragL = this.dragR = 0; // hands on the snow
    this.pivot = 0; // radians of a turn on the spot still to go
    this.ahead = 0; // radians the skis have come round on the last metres before a spin
    this.tired = 0; // edges slipping because the wind-up went on too long
    this.slab = 0; // seconds left on a loose sheet of sand
    this.slabbed = -9;

    this.wind = 0;
    this.windDir = 0;
    this.windTime = 0;
    this.windHeld = -9;
    this.setting = 0; // 0 to 1, committed to a lip
    this.lipIn = Infinity;
    this.edgeAt = -9; // when the boots cross, or crossed, the last edge
    this.gripTop = 0;
    this.primed = false; // squeezed on the ground, so letting go is a pop
    this.byHand = false; // and squeezed on purpose, not just by winding up
    this.spent = false;
    this.popReady = 0; // a pop let go just before the lip, waiting for it
    this.popped = false; // and whether that is the one you just left with
    this.popError = 0;
    this.said = { x: 0, y: 0, size: 0, at: -9 }; // the strongest lean of the last moments
    this.aside = 0; // how long the stick has been held hard to one side

    this.airTime = 0;
    this.landIn = 0;
    this.landedAt = -9;
    this.kneesAt = -9; // when the squeeze that may turn out to be soft knees began
    this.kneesOpen = true;
    this.almost = false; // landed right in every way but the knees
    this.flight = makeFlight();
    this.last = { air: 0, name: '', grade: '', drop: 0, popError: NaN, lipSpeed: 0, degrees: 0, far: 0, load: 0, off: 0 };
    this.grab = [makeHand(), makeHand()]; // left hand, right hand
    this.grabs = []; // names earned in this air
    this.shape = { shifty: 0, spread: 0, daffy: 0 };
    this.feet = { lx: 0, ly: 0, rx: 0, ry: 0 };

    this.downTime = 0;
    this.tumble = vec();
    this.why = '';
    this.cuts = 0; // counts every jump to somewhere else, so nothing is drawn in between
    this.veil = 0; // 1 while the picture is covered on the way back to the marker
    this.going = 0; // seconds left of that trip
    this.next = ''; // where to, if it isn't the marker
    this.toRolling = false;
    this.idle = 0; // seconds stopped with hands still

    this.hands = makeHands();
    this.prev = makePad();
    this.lag = 0;
    this.lastPush = -9;
    this.pushes = 0;
    this.dropHeld = -1;

    this.marker = makeMarker();
    this.seen = makeMarker(); // where you were when you reached for the marker
    this.out = { x: 0, y: 0, z: 0, swing: 0, swingTime: 0.1, leanSpeed: 10 };

    /** Told about everything that happens. The list is in the README. */
    this.on = () => {};
  }

  // -------------------------------------------------------------------------------- places

  /** Stand somewhere, skis on, facing this way. */
  stand(x, z, fx, fz) {
    this.cuts++;
    const g = W.sample(x, z, _g);
    set(this.n, g.nx, g.ny, g.nz);
    set(this.base, x, g.y, z);
    flatten(set(this.f, fx, 0, fz), this.n);
    cross(this.r, this.f, this.n);
    this.surface = g.surface;
    this.sand = g.surface.kind === 'sand';
    this.ski = this.sand ? SKIS.countertop : SKIS.no4;
    this.leg = this.legGoal = this.sand ? SAND_STAND : STAND;
    copy(this.p, this.base);
    addScaled(this.p, this.n, this.leg);
    set(this.v, 0, 0, 0);
    this.mode = GROUND;
    this.press = GRAVITY;
    this.swing = this.lean = this.leanRate = this.leanGoal = this.pitch = this.sway = this.shaky = 0;
    this.weight = this.crouch = this.deepest = this.tuck = this.edgeL = this.edgeR = 0;
    this.slipL = this.slipR = this.looseL = this.looseR = 0;
    this.plow = this.spread = this.splits = this.hard = this.dig = this.dragL = this.dragR = 0;
    this.pivot = this.slab = this.ahead = this.tired = 0;
    this.slabbed = -9;
    this.switched = false;
    this.speed = 0;
    set(this.footing, 0, 0, 0);
    this.wind = this.windTime = this.setting = 0;
    this.windHeld = this.edgeAt = -9;
    this.lipIn = Infinity;
    this.primed = this.byHand = this.spent = false;
    this.gripTop = 0;
    this.popReady = this.popError = 0;
    this.said.size = this.aside = 0;
    this.airTime = this.landIn = 0;
    this.landedAt = this.kneesAt = -9;
    this.almost = false;
    this.idle = 0;
    this.feet.lx = this.feet.ly = this.feet.rx = this.feet.ry = 0;
    clearHands(this);
    qbasis(this.q, this.n, this.f);
  }

  /** Already moving, the way the skis point. */
  roll(vx, vy, vz) {
    set(this.v, vx, vy, vz);
    addScaled(this.v, this.n, -dot(this.v, this.n));
    this.speed = length(this.v);
    this.switched = dot(this.v, this.f) < 0;
  }

  /** Go to a named place and leave the marker there. `rolling` drops you in already moving. */
  goTo(place, rolling = false) {
    W.mendBrink();
    const at = W.PLACES[place];
    const drop = rolling && at.rolling;
    this.stand(drop ? drop.x : at.x, at.z, at.fx, at.fz);
    if (drop) this.roll(this.f.x * drop.speed, this.f.y * drop.speed, this.f.z * drop.speed);
    this.note(this.marker, Boolean(drop));
    this.on('place', place);
  }

  /** Write down where you are and how fast you're going. */
  note(m, rolling) {
    m.x = this.base.x;
    m.y = this.base.y;
    m.z = this.base.z;
    m.fx = this.f.x;
    m.fz = this.f.z;
    m.vx = this.v.x;
    m.vy = this.v.y;
    m.vz = this.v.z;
    m.rolling = rolling && this.speed > 1.5;
    m.set = true;
  }

  /** Fast travel (p.30): covered, moved and standing there, all in under half a second. */
  travel(place) {
    this.next = place;
    this.going = FADE;
    this.toRolling = Boolean(W.PLACES[place].rolling);
    this.on('back');
  }

  backToMarker() {
    if (!this.marker.set || this.going > 0) return;
    this.next = '';
    this.going = FADE;
    this.toRolling = this.marker.rolling;
    this.on('back');
  }

  arrive() {
    if (this.next) {
      this.goTo(this.next, true);
      this.next = '';
    } else {
      W.mendBrink();
      const m = this.marker;
      this.stand(m.x, m.z, m.fx, m.fz);
      if (m.rolling) this.roll(m.vx, m.vy, m.vz);
    }
    this.on('arrive');
  }

  // ---------------------------------------------------------------------------------- step

  step(pad) {
    const dt = STEP;
    this.tick++;
    this.time += dt;
    this.lag = pad.lag;
    const h = readHands(this.hands, pad, this.help, this.autoCrouch, this.mode === AIR);
    this.buttons(pad, h, dt);

    if (this.going > 0) {
      // Cover the picture, move, uncover it. The world holds still for a rolling start.
      const before = this.going;
      this.going = Math.max(0, before - dt);
      const half = FADE * 0.5;
      this.veil = 1 - Math.abs(this.going - half) / half;
      if (before > half && this.going <= half) this.arrive();
      if (this.going === 0) this.veil = 0;
      if (this.going < half && this.toRolling && this.going > 0) {
        copyPad(this.prev, pad);
        return;
      }
    }

    if (this.mode === GROUND) this.groundStep(h, dt);
    else if (this.mode === AIR) this.airStep(h, dt);
    else this.downStep(h, pad, dt);
    copyPad(this.prev, pad);
  }

  buttons(pad, h, dt) {
    const prev = this.prev;
    if (pad.back > 0.5 && prev.back <= 0.5) this.backToMarker();
    // Tap to drop a marker, hold to drop one that remembers how fast you were going. Either way
    // it is the moment you reached for it that counts.
    if (pad.drop > 0.5) {
      if (prev.drop <= 0.5 && this.mode === GROUND) {
        this.note(this.seen, true);
        this.dropHeld = 0;
      } else if (this.dropHeld >= 0) {
        this.dropHeld += dt;
        if (this.dropHeld >= MARKER_HOLD) this.dropMarker(true);
      }
    } else if (this.dropHeld >= 0) this.dropMarker(false);

    if (this.mode === GROUND && pad.push > 0.5 && (prev.push <= 0.5 || this.time - this.lastPush > STROKE)) this.push();
    if (pad.bail > 0.5 && prev.bail <= 0.5 && this.mode !== DOWN && this.going <= 0) this.fall('bail');

    // Stopped at the bottom, hands still: on Cruise you go round again by yourself. Somebody who
    // has never played finds out what this is by doing nothing.
    const still = this.mode === GROUND && this.speed < 0.5 && !h.busy && this.going <= 0;
    this.idle = still && HELP[this.help].pickGrab ? this.idle + dt : 0;
    if (this.idle > IDLE) {
      const m = this.marker;
      if (Math.abs(this.p.x - m.x) + Math.abs(this.p.z - m.z) > 25) this.backToMarker();
    }
  }

  dropMarker(rolling) {
    const m = this.marker;
    Object.assign(m, this.seen);
    m.rolling = rolling && this.seen.rolling;
    this.dropHeld = -1;
    this.on('marker', m.rolling ? 1 : 0);
  }

  /** Tap in rhythm to skate and pole (p.44), or keep holding. Mashing does nothing for you. */
  push() {
    const rhythm = clamp((this.time - this.lastPush) / 0.5, 0.12, 1);
    const way = this.switched && this.speed > 0.6 ? -1 : 1;
    const going = dot(this.v, this.f) * way;
    const worth = PUSH * rhythm * clamp(1 - going / PUSH_TOP, 0, 1);
    addScaled(this.v, this.f, worth * way);
    this.lastPush = this.time;
    this.pushes++;
    this.on('push', worth);
  }

  /** Crouching, leaning and letting go. True at the moment you let go of a crouch. */
  setUp(h, dt) {
    this.crouch = toward(this.crouch, h.squeeze, dt * (h.squeeze > this.crouch ? 5.5 : 6.5));
    this.deepest = Math.max(this.crouch, this.deepest - dt * 1.2);
    if (this.mode === GROUND) this.tuck = toward(this.tuck, this.crouch, dt * 9);
    const grip = h.grip;
    this.gripTop = Math.max(this.gripTop - dt * 0.6, grip);
    let letGo = false;
    // The squeeze that softened a landing isn't the start of the next pop, and neither is a hand
    // that was combing the snow. Let go of it first.
    if (grip < 0.15) this.spent = false;
    if (h.comb !== 0 || (h.sitBack && this.mode === GROUND && this.lipIn > 0.9)) this.spent = true;
    if (grip > 0.3 && !this.spent && this.mode === GROUND) {
      if (!this.primed) this.byHand = false;
      this.primed = true;
      if (Math.max(h.left, h.right) > 0.3) this.byHand = true;
    }
    if (this.primed && this.spent) this.primed = false;
    if (this.primed && grip < this.gripTop * 0.62) {
      letGo = true;
      this.primed = false;
      this.gripTop = grip;
    }

    // Leaning sets the axis of a trick, but the same stick steers. Back or forward is always
    // meant. Sideways only counts with a wind-up, or held hard on purpose, and never on Cruise.
    let x = h.leanX;
    const y = Math.abs(h.leanY) < 0.35 ? 0 : h.leanY;
    this.aside = y === 0 && h.wind === 0 && Math.abs(x) > 0.8 ? this.aside + dt : 0;
    if (y === 0 && h.wind === 0) {
      if (HELP[this.help].pickGrab || this.aside < 0.2) x = 0;
    } else if (Math.abs(x) < (y === 0 ? 0.6 : 0.3)) x = 0;
    // Remember the strongest lean of the last moments: thumbs leave the stick before the trigger.
    const said = this.said;
    const size = Math.hypot(x, y);
    if (size >= said.size || this.time - said.at > 0.13 + this.lag) {
      said.x = x;
      said.y = y;
      said.size = size;
      said.at = this.time;
    }
    return letGo;
  }

  windUp(h, dt) {
    if (h.wind !== 0) {
      if (this.windDir !== h.wind) this.wind = this.windTime = 0;
      this.windDir = h.wind;
      this.wind = Math.min(1, this.wind + dt / WIND_FULL);
      this.windTime += dt;
      this.windHeld = this.time;
    } else if (this.time - this.windHeld > 0.085 + this.lag) {
      // Let go with no jump coming and the skis swing round under you: a half turn on the snow.
      // Let go early before a jump and it unwinds into nothing: a safe straight air (p.53).
      if (this.wind > 0.35 && this.pivot === 0 && !this.byHand && this.lipIn > 0.9 && this.speed > 1) {
        this.pivot = this.windDir * Math.PI;
        this.wind = 0;
        this.on('pivot');
      }
      this.wind = Math.max(0, this.wind - dt * 4);
      this.windTime = 0;
    }
  }

  /**
   * A big spin starts on the snow: wound right up and right down, the skis come round under you
   * on the last metres of the ramp. It is half of the bible's "plus 180 degrees for the wind-up before the
   * lip" (p.47). Lean for a flip, or let go early, and they come back.
   */
  comeRound(dt) {
    const spinning = this.windTime > 0 && this.setting > 0.5 && this.said.size < 0.3 && !this.sand;
    // Only from right down on your heels: with both triggers all the way in.
    const deep = ramp(this.crouch, 0.87, 0.98);
    const goal = spinning ? this.windDir * this.wind * COME_ROUND * deep * ramp(this.lipIn, 0.17, 0.0) : 0;
    if (goal === 0 && this.ahead === 0) return;
    const before = this.ahead;
    this.ahead = spinning ? goal : toward(before, 0, dt * 7);
    turn(this.f, this.n, this.ahead - before);
  }

  kickSlab() {
    this.slab = 3;
    this.slabbed = this.time;
    this.on('slab', 1);
  }

  // -------------------------------------------------------------------------------- ground

  groundStep(h, dt) {
    const { p, v, n, f, r, base, out } = this;
    const help = HELP[this.help];
    const letGo = this.setUp(h, dt);
    this.windUp(h, dt);
    settleFeet(this, dt);
    if (this.crouch > 0.15 || this.wind > 0 || (this.tick & 7) === 0) this.lipIn = this.lookForLip();
    if (this.lipIn < 0.1) this.edgeAt = this.time + this.lipIn;
    this.setting = this.crouch * ramp(this.lipIn, 0.75, 0.45);
    this.shaky = Math.max(0, this.shaky - dt / 0.9);
    // A moment too late to bend your knees is not too late: legs are springs.
    if (this.almost) {
      if (this.time - this.landedAt > 0.15) this.almost = false;
      else if (h.squeeze > 0.05 && this.kneesOpen) {
        this.almost = false;
        this.last.grade = 'stomped';
        this.shaky = 0;
        this.on('knees');
      }
      this.kneesOpen = h.squeeze <= 0.05;
    }

    // Standing about on Cruise and leaning forward: push off for them, in good rhythm.
    if (help.pickGrab && h.weightL > 0.5 && this.crouch < 0.2 && this.speed < 3 && this.time - this.lastPush > STROKE) this.push();

    if (this.sand) onSand(this, h, help, dt, out);
    else onSnow(this, h, help, dt, out);

    // Hands on the snow: squeeze one trigger while leaning that way (p.44).
    const low = Math.abs(this.lean);
    const back = h.sitBack && this.speed > 2 && this.lipIn > 0.9; // p.55, a layback
    const wantL = back || (h.comb < 0 && this.lean < -0.16 && this.speed > 2) ? 1 : 0;
    const wantR = back || (h.comb > 0 && this.lean > 0.16 && this.speed > 2) ? 1 : 0;
    this.dragL = toward(this.dragL, wantL, dt * 5);
    this.dragR = toward(this.dragR, wantR, dt * 5);
    const comb = Math.max(this.dragL, this.dragR);
    if (comb > 0) out.swing *= 1 + 0.16 * comb * Math.min(1, low * 2);

    // Turn the skis, tip the body.
    if (this.pivot !== 0) {
      const go = Math.min(Math.abs(this.pivot), (this.sand ? 4.2 : 7.5) * dt) * Math.sign(this.pivot);
      this.pivot -= go;
      this.swing = go / dt;
      if (Math.abs(this.pivot) < 1e-4) this.pivot = this.swing = 0;
    } else this.swing += (out.swing * (1 - 0.5 * this.shaky) - this.swing) * share(dt, out.swingTime);
    turn(f, n, this.swing * dt);
    this.comeRound(dt);
    const way = this.switched ? -1 : 1;
    const w = out.leanSpeed;
    this.leanRate += ((way * this.leanGoal - this.lean) * w * w - 1.75 * w * this.leanRate) * dt;
    this.lean += this.leanRate * dt;
    this.pitch *= 1 - Math.min(1, dt / 0.13);
    this.sway *= 1 - Math.min(1, dt / 0.16);
    scale(this.footing, 1 - Math.min(1, dt / 0.07));
    const stance = this.sand ? -0.25 : 0;
    this.weight += ((h.weightL + h.weightR) / 2 + stance - this.weight) * share(dt, 0.12);

    // Legs. They hold you up, soak up bumps, and straighten in their own time.
    const want = mix(this.sand ? SAND_STAND : STAND, LOW, this.crouch);
    this.legGoal = toward(this.legGoal, want, dt * (want < this.legGoal ? 2.4 : 1.15));
    if (this.legGoal > this.leg + 0.06) this.legGoal = Math.max(FOLDED, this.leg + 0.06);
    const rise = dot(v, n);
    const strong = LEG_MOST * LIMITS[this.limit].legs;
    this.press = clamp(GRAVITY * n.y + LEG_K * (this.legGoal - this.leg) - LEG_B * rise, 0, strong);

    // Pop. Near a lip it waits for the lip; anywhere else it happens now.
    const popped = letGo && this.crouch > 0.06 ? this.letGoOfCrouch() : 0;

    // Everything that pushes on you.
    const k = length(v) * mix(DRAG_STANDING, DRAG_CROUCHED, this.crouch);
    v.x += (n.x * this.press + out.x - v.x * k) * dt;
    v.y += (n.y * this.press + out.y - v.y * k - GRAVITY) * dt;
    v.z += (n.z * this.press + out.z - v.z * k) * dt;
    this.standStill();

    if (popped > 0) {
      // Away from a lip you push straight off the snow. Pushing straight up would brake you downhill.
      addScaled(v, n, LIMITS[this.limit].pop * popped);
      this.leave(popped);
      return;
    }

    p.x += v.x * dt;
    p.y += v.y * dt;
    p.z += v.z * dt;
    // The jump is cut square, taller than you (p.11). Ski into it and you stop where you are.
    if (W.height(p.x, p.z) > p.y - 0.15) {
      p.x -= v.x * dt;
      p.z -= v.z * dt;
      const hard = this.speed > 1.5;
      v.x *= -0.2;
      v.z *= -0.2;
      if (hard) this.fall('wall');
      return;
    }

    // Where are the boots now? Straight down through the soles onto the ground.
    const oldY = base.y;
    let leg = this.leg + rise * dt;
    let g = _g;
    for (let i = 0; i < 2; i++) {
      base.x = p.x - n.x * leg;
      base.z = p.z - n.z * leg;
      g = W.sample(base.x, base.z, _g);
      leg += (p.y - n.y * leg - g.y) * g.ny;
    }
    if (g.y - oldY > Math.hypot(v.x, v.z) * dt * 2.4 + 0.02 && this.speed > 1) {
      this.fall('wall');
      return;
    }

    // Is the ground dropping away faster than legs can follow?
    set(_v, g.nx, g.ny, g.nz);
    if (leg > 1.06 || (dot(v, _v) > 0.95 && leg > this.legGoal - 0.02)) {
      this.leave(0);
      return;
    }

    base.y = g.y;
    copy(n, _v);
    flatten(f, n);
    cross(r, f, n);
    this.leg = Math.max(FOLDED, leg);
    copy(p, base);
    addScaled(p, n, this.leg);
    this.surface = g.surface;
    this.sand = g.surface.kind === 'sand';

    const forward = dot(v, f);
    this.speed = Math.hypot(forward, dot(v, r));
    if (this.speed > 1.2) this.switched = forward < (this.switched ? 0.3 : -0.3);

    // The body leans on its feet; whatever a crooked landing left behind fades out.
    const wobble = this.shaky * 0.16 * Math.sin(this.time * 15.7);
    qbasis(this.q, n, f);
    qaxis(_q, f.x, f.y, f.z, this.lean + this.sway + wobble);
    qmul(this.q, _q, this.q);
    qaxis(_q, r.x, r.y, r.z, -this.pitch);
    qmul(this.q, _q, this.q);

    // Hit the brink slowly and it crumbles under you. Hit it fast and it throws you (p.50).
    if (this.sand && this.speed < 3.2 && this.speed > 0.2 && W.onBrink(base.x, base.z)) {
      if (W.crumble(base.z, dt * 2.2) < 1) this.on('crumble', 1 - this.speed / 3.2);
      this.slab = Math.max(this.slab, 0.9); // and the falling sand takes you with it
    }

    if (this.sand && this.dig > 0.82) {
      this.buryTips(h);
      return;
    }
    this.splits = this.spread > 0.93 && this.speed > 4 && !this.sand ? this.splits + dt : 0;
    if (this.splits > 0.7) {
      this.fall('splits');
      return;
    }
    const tree = W.treeAt(p.x, p.z, 0.24);
    if (tree) this.hitTree(tree);
  }

  /** Nobody slides off while standing about. A push or a proper slope gets you going. */
  standStill() {
    const { v, n } = this;
    if (this.speed > 0.35 || length(v) > 0.4 || this.time - this.lastPush < 0.4) return;
    const downhill = Math.hypot(n.x, n.z); // sine of the slope
    if (downhill < (this.sand ? 0.34 : 0.2) || Math.abs(this.f.x * n.x + this.f.z * n.z) < 0.1) {
      const c = dot(v, n);
      set(v, n.x * c, n.y * c, n.z * c);
    }
  }

  /** Seconds until the ground falls away in front of you, or Infinity. */
  lookForLip() {
    const { v, base } = this;
    if (Math.hypot(v.x, v.z) < 2) return Infinity;
    // Go along the path in fiftieths of a second. As soon as the ground four steps on lies clearly
    // under where you would fly to, there is an edge in between.
    const lag = 0.02;
    const sx = v.x * lag;
    const sz = v.z * lag;
    let x = base.x;
    let z = base.z;
    let y0 = W.height(x - sx, z - sz);
    let y1 = base.y;
    let y2 = W.height(x + sx, z + sz);
    let y3 = W.height(x + 2 * sx, z + 2 * sz);
    let y4 = W.height(x + 3 * sx, z + 3 * sz);
    let y5 = W.height(x + 4 * sx, z + 4 * sz);
    const fall = 0.5 * GRAVITY * (4 * lag) * (4 * lag);
    for (let i = 0; i < 56; i++) {
      const slope = y1 - y0;
      if (y1 + slope * 4 - fall - y5 > 0.045) return i * lag + this.findEdge(x, z);
      x += sx;
      z += sz;
      y0 = y1;
      y1 = y2;
      y2 = y3;
      y3 = y4;
      y4 = y5;
      y5 = W.height(x + 4 * sx, z + 4 * sz);
    }
    return Infinity;
  }

  /** The edge itself: the first place from here where the ground bends away faster than you fall. */
  findEdge(x, z) {
    const { v } = this;
    const fine = 0.004;
    let a = W.height(x - v.x * fine, z - v.z * fine);
    let b = W.height(x, z);
    for (let i = 0; i < 24; i++) {
      const c = W.height(x + v.x * fine * (i + 1), z + v.z * fine * (i + 1));
      if (a + c - 2 * b < -1.2 * GRAVITY * fine * fine) return (i + 0.5) * fine;
      a = b;
      b = c;
    }
    return 0.08;
  }

  /** p.51: bury both tips on purpose at the bottom of a face and all your speed goes over. */
  buryTips(h) {
    if ((h.weightL + h.weightR) / 2 < 0.7 || this.speed < 7) {
      this.fall('tips');
      return;
    }
    const { v, f } = this;
    const speed = dot(v, f);
    addScaled(v, f, -speed * 0.45);
    v.y += Math.min(6.5, Math.abs(speed) * 0.45);
    this.flight.trip = true;
    this.leave(1);
    this.on('trip');
  }

  hitTree(tree) {
    const { v, p } = this;
    const dx = p.x - tree.x;
    const dz = p.z - tree.z;
    const l = Math.hypot(dx, dz) || 1;
    const into = -(v.x * dx + v.z * dz) / l;
    if (into <= 0) return;
    const back = into > 2.6 ? 1.25 : 1;
    v.x += (dx / l) * into * back;
    v.z += (dz / l) * into * back;
    if (into > 2.6) this.fall('tree');
  }

  // ----------------------------------------------------------------------------------- pop

  /** How long around the lip still counts as perfect, at this speed. */
  popWindow() {
    return Math.max(POP_PERFECT, POP_REACH / Math.max(2, this.speed));
  }

  /** On Cruise thumbs that miss the lip by a bit still get half a pop out of it. */
  popFloor() {
    return HELP[this.help].pickGrab ? 0.5 * this.popStrength() : 0;
  }

  popStrength() {
    return 0.25 + 0.75 * ramp(this.deepest, 0.05, 0.85); // even a quick tap gives something
  }

  /** Let go on the ground. Returns how hard to hop right now, or 0 if it waits for the lip. */
  letGoOfCrouch() {
    const past = this.time - this.edgeAt; // over a round edge the boots cross it before they lift
    const lip = past >= 0 && past < 0.08 ? -past : this.lipIn;
    if (!this.byHand && lip > 0.9) return 0; // the knees only bent for a wind-up
    const strength = this.popStrength();
    const ahead = lip + this.lag; // by the picture they saw, the lip was this far off
    const early = ahead - this.popWindow();
    const calm = HELP[this.help].pickGrab; // Cruise doesn't hop about on the way up to a lip
    if (early <= POP_EARLY || (calm && lip < 1.2)) {
      // Early costs direction (p.44): legs that straighten before the last, steepest metre of the
      // kicker push you flat instead of up.
      const worth = early <= 0 ? 1 : Math.max(0, 0.95 - 0.91 * (early / POP_EARLY));
      this.popReady = Math.max(this.popFloor(), strength * worth);
      this.popError = -ahead;
      return 0;
    }
    if (this.lipIn < 0.45) this.popError = -ahead; // so the lip can say you were early
    const room = ramp(lip, 0.25, 0.7); // closer than that there is no time to hop, only to stand up
    // There is nothing to push against in sand that is falling away.
    return strength * room * (this.sand && W.onBrink(this.base.x, this.base.z) ? 1 - W.slump.amount : 1);
  }

  /** Leave the ground. `popped` is how hard you just hopped, 0 if the ground ran out. */
  leave(popped) {
    const a = this.flight;
    const help = HELP[this.help];
    const lim = LIMITS[this.limit];
    const { v } = this;
    a.lipSpeed = this.speed;
    a.window = this.popWindow();
    a.popped = popped > 0;
    a.popError = a.popped && this.popError < 0 ? this.popError : NaN;
    a.drift = 0;
    this.popped = !a.popped && this.popReady > 0; // the pop that waited for this lip
    if (this.popped) {
      popped = this.popReady;
      a.popped = true;
      a.popError = this.popError;
      const early = -a.popError - a.window;
      if (early > 0) {
        const flat = Math.min(help.landing === 25 ? 2 : 3.4, (57.3 * this.speed * early) / 16) * RAD;
        const level = Math.hypot(v.x, v.z);
        const k = Math.cos(Math.atan2(v.y, level) - flat) / Math.cos(Math.atan2(v.y, level));
        v.x *= k;
        v.z *= k;
        a.drift = Math.min(help.landing === 25 ? 4 : 9, early * 90) * RAD; // tips come up
      }
      v.y += lim.pop * popped;
    } else if (!a.popped) {
      a.popError = this.popError < 0 ? this.popError : NaN;
    }
    this.popReady = this.popError = 0;

    a.vault = a.popped && !a.trip && this.time - this.lastPush < 0.16 && this.lipIn > 0.7;
    if (a.vault) v.y += 1.9; // up on the pole, with both skis hanging
    a.switched = this.switched;

    // Spin comes from the shoulders, and only if they are still wound at the lip. Let go on the
    // way up the ramp and it's a hop: your mind has changed, and nothing gets thrown (p.53).
    const onTheRamp = popped > 0 && !this.popped && this.lipIn < 1;
    const held = !onTheRamp && this.time - this.windHeld <= 0.085 + this.lag;
    const said = this.said;
    const fresh = !onTheRamp && this.time - said.at < 0.14 + this.lag;
    a.throw.wind = held ? this.wind * this.windDir : 0;
    a.throw.time = this.windTime;
    a.throw.x = fresh && !a.trip ? said.x : 0;
    a.throw.y = a.trip ? 1 : fresh ? said.y : 0;
    a.throw.set = a.trip ? 1 : ramp(Math.max(popped, this.crouch), 0.1, 0.5);
    a.ahead = this.ahead; // how far the skis already came round on the snow
    this.ahead = 0;
    this.mode = AIR;
    this.wind = this.windTime = this.setting = this.tired = 0;
    this.lipIn = Infinity;
    // Nothing touches the ground any more.
    this.press = this.slipL = this.slipR = this.looseL = this.looseR = 0;
    this.hard = this.dig = this.slab = 0;
    clearHands(this);
    set(this.footing, 0, 0, 0);
    takeOff(this, a);
    this.lean = this.leanRate = this.pitch = this.sway = 0;
    this.on('takeoff', popped, a.popError);
    if (popped > 0) this.on('pop', popped, this.judgedPop());
  }

  /**
   * The pop error on the scale everybody else uses, where 0.05 is the edge of perfect. A hop with
   * no lip under it is neither early nor late, and nothing to celebrate either.
   */
  judgedPop() {
    const { popError, window } = this.flight;
    return Number.isNaN(popError) ? 0.1 : (popError * POP_PERFECT) / window;
  }

  /** Let go after the lip. Fine at first, then late costs height (p.44). */
  popLate() {
    const a = this.flight;
    const t = this.airTime - this.lag;
    const late = t - a.window;
    if (a.popped || a.trip || late > POP_LATE) return;
    const worth = late <= 0 ? 1 : 0.94 * (1 - late / POP_LATE);
    const strength = Math.max(this.popFloor(), this.popStrength() * worth);
    this.v.y += LIMITS[this.limit].pop * strength;
    a.popped = true;
    a.popError = t;
    if (late > 0) a.drift = -Math.min(6, late * 30) * RAD; // tips sink
    lateThrow(this, a);
    this.on('pop', strength, this.judgedPop());
  }

  // ----------------------------------------------------------------------------------- air

  airStep(h, dt) {
    const a = this.flight;
    if (h.squeeze > 0.05 && this.kneesOpen) this.kneesAt = this.time;
    this.kneesOpen = h.squeeze <= 0.05;
    if (this.setUp(h, dt)) this.popLate();
    flyStep(this, a, h, dt);
    moveFeet(this, h, dt);
    this.speed = length(this.v);
    const flat = 1 - Math.min(1, dt * 9); // the skis level out, the feet come together
    this.edgeL *= flat;
    this.edgeR *= flat;
    this.plow *= flat;
    this.spread *= flat;
    this.dragL = toward(this.dragL, 0, dt * 5);
    this.dragR = toward(this.dragR, 0, dt * 5);

    // The skis, seen from the body: straight down the legs.
    const { p, base, q } = this;
    qrotate(_v, q, DOWNWARD);
    base.x = p.x + _v.x * this.leg;
    base.y = p.y + _v.y * this.leg;
    base.z = p.z + _v.z * this.leg;
    const g = W.sample(base.x, base.z, _g);
    const gap = (base.y - g.y) * g.ny;
    const body = (p.y - W.height(p.x, p.z)) * g.ny;
    const falling = this.v.x * g.nx + this.v.y * g.ny + this.v.z * g.nz < 0.2;
    if ((gap <= 0 || body < 0.42) && falling) this.touchDown(g, h);
    else if (this.airTime > 9) this.fall('lost');
    else {
      const tree = W.treeAt(p.x, p.z, 0.24);
      if (tree && p.y - tree.y < tree.height) this.hitTree(tree);
    }
  }

  touchDown(g, h) {
    const a = this.flight;
    const m = measureLanding(this, a, g);
    const s = g.surface;
    const sand = s.kind === 'sand';
    const j = judge(this, m, s);
    const real = this.airTime > 0.42 || m.drop > 0.6; // anything less is a hop

    const last = this.last;
    last.air = this.airTime;
    last.drop = m.drop;
    last.popError = a.popError;
    last.lipSpeed = a.lipSpeed;
    last.far = Math.hypot(this.p.x - a.x, this.p.z - a.z);
    last.degrees = Math.round(Math.abs(a.dips) + Math.abs(a.turns));
    last.load = j.load;
    last.off = j.off;

    if (j.kind && (real || (j.kind === 'tilt' && j.off > 2))) {
      this.fall(j.kind, m);
      return;
    }

    // Down on your feet. Soft ground takes the first part of the hit.
    const { v, n, f, r, p, base } = this;
    set(n, g.nx, g.ny, g.nz);
    const down = -dot(v, n);
    if (down > 0) addScaled(v, n, down * (1 - Math.sqrt(Math.min(1, 2.5 / s.absorbs))));
    qrotate(_v, this.q, AHEAD);
    if (Math.abs(dot(_v, n)) < 0.985) copy(f, _v);
    flatten(f, n);
    cross(r, f, n);
    // Come down crooked and the boots are not under you yet. The body stays where it is; the
    // feet get there over the next tenth of a second.
    const { footing } = this;
    copy(footing, base);
    let leg = clamp((p.y - W.height(p.x, p.z)) * n.y, FOLDED, 1.02);
    for (let i = 0; i < 3; i++) {
      base.x = p.x - n.x * leg;
      base.z = p.z - n.z * leg;
      W.sample(base.x, base.z, g);
      leg += (p.y - n.y * leg - g.y) * g.ny;
    }
    base.y = g.y;
    set(n, g.nx, g.ny, g.nz);
    flatten(f, n);
    cross(r, f, n);
    set(footing, footing.x - base.x, footing.y - base.y, footing.z - base.z);
    this.leg = clamp(leg, FOLDED, 1.02);
    this.legGoal = this.leg;
    copy(p, base);
    addScaled(p, n, this.leg);
    this.surface = g.surface;
    this.sand = g.surface.kind === 'sand';
    this.switched = m.switched;
    this.pitch = m.pitch * RAD;
    this.sway = m.roll * RAD;
    this.lean = this.leanRate = this.swing = this.pivot = 0;

    // Small touches on the way over a bump are not landings.
    const grade = real ? j.grade : '';
    const keeps = KEEPS[grade] * (1 - 0.25 * Math.sin(Math.abs(m.heading) * RAD)) * (sand ? 0.95 : 1);
    this.shaky = SHAKES[grade];
    const keep = dot(v, n);
    v.x = (v.x - n.x * keep) * keeps + n.x * keep;
    v.y = (v.y - n.y * keep) * keeps + n.y * keep;
    v.z = (v.z - n.z * keep) * keeps + n.z * keep;
    this.mode = GROUND;
    this.press = LEG_MOST * 0.6;
    this.primed = false;
    this.spent = true;
    this.gripTop = h.grip;
    this.popReady = this.popError = 0;
    this.said.size = 0;
    this.landedAt = this.time;
    this.speed = Math.hypot(dot(v, f), dot(v, r));
    if (grade === 'hand drag') {
      if (m.roll < 0) this.dragL = 1;
      else this.dragR = 1;
    }
    last.grade = grade;
    last.name = real ? nameTrick(a, this.grabs, this.shape) : '';
    this.almost = real && j.almost;
    a.trip = false;
    if (sand && m.drop > 1.6 && Math.hypot(n.x, n.z) > 0.5 && this.time - this.slabbed > 4) this.kickSlab();
    this.on('land', m.drop, grade, last.name);
  }

  // ---------------------------------------------------------------------------------- down

  fall(kind, m) {
    if (this.mode === DOWN) return;
    const a = this.flight;
    this.why = whyYouFell(kind, this, a, m);
    this.last.grade = 'crash';
    this.last.name = '';
    this.mode = DOWN;
    this.downTime = 0;
    a.trip = false;
    // Whatever you were doing keeps going, and the ground adds some of its own.
    const roll = clamp(length(this.v) * 0.55, 1.5, 9);
    cross(this.tumble, UPWARD, this.v);
    const l = length(this.tumble);
    if (l > 0.01) {
      const k = ((kind === 'bail' ? 0.35 : kind === 'heading' ? 0.6 : 1) * roll) / l;
      this.tumble.x *= k;
      this.tumble.y *= k;
      this.tumble.z *= k;
    }
    this.tumble.y += (kind === 'heading' ? 5 : 1.6) * (this.pushes & 1 ? 1 : -1);
    const g = W.sample(this.p.x, this.p.z, _g);
    const into = this.v.x * g.nx + this.v.y * g.ny + this.v.z * g.nz;
    clearHands(this);
    this.wind = this.windTime = this.setting = this.tuck = this.shaky = 0;
    this.on('fall', Math.max(0, -into), kind);
  }

  downStep(h, pad, dt) {
    const { p, v, q, tumble, prev } = this;
    this.downTime += dt;
    const k = length(v) * DRAG_STANDING;
    v.x -= v.x * k * dt;
    v.y -= (GRAVITY + v.y * k) * dt;
    v.z -= v.z * k * dt;
    p.x += v.x * dt;
    p.y += v.y * dt;
    p.z += v.z * dt;
    let g = W.sample(p.x, p.z, _g);
    if (g.y - p.y > 0.5) {
      // Ran into something steep, like the side of the jump. Bounce back off it.
      p.x -= v.x * dt * 1.5;
      p.z -= v.z * dt * 1.5;
      v.x *= -0.25;
      v.z *= -0.25;
      g = W.sample(p.x, p.z, _g);
    }
    const gap = (p.y - g.y) * g.ny - 0.3;
    if (gap < 0) {
      p.y = Math.max(p.y - gap / g.ny, g.y + 0.3);
      const into = v.x * g.nx + v.y * g.ny + v.z * g.nz;
      if (into < 0) {
        // Bounce a little, then grind along.
        const back = into < -3 ? 1.22 : 1;
        v.x -= g.nx * into * back;
        v.y -= g.ny * into * back;
        v.z -= g.nz * into * back;
        if (into < -2.5) this.on('thump', -into);
      }
      const speed = length(v);
      const grind = (g.surface.kind === 'sand' ? 0.75 : g.surface.id === SURFACES.powder.id ? 0.62 : 0.4) * GRAVITY * dt;
      const left = Math.max(0, speed - grind) / Math.max(1e-6, speed);
      v.x *= left;
      v.y *= left;
      v.z *= left;
      const calm = Math.exp(-dt / 0.42);
      tumble.x *= calm;
      tumble.y *= calm;
      tumble.z *= calm;
    }
    qspin(q, tumble.x, tumble.y, tumble.z, dt);
    qnormalize(q);
    this.leg = toward(this.leg, 0.62, dt * 2);
    qrotate(_v, q, DOWNWARD);
    this.base.x = p.x + _v.x * this.leg;
    this.base.y = p.y + _v.y * this.leg;
    this.base.z = p.z + _v.z * this.leg;
    this.speed = length(v);
    const pressed = (pad.push > 0.5 && prev.push <= 0.5) || (Math.max(pad.lt, pad.rt) > 0.5 && Math.max(prev.lt, prev.rt) <= 0.5);
    if (this.downTime > DOWN_TIME || (this.downTime > AGAIN && pressed)) this.backToMarker();
  }
}

function makeMarker() {
  return { x: 0, y: 0, z: 0, fx: -1, fz: 0, rolling: false, vx: 0, vy: 0, vz: 0, set: false };
}
