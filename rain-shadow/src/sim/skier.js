// The skier: one body on two feet, 240 steps a second (p.22).
//
// On the ground the weight rides on springy legs above the boots, and the snow or sand pushes
// back through the skis (snow.js, sand.js). In the air it is a spinning top (air.js). This file
// decides which of those is happening, and what it costs to go from one to the other.

import {
  DRAG_CROUCHED, DRAG_STANDING, GRAVITY, HELP, LIMITS, MARKER_HOLD, MARKER_TIME, POP_EARLY, POP_LATE,
  POP_PERFECT, RAD, STEP, SKIS, SURFACES, WIND_FULL,
} from './numbers.js';
import * as W from './world.js';
import { copyPad, makeHands, makePad, readHands } from './hands.js';
import { onSnow } from './snow.js';
import { onSand } from './sand.js';
import { flyStep, latePop, makeFlight, measureLanding, takeOff, TUCK, SLIM } from './air.js';
import { nameTrick, pickGrab, readGrab } from './tricks.js';
import { whyYouFell } from './fall.js';
import {
  addScaled, clamp, copy, cross, dot, flatten, length, mix, qaxis, qbasis, qcopy, qmul, qnormalize,
  qrotate, qslerp, qspin, quat, ramp, set, share, toward, turn, vec,
} from './vec.js';

export const GROUND = 0;
export const AIR = 1;
export const DOWN = 2; // fell over

// Height of your middle above the skis.
export const STAND = 0.92;
export const LOW = 0.55;
const FOLDED = 0.36; // knees in your chest, nothing left to give
const LEG_K = 260;
const LEG_B = 26;
const LEG_MOST = 52; // m/s²: with half a metre of travel this just survives a 2.5 m drop

const PUSH = 1.75; // m/s from one good push at a standstill
const PUSH_TOP = 7.5; // skating gets you no faster than this

const DOWN_TIME = 1.05; // how long you get to watch yourself fall
const FADE = MARKER_TIME - DOWN_TIME; // then this long to be back on the marker

const _v = vec();
const _q = quat();
const _r = quat();
const _g = W.makeSample();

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
    this.weight = 0; // tails -1 to tips 1
    this.crouch = 0;
    this.tuck = 0;
    this.edgeL = this.edgeR = 0;
    this.loadL = this.loadR = 0.5;
    this.slipL = this.slipR = 0;
    this.looseL = this.looseR = 0;
    this.plow = this.spread = this.hard = this.dig = 0;
    this.switched = false;
    this.speed = 0;
    this.dragL = this.dragR = 0; // hands on the snow
    this.pivot = 0; // radians of a turn on the spot still to go
    this.slab = 0; // seconds left on a loose sheet of sand
    this.slabbed = -9;

    this.wind = 0;
    this.windDir = 0;
    this.windTime = 0;
    this.windHeld = -9;
    this.setting = 0; // 0 to 1, committed to a lip
    this.lipIn = Infinity;
    this.squeezeTop = 0;
    this.primed = false;
    this.spent = false;
    this.popReady = 0; // a pop let go just before the lip, waiting for it
    this.popReadyError = 0;
    this.saidLean = { x: 0, y: 0, size: 0, at: -9 };

    this.airTime = 0;
    this.landIn = 0;
    this.flight = makeFlight();
    this.last = { air: 0, name: '', grade: '', drop: 0, popError: NaN, lipSpeed: 0, degrees: 0, far: 0, squeeze: 0 };
    this.grab = [
      { what: null, held: 0, hold: 0, fresh: false }, // left hand
      { what: null, held: 0, hold: 0, fresh: false }, // right hand
    ];
    this.grabs = []; // names earned in this air
    this.feet = { lx: 0, ly: 0, rx: 0, ry: 0 };

    this.downTime = 0;
    this.tumble = vec();
    this.why = '';
    this.cuts = 0; // counts every jump to somewhere else, so nothing is drawn in between
    this.veil = 0; // 1 while the picture is covered on the way back to the marker
    this.going = 0; // seconds left of that trip
    this.next = ''; // where to, if it isn't the marker
    this.toRolling = false;

    this.hands = makeHands();
    this.pad = makePad();
    this.prev = makePad();
    this.lastPush = -9;
    this.pushes = 0;
    this.dropHeld = -1;

    this.marker = { x: 0, y: 0, z: 0, fx: -1, fz: 0, rolling: false, vx: 0, vy: 0, vz: 0, set: false };
    this.out = { x: 0, y: 0, z: 0, swing: 0, swingTime: 0.1, leanSpeed: 10 };

    /** Told about everything that happens: pop, takeoff, land, fall, push, marker, back, let go. */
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
    copy(this.p, this.base);
    addScaled(this.p, this.n, STAND);
    set(this.v, 0, 0, 0);
    this.mode = GROUND;
    this.leg = this.legGoal = STAND;
    this.press = GRAVITY;
    this.swing = this.lean = this.leanRate = this.leanGoal = this.pitch = this.sway = 0;
    this.weight = this.crouch = this.tuck = this.edgeL = this.edgeR = 0;
    this.slipL = this.slipR = this.looseL = this.looseR = 0;
    this.plow = this.spread = this.hard = this.dig = this.dragL = this.dragR = 0;
    this.pivot = this.slab = 0;
    this.slabbed = -9;
    this.switched = false;
    this.speed = 0;
    this.wind = this.windTime = this.setting = 0;
    this.windHeld = -9;
    this.lipIn = Infinity;
    this.primed = this.spent = false;
    this.squeezeTop = 0;
    this.popReady = this.popReadyError = 0;
    this.saidLean.size = 0;
    this.airTime = 0;
    this.veil = 0;
    qbasis(this.q, this.n, this.f);
    this.clearGrabs();
  }

  /** Go to a named place on the map and leave the marker there. */
  goTo(place) {
    W.mendBrink();
    const at = W.PLACES[place];
    this.stand(at.x, at.z, at.fx, at.fz);
    this.dropMarker(false);
    this.on('place', place);
  }

  dropMarker(rolling) {
    if (this.mode === DOWN) return;
    const m = this.marker;
    m.x = this.base.x;
    m.y = this.base.y;
    m.z = this.base.z;
    m.fx = this.f.x;
    m.fz = this.f.z;
    m.rolling = rolling && this.mode === GROUND && this.speed > 1.5;
    copy(_v, this.v);
    m.vx = _v.x;
    m.vy = _v.y;
    m.vz = _v.z;
    m.set = true;
    this.on('marker', m.rolling ? 1 : 0);
  }

  /** Fast travel (p.30): covered, moved and standing there, all in under half a second. */
  travel(place) {
    this.next = place;
    this.going = FADE;
    this.toRolling = false;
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
      this.goTo(this.next);
      this.next = '';
      this.on('arrive');
      return;
    }
    W.mendBrink();
    const m = this.marker;
    this.stand(m.x, m.z, m.fx, m.fz);
    if (m.rolling) {
      set(this.v, m.vx, m.vy, m.vz);
      this.speed = length(this.v);
      this.switched = dot(this.v, this.f) < 0;
    }
    this.on('arrive');
  }

  // ---------------------------------------------------------------------------------- step

  step(pad) {
    const dt = STEP;
    this.tick++;
    this.time += dt;
    const h = readHands(this.hands, pad, this.help, this.autoCrouch);
    this.buttons(pad, dt);

    if (this.going > 0) {
      // Cover the picture, move, uncover it. The world holds still for a rolling start.
      const before = this.going;
      this.going = Math.max(0, before - dt);
      const half = FADE * 0.5;
      this.veil = 1 - Math.abs(this.going - half) / half;
      if (before > half && this.going <= half) this.arrive();
      if (this.going === 0) this.veil = 0;
      if (this.going < half && this.toRolling) {
        copyPad(this.prev, pad);
        return;
      }
    }

    if (this.mode === GROUND) this.groundStep(h, dt);
    else if (this.mode === AIR) this.airStep(h, dt);
    else this.downStep(dt);
    copyPad(this.prev, pad);
  }

  buttons(pad, dt) {
    const prev = this.prev;
    if (pad.back > 0.5 && prev.back <= 0.5) this.backToMarker();
    // Tap to drop a marker, hold to drop one that remembers how fast you were going.
    if (pad.drop > 0.5) {
      if (prev.drop <= 0.5) this.dropHeld = 0;
      else if (this.dropHeld >= 0) {
        this.dropHeld += dt;
        if (this.dropHeld >= MARKER_HOLD) {
          this.dropMarker(true);
          this.dropHeld = -1;
        }
      }
    } else if (this.dropHeld >= 0) {
      this.dropMarker(false);
      this.dropHeld = -1;
    }
    if (pad.push > 0.5 && prev.push <= 0.5 && this.mode === GROUND) this.push();
    if (pad.bail > 0.5 && prev.bail <= 0.5 && this.mode !== DOWN && this.going <= 0) this.fall('bail');
  }

  /** Tap in rhythm to skate and pole (p.44). Mashing does nothing for you. */
  push() {
    const since = this.time - this.lastPush;
    const rhythm = clamp(since / 0.5, 0.12, 1);
    const way = this.switched && this.speed > 0.6 ? -1 : 1;
    const going = dot(this.v, this.f) * way;
    const worth = PUSH * rhythm * clamp(1 - going / PUSH_TOP, 0, 1);
    addScaled(this.v, this.f, worth * way);
    this.lastPush = this.time;
    this.pushes++;
    this.on('push', worth);
  }

  /** Crouching, letting go, winding up: everything the hands do before a jump. */
  setUp(h, dt) {
    const sq = h.squeeze;
    this.crouch = toward(this.crouch, sq, dt * (sq > this.crouch ? 5.5 : 6.5));
    this.squeezeTop = Math.max(this.squeezeTop - dt * 0.6, sq);
    let letGo = false;
    // The squeeze that softened a landing isn't the start of the next pop. Let go of it first.
    if (sq < 0.15) this.spent = false;
    if (sq > 0.3 && !this.spent) this.primed = true;
    if (this.primed && sq < this.squeezeTop * 0.62) {
      letGo = true;
      this.primed = false;
      this.squeezeTop = sq;
    }
    // Remember the strongest lean of the last tenth of a second, so letting go of everything
    // at the lip still counts as having leaned.
    const said = this.saidLean;
    let leanX = h.leanX;
    if (HELP[this.help].pickGrab && Math.abs(h.leanY) < 0.3 && h.wind === 0) leanX = 0; // just steering
    const size = Math.hypot(leanX, h.leanY);
    const age = this.time - said.at;
    if (size >= said.size || age > 0.13) {
      said.x = leanX;
      said.y = h.leanY;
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
    } else if (this.time - this.windHeld > 0.085) {
      // Let go standing up, with no lip coming, and the skis swing round under you: a half turn
      // on the snow. Let go early before a jump and it unwinds into nothing: a safe straight
      // air (p.53).
      if (this.wind > 0.35 && this.pivot === 0 && this.crouch < 0.25 && this.lipIn > 0.9 && this.speed > 1) {
        this.pivot = this.windDir * Math.PI;
        this.wind = 0;
        this.on('pivot');
      }
      this.wind = Math.max(0, this.wind - dt * 4);
      this.windTime = 0;
    }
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
    if ((this.crouch > 0.15 || this.wind > 0 || (this.tick & 7) === 0)) this.lipIn = this.lookForLip();
    this.setting = this.crouch * ramp(this.lipIn, 0.75, 0.45);

    // Standing about on Cruise and leaning forward: push off for them, in good rhythm.
    if (help.pickGrab && h.weightL > 0.5 && this.crouch < 0.2 && this.speed < 3 && this.time - this.lastPush > 0.6) this.push();

    if (this.sand) onSand(this, h, help, dt, out);
    else onSnow(this, h, help, dt, out);

    // Hands on the snow: squeeze one trigger while leaning that way (p.44).
    const low = Math.abs(this.lean);
    const wantL = h.left > 0.4 && h.right < 0.3 && this.lean < -0.16 && this.speed > 2 ? 1 : 0;
    const wantR = h.right > 0.4 && h.left < 0.3 && this.lean > 0.16 && this.speed > 2 ? 1 : 0;
    this.dragL = toward(this.dragL, wantL, dt * 5);
    this.dragR = toward(this.dragR, wantR, dt * 5);
    const comb = Math.max(this.dragL, this.dragR);
    if (comb > 0) out.swing *= 1 + 0.16 * comb * Math.min(1, low * 2);

    // Turn the skis, tip the body.
    if (this.pivot !== 0) {
      const rate = this.sand ? 4.2 : 7.5;
      const go = Math.min(Math.abs(this.pivot), rate * dt) * Math.sign(this.pivot);
      this.pivot -= go;
      this.swing = go / dt;
      if (Math.abs(this.pivot) < 1e-4) this.pivot = this.swing = 0;
    } else this.swing += (out.swing - this.swing) * share(dt, out.swingTime);
    turn(f, n, this.swing * dt);
    const way = this.switched ? -1 : 1;
    const w = out.leanSpeed;
    this.leanRate += ((way * this.leanGoal - this.lean) * w * w - 1.75 * w * this.leanRate) * dt;
    this.lean += this.leanRate * dt;
    this.pitch *= 1 - Math.min(1, dt / 0.13);
    this.sway *= 1 - Math.min(1, dt / 0.16);
    const stance = this.sand ? -0.25 : 0;
    this.weight += ((h.weightL + h.weightR) / 2 + stance - this.weight) * share(dt, 0.12);

    // Legs. They hold you up, soak up bumps, and straighten on their own time.
    const want = mix(STAND, LOW, this.crouch);
    this.legGoal = toward(this.legGoal, want, dt * (want < this.legGoal ? 2.4 : 1.15));
    if (this.legGoal > this.leg + 0.06) this.legGoal = Math.max(FOLDED, this.leg + 0.06);
    const rise = dot(v, n);
    const strong = LEG_MOST * LIMITS[this.limit].legs;
    const hold = GRAVITY * n.y + LEG_K * (this.legGoal - this.leg) - LEG_B * rise;
    this.press = clamp(hold, 0, strong);

    // Pop. Near a lip it waits for the lip; anywhere else it happens now.
    let popped = 0;
    if (letGo && this.crouch > 0.12) {
      const strength = ramp(this.crouch, 0.05, 0.85);
      if (this.lipIn <= POP_EARLY) {
        // Legs already straightening as the lip arrives have less left to give, and the last,
        // steepest metre of the kicker goes to waste.
        this.popReady = strength * (1 - ramp(this.lipIn, POP_PERFECT, POP_EARLY));
        this.popReadyError = -this.lipIn;
      } else {
        // There is nothing to push against in sand that is falling away.
        const firm = this.sand && W.onBrink(base.x, base.z) ? 1 - W.slump.amount : 1;
        popped = strength * firm;
        this.flight.popError = this.lipIn < 0.6 ? -this.lipIn : 0;
        this.popReadyError = this.lipIn < 0.6 ? -this.lipIn : 0; // so the lip can say you were early
      }
    }

    // Everything that pushes on you.
    const k = length(v) * mix(DRAG_STANDING, DRAG_CROUCHED, this.crouch);
    v.x += (n.x * this.press + out.x - v.x * k) * dt;
    v.y += (n.y * this.press + out.y - v.y * k - GRAVITY) * dt;
    v.z += (n.z * this.press + out.z - v.z * k) * dt;
    this.standStill(h);

    if (popped > 0) {
      v.y += LIMITS[this.limit].pop * popped;
      this.leave(popped);
      return;
    }

    p.x += v.x * dt;
    p.y += v.y * dt;
    p.z += v.z * dt;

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
    const moved = Math.hypot(v.x, v.z) * dt;
    if (g.y - oldY > moved * 2.4 + 0.02 && this.speed > 1) {
      this.fall('wall');
      return;
    }

    // Is the ground dropping away faster than legs can follow?
    set(_v, g.nx, g.ny, g.nz);
    const away = dot(v, _v);
    if (leg > 1.06 || (away > 0.95 && leg > this.legGoal - 0.02)) {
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
    qbasis(this.q, n, f);
    qaxis(_q, f.x, f.y, f.z, this.lean + this.sway);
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
    if (this.spread > 0.93 && this.speed > 4 && !this.sand) {
      this.splits = (this.splits || 0) + dt;
      if (this.splits > 0.7) this.fall('splits');
    } else this.splits = 0;

    const tree = W.treeAt(p.x, p.z, 0.24);
    if (tree) this.hitTree(tree);
  }

  /** Nobody slides off while standing about. A push or a proper slope gets you going. */
  standStill(h) {
    const { v, n } = this;
    if (this.speed > 0.35 || length(v) > 0.4 || this.time - this.lastPush < 0.4) return;
    const downhill = Math.hypot(n.x, n.z); // sine of the slope
    const holds = this.sand ? 0.34 : 0.17;
    if (downhill < holds || Math.abs(this.f.x * n.x + this.f.z * n.z) < 0.1) {
      const c = dot(v, n);
      set(v, n.x * c, n.y * c, n.z * c);
    }
  }

  /** Seconds until the ground falls away in front of you, or Infinity. */
  lookForLip() {
    const { v, base } = this;
    const flat = Math.hypot(v.x, v.z);
    if (flat < 2) return Infinity;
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
    for (let i = 0; i < 40; i++) {
      const slope = y1 - y0;
      if (y1 + slope * 4 - fall - y5 > 0.045) {
        // Found within one step. Narrow it down.
        for (let j = 0; j < 5; j++) {
          const k = j / 5;
          const ax = x + sx * k;
          const az = z + sz * k;
          const ya = W.height(ax, az);
          const yb = W.height(ax + sx * 0.2, az + sz * 0.2);
          if (ya + slope * 0.2 - yb > 0.012) return (i + k + 0.2) * lag;
        }
        return (i + 0.5) * lag;
      }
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

  /** p.51: bury both tips on purpose at the bottom of a face and all your speed goes over. */
  buryTips(h) {
    const meant = (h.weightL + h.weightR) / 2 > 0.7 && this.speed > 7;
    if (!meant) {
      this.fall('tips');
      return;
    }
    const { v, n, f } = this;
    const speed = dot(v, f);
    addScaled(v, f, -speed * 0.45);
    v.y += Math.min(6.5, Math.abs(speed) * 0.45);
    this.flight.trip = true;
    this.leave(1, 0, 1);
    this.on('trip');
  }

  hitTree(tree) {
    const { v, p } = this;
    const dx = p.x - tree.x;
    const dz = p.z - tree.z;
    const l = Math.hypot(dx, dz) || 1;
    const into = -(v.x * dx + v.z * dz) / l;
    if (into > 2.6) {
      v.x += (dx / l) * into * 1.25;
      v.z += (dz / l) * into * 1.25;
      this.fall('tree');
    } else if (into > 0) {
      v.x += (dx / l) * into;
      v.z += (dz / l) * into;
    }
  }

  // ----------------------------------------------------------------------------------- air

  /** Leave the ground. `popped` is how hard you jumped, 0 if you just rode off. */
  leave(popped, forceX, forceY) {
    const a = this.flight;
    a.popped = popped > 0;
    a.lipSpeed = length(this.v);
    if (!a.popped && this.popReady > 0) {
      this.v.y += LIMITS[this.limit].pop * this.popReady;
      popped = this.popReady;
      a.popped = true;
      a.popError = this.popReadyError;
    } else if (!a.popped) a.popError = this.popReadyError < 0 ? this.popReadyError : NaN;
    this.popReady = this.popReadyError = 0;

    const tripped = forceY !== undefined;
    if (!tripped) a.trip = false;
    a.vault = a.popped && this.time - this.lastPush < 0.16 && this.lipIn > 0.7;
    if (a.vault) this.v.y += 1.1;
    a.switched = this.switched;
    a.bailed = false;

    // Spin comes from the shoulders, and only if they are still wound at the lip.
    const held = this.time - this.windHeld <= 0.085;
    const thrown = held ? this.wind * this.windDir : 0;
    if (!held && this.wind > 0.02) a.bailed = true;
    const said = this.saidLean;
    const fresh = this.time - said.at < 0.14;
    const depth = Math.max(popped, this.crouch);
    const leanX = tripped ? 0 : fresh ? said.x : 0;
    const leanY = tripped ? 1 : fresh ? said.y : 0;
    this.mode = AIR;
    this.tuck = this.crouch;
    this.wind = this.windTime = 0;
    this.setting = 0;
    this.lipIn = Infinity;
    this.clearGrabs();
    takeOff(this, a, thrown, leanX, leanY, tripped ? 1 : ramp(depth, 0.1, 0.5));
    this.lean = this.leanRate = this.pitch = this.sway = 0;
    this.on('takeoff', popped, a.popError);
    if (popped > 0) this.on('pop', popped, a.popError);
  }

  airStep(h, dt) {
    const a = this.flight;
    const letGo = this.setUp(h, dt);
    if (letGo && !a.popped && this.airTime < POP_LATE) {
      if (latePop(this, a, ramp(this.crouch, 0.05, 0.85))) this.on('pop', 1 - ramp(this.airTime, POP_PERFECT, POP_LATE), a.popError);
    }
    flyStep(this, a, h, dt);
    this.moveFeet(h, dt);
    this.speed = length(this.v);

    // The skis, seen from the body: straight down the legs.
    const { p, base, q } = this;
    qrotate(_v, q, _down);
    base.x = p.x + _v.x * this.leg;
    base.y = p.y + _v.y * this.leg;
    base.z = p.z + _v.z * this.leg;
    const g = W.sample(base.x, base.z, _g);
    const gap = (base.y - g.y) * g.ny;
    const body = p.y - W.height(p.x, p.z);
    const toward_ = this.v.x * g.nx + this.v.y * g.ny + this.v.z * g.nz;
    if ((gap <= 0 || body * g.ny < 0.42) && toward_ < 0.2) this.touchDown(h, g);
    else if (this.airTime > 9) this.fall('lost');
    else {
      const tree = W.treeAt(p.x, p.z, 0.24);
      if (tree && p.y - tree.y < tree.height) this.hitTree(tree);
    }
  }

  /** In the air each stick is a foot, and a full squeeze is a hand on a ski (p.43). */
  moveFeet(h, dt) {
    const help = HELP[this.help];
    const feet = this.feet;
    const a = this.flight;
    const L = this.grab[0];
    const R = this.grab[1];
    // Still curled up from the run-in is a tuck. A grab is a squeeze you make up here.
    if (h.left < 0.5) L.fresh = true;
    if (h.right < 0.5) R.fresh = true;
    const wantL = h.left > 0.88 && L.fresh;
    const wantR = h.right > 0.88 && R.fresh;
    const airborne = this.airTime > 0.1;

    let whatL = null;
    let whatR = null;
    let lx = h.footLX;
    let ly = h.footLY;
    let rx = h.footRX;
    let ry = h.footRY;
    if (airborne && (wantL || wantR)) {
      if (help.pickGrab) {
        const side = wantL && wantR ? 0 : wantR ? 1 : -1;
        const spin = a.L.y;
        const now = (wantR ? R.what : L.what) || pickGrab(side, spin, a.leanY);
        if (side <= 0) whatL = now;
        if (side >= 0) whatR = now;
        const flipSide = side < 0;
        lx = flipSide ? -now.right[0] : now.left[0];
        ly = flipSide ? now.right[1] : now.left[1];
        rx = flipSide ? -now.left[0] : now.right[0];
        ry = flipSide ? now.left[1] : now.right[1];
      } else if (wantL && wantR) {
        whatL = whatR = readGrab(0, lx, ly, rx, ry);
      } else if (wantR) whatR = readGrab(1, lx, ly, rx, ry);
      else whatL = readGrab(-1, lx, ly, rx, ry);
    } else if (help.airSticks === 1) {
      // One stick, two feet: keep them quiet unless there is a grab.
      lx *= 0.35;
      ly *= 0.35;
      rx *= 0.35;
      ry *= 0.35;
    }
    const k = share(dt, 0.075);
    feet.lx += (lx - feet.lx) * k;
    feet.ly += (ly - feet.ly) * k;
    feet.rx += (rx - feet.rx) * k;
    feet.ry += (ry - feet.ry) * k;
    this.holdGrab(L, whatL, dt);
    this.holdGrab(R, whatR, dt);
  }

  holdGrab(hand, what, dt) {
    if (what) {
      if (hand.what && hand.what !== what && hand.held < 0.2) hand.held = 0;
      hand.what = what;
      hand.hold = toward(hand.hold, 1, dt * 7);
      hand.held += dt;
      if (hand.held > 0.2 && this.grabs[this.grabs.length - 1] !== what.name && this.grabs.length < 3) {
        this.grabs.push(what.name);
        this.on('grab');
      }
    } else {
      hand.hold = toward(hand.hold, 0, dt * 8);
      if (hand.hold === 0) {
        hand.what = null;
        hand.held = 0;
      }
    }
  }

  clearGrabs() {
    for (const hand of this.grab) {
      hand.what = null;
      hand.held = hand.hold = 0;
      hand.fresh = false;
    }
    this.grabs.length = 0;
    this.feet.lx = this.feet.ly = this.feet.rx = this.feet.ry = 0;
  }

  touchDown(h, g) {
    const a = this.flight;
    const lim = LIMITS[this.limit];
    const m = measureLanding(this, a, g);
    const s = g.surface;
    const sand = s.kind === 'sand';

    // Soft knees: a gentle squeeze as you touch buys a quarter more. Still curled up costs you.
    const sq = this.crouch;
    let knees = 1 + 0.25 * ramp(sq, 0.05, 0.25) * (1 - ramp(sq, 0.7, 0.95)) - 0.3 * ramp(this.tuck, 0.85, 1);
    if (HELP[this.help].pickGrab) knees = Math.max(knees, 1.15);
    const takes = s.absorbs * lim.legs * knees;

    const save = lim.save;
    const offHeading = Math.abs(m.heading) / (sand ? save + 12 : save);
    const offTilt = m.tilt / (save * 1.25);
    const offDrop = m.drop / takes;
    const worst = Math.max(offHeading, offTilt, offDrop);
    const real = this.airTime > 0.32 || m.drop > 0.5;

    const last = this.last;
    last.air = this.airTime;
    last.drop = m.drop;
    last.popError = a.popError;
    last.lipSpeed = a.lipSpeed;
    last.far = Math.hypot(this.p.x - a.x, this.p.z - a.z);
    last.squeeze = sq;
    last.degrees = Math.round(Math.abs(a.dips) + Math.abs(a.turns));

    if (worst > 1) {
      const kind = offTilt >= offHeading && offTilt >= offDrop ? 'tilt' : offHeading >= offDrop ? 'heading' : 'drop';
      this.fall(kind, m, takes);
      return;
    }

    // Down on your feet. Soft ground takes the first part of the hit.
    const { v, n, f, r, p, base } = this;
    set(n, g.nx, g.ny, g.nz);
    const down = -dot(v, n);
    const soft = Math.sqrt(Math.min(1, 2.5 / s.absorbs));
    if (down > 0) addScaled(v, n, down * (1 - soft));
    qrotate(_v, this.q, _ahead);
    if (Math.abs(dot(_v, n)) < 0.985) copy(f, _v);
    flatten(f, n);
    cross(r, f, n);
    base.y = g.y;
    this.leg = clamp(dot(set(_v, p.x - base.x, p.y - base.y, p.z - base.z), n), FOLDED, 1.02);
    this.legGoal = this.leg;
    copy(p, base);
    addScaled(p, n, this.leg);
    this.surface = s;
    this.sand = sand;
    this.switched = m.switched;
    this.pitch = m.pitch * RAD;
    this.lean = 0;
    this.sway = m.roll * RAD;
    this.leanRate = 0;
    this.swing = 0;
    // Skis that land crooked scrub speed while they straighten out.
    const scrub = 1 - 0.3 * Math.sin(Math.abs(m.heading) * RAD) - (sand ? 0.05 : 0);
    const keep = dot(v, n);
    v.x = (v.x - n.x * keep) * scrub + n.x * keep;
    v.y = (v.y - n.y * keep) * scrub + n.y * keep;
    v.z = (v.z - n.z * keep) * scrub + n.z * keep;
    this.mode = GROUND;
    this.press = LEG_MOST * 0.6;
    this.tuck = 0;
    this.primed = false;
    this.spent = true;
    this.squeezeTop = sq;
    this.popReady = 0;
    this.saidLean.size = 0;
    const forward = dot(v, f);
    this.speed = Math.hypot(forward, dot(v, r));

    let grade = '';
    let name = '';
    if (real) {
      const off = Math.max(offHeading, offTilt);
      if (off < 0.38 && offDrop < 0.75) grade = 'stomped';
      else if (worst < 0.7) grade = 'clean';
      else if (off < 0.88 && offDrop < 0.95) grade = 'hand drag';
      else grade = 'sketchy';
      const turns = a.turns;
      name = nameTrick(
        {
          switched: a.switched, dir: a.dir, wind: a.wind, leanX: a.leanX, leanY: a.leanY,
          dips: a.dips, turns, trip: a.trip, vault: a.vault,
        },
        this.grabs,
      );
      if (grade === 'hand drag') {
        if (m.roll < 0) this.dragL = 1;
        else this.dragR = 1;
      }
    }
    last.grade = grade;
    last.name = name;
    a.trip = false;
    this.pivot = 0;
    if (sand && m.drop > 1.6 && Math.hypot(n.x, n.z) > 0.5 && this.time - this.slabbed > 4) this.kickSlab();
    this.on('land', m.drop, grade, name);
  }

  // ---------------------------------------------------------------------------------- down

  fall(kind, m, takes) {
    if (this.mode === DOWN) return;
    const a = this.flight;
    this.why = whyYouFell(kind, this, a, m, takes);
    this.last.grade = 'crash';
    this.last.name = '';
    this.mode = DOWN;
    this.downTime = 0;
    a.trip = false;
    // Whatever you were doing keeps going, and the ground adds some of its own.
    const speed = length(this.v);
    const roll = clamp(speed * 0.55, 1.5, 9);
    cross(this.tumble, _worldUp, this.v);
    const l = length(this.tumble);
    if (l > 0.01) {
      const k = (kind === 'bail' ? 0.35 : kind === 'heading' ? 0.6 : 1) * roll / l;
      this.tumble.x *= k;
      this.tumble.y *= k;
      this.tumble.z *= k;
    }
    this.tumble.y += (kind === 'heading' ? 5 : 1.6) * (this.pushes & 1 ? 1 : -1);
    const g = W.sample(this.p.x, this.p.z, _g);
    const into = this.v.x * g.nx + this.v.y * g.ny + this.v.z * g.nz;
    this.clearGrabs();
    this.wind = this.windTime = this.setting = this.tuck = 0;
    this.on('fall', Math.max(0, -into), kind);
  }

  downStep(dt) {
    const { p, v, q, tumble } = this;
    this.downTime += dt;
    const k = length(v) * DRAG_STANDING;
    v.x -= v.x * k * dt;
    v.y -= (GRAVITY + v.y * k) * dt;
    v.z -= v.z * k * dt;
    p.x += v.x * dt;
    p.y += v.y * dt;
    p.z += v.z * dt;
    const g = W.sample(p.x, p.z, _g);
    const gap = (p.y - g.y) * g.ny - 0.3;
    if (gap < 0) {
      p.y -= gap / g.ny;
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
    qrotate(_v, q, _down);
    this.base.x = p.x + _v.x * this.leg;
    this.base.y = p.y + _v.y * this.leg;
    this.base.z = p.z + _v.z * this.leg;
    this.speed = length(v);
    if (this.downTime > DOWN_TIME) this.backToMarker();
  }
}

const _down = vec(0, -1, 0);
const _ahead = vec(0, 0, -1);
const _worldUp = vec(0, 1, 0);
export { TUCK, SLIM };
