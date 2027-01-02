// The skier: one body on two feet, 240 steps a second (p.22).
//
// This file holds everything there is to know about one skier, and decides which of four things is
// going on: riding (ride.js), flying (jump.js), sliding on a rail (rail.js) or tumbling (tumble.js). How a
// jump is set up is in setup.js, when you let go is in lip.js, and the way back for another try is in marker.js.

import { clearHands, makeHand } from './feet.js';
import { handPlant, kickOver } from './handplant.js';
import { copyPad, makeHands, makePad, readHands } from './hands.js';
import { airStep } from './jump.js';
import { AIR, GROUND, DOWN, RAIL, SAND_STAND, STAND } from './legs.js';
import { holdOn } from './lift.js';
import { arrive, backAlone, backToMarker, dropMarker, FADE, makeMarker, note, travel } from './marker.js';
import { GRAVITY, MARKER_HOLD, SKIS, STEP, SURFACES } from './numbers.js';
import { forgetRail, makeSlide, railStep } from './rail.js';
import { groundStep, kickSlab, push, STROKE } from './ride.js';
import { makeWall } from './steep.js';
import { makeFlight } from './throw.js';
import { meetMovers } from './traffic.js';
import { downStep, fall } from './tumble.js';
import { addScaled, copy, cross, dot, flatten, length, qbasis, quat, set, vec } from './vec.js';
import * as W from './world.js';

export { AIR, DOWN, GROUND, RAIL };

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
    this.footing = vec(); // how far the boots still are from there, just after a crooked landing
    this.n = vec(0, 1, 0); // which way the ground faces
    this.f = vec(0, 0, -1); // where the skis point
    this.r = vec(1, 0, 0);
    this.q = quat(); // the whole body
    this.surface = SURFACES.salted;
    this.sand = false;
    this.under = null; // the moving thing you stand on
    this.met = ''; // the one that ran into you, or what you ran into...
    this.metAt = 0; // ...and how fast, in m/s
    this.wet = 0; // how far you have gone under, 0 to 1 (water.js)...
    this.planes = false; // ...or whether you are fast enough to ride on top...
    this.had = 0; // ...and how fast you were, in m/s
    this.brushed = -9; // when you last touched the branches of a tree
    this.gust = 0; // how hard the wind blows, 0 to 1
    this.wonAt = -9; // when you last banked a combination to be proud of (score.js)
    this.rush = 0; // in flow (score.js): everything goes a fifth faster at 1, the first level, and half as fast again at 2.5, the fourth...
    this.quick = 1; // ...and how much faster you are going because of it right now (rush.js)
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
    this.steep = 0; // how much of a wall you are on, 0 to 1 (steep.js)
    this.wall = makeWall(); // and which way it rises
    this.pumped = 0; // what its bend has pressed into your legs, 0 to 1
    this.bend = 0; // and how hard it presses right now, in m/s²
    this.piped = false; // inside a pipe, which runs the way `flow` says
    this.flow = { fx: 0, fz: 0, s: 0, long: 0, tall: 1 };
    this.tuck = 0;
    this.edgeL = this.edgeR = 0;
    this.loadL = this.loadR = 0.5;
    this.slipL = this.slipR = 0;
    this.looseL = this.looseR = 0;
    this.plow = this.spread = this.hard = this.dig = 0;
    this.pressing = 0; // up on one end of your skis (press.js): 1 on the tips, -1 on the tails...
    this.pressed = 0; // ...for so many seconds...
    this.pressFor = 0; // ...and for so long both sticks have been asking for it
    this.pressOld = 0; // they are still held from before a landing (1), or from a press that is over (2)
    this.slashed = 0; // seconds of this slash, and for a third of a second more after it...
    this.slashAt = -9; // ...and when the skis last lay across
    this.halves = this.pivotWay = 0; // half turns on the snow, one right after the other, and which way...
    this.pivotAt = -9; // ...and when the last of them was still going on
    this.splits = 0;
    this.switched = false;
    this.speed = 0;
    this.dragL = this.dragR = 0; // hands on the snow
    this.pivot = 0; // radians of a turn on the spot still to go
    this.ahead = 0; // radians the skis have come round on the last meters before a spin
    this.heels = 0; // how far down on your heels you are, or were a moment ago, 0 to 1
    this.heelsAt = -9;
    this.tired = 0; // edges slipping because the wind-up went on too long
    this.butter = 0; // spinning on one end of your skis, on the crest of a dune or out of a press: 1 to the left, -1 to the right
    this.buttered = 0; // for how long
    this.round = 0; // and how far, in radians
    this.combed = 0; // seconds that one hand has been on the ground
    this.kick = 0; // pushing off to go over that hand: -1 the left one, 1 the right one...
    this.kickedAt = -9; // ...since when
    this.slab = 0; // seconds left on loose sand
    this.carpet = false; // a whole sheet of it that you kicked loose yourself (p.51)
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
    this.bothAt = -9; // when both triggers were last down together
    this.spent = false;
    this.popReady = 0; // a pop let go just before the lip, waiting for it
    this.popped = false; // and whether that is the one you just left with
    this.popError = 0;
    this.said = { x: 0, y: 0, size: 0, at: -9 }; // the strongest lean of the last moments
    this.aside = 0; // how long the stick has been held hard to one side
    this.goes = 0; // and how long forward
    this.tapped = false; // the crouch that was a tap at the edge
    this.trips = 0; // back to the marker without a single flight in between
    this.flown = false; // whether there was one
    this.onMarker = false; // came back to this marker at least once

    this.airTime = 0;
    this.landIn = 0;
    this.landedAt = -9;
    this.give = 0; // how much of a landing it was, 0 to 1
    this.kneesAt = -9; // when the squeeze that may turn out to be soft knees began
    this.kneesOpen = true;
    this.almost = false; // landed right in every way but the knees
    this.flight = makeFlight();
    this.slide = makeSlide(); // on a rail
    this.last = { air: 0, name: '', grade: '', drop: 0, popError: NaN, lipSpeed: 0, degrees: 0, far: 0, load: 0, off: 0 };
    this.grab = [makeHand(), makeHand()]; // left hand, right hand
    this.grabs = []; // names earned in this air
    this.shape = { shifty: 0, spread: 0, daffy: 0 };
    this.feet = { lx: 0, ly: 0, rx: 0, ry: 0 };

    this.downTime = 0;
    this.off = 0; // skis that came off in a fall
    this.bailed = false; // let yourself fall
    this.tumble = vec();
    this.why = '';
    this.cuts = 0; // counts every jump to somewhere else, so nothing is drawn in between
    this.veil = 0; // 1 while the picture is covered on the way back to the marker
    this.going = 0; // seconds left of that trip
    this.next = ''; // where to, if it isn't the marker
    this.booked = ''; // where to, once you have landed
    this.home = 'pour'; // the place you last went to on the map
    this.toRolling = false;
    this.idle = 0; // seconds stopped with hands still
    this.poling = 0; // seconds of getting nowhere with the key held
    this.rest = 0; // seconds since you touched anything
    this.cameAt = 0; // when you last came to the marker

    this.hands = makeHands();
    this.prev = makePad();
    this.lag = 0;
    this.lastPush = -9;
    this.poled = -9; // the last one you pressed yourself
    this.stroke = -9; // the last push that did anything
    this.shove = 0; // m/s that it gives you, spread over a moment
    this.pushes = 0;
    this.dropHeld = -1;

    this.marker = makeMarker();
    this.seen = makeMarker(); // where you were when you reached for the marker
    this.safe = [makeMarker(), makeMarker()]; // the last two places where all was well, the newer one first
    this.safeAt = -9;
    this.dodge = 0; // rad/s that Cruise turns you away from a trunk, left positive...
    this.care = this.careful = 0; // how hard Cruise brakes for you because of what comes next, and how hard it wants to
    this.thick = 0; // ...and how close the trees stand around you, 0 to 1
    this.getUp = false; // on a tour you get up where you fell instead of going back to the marker
    this.out = { x: 0, y: 0, z: 0, swing: 0, swingTime: 0.1, leanSpeed: 10 };

    /** Told about everything that happens. The list is in the README. */
    this.on = () => {};
  }

  /** Stand somewhere, skis on, facing this way. */
  stand(x, z, fx, fz) {
    this.cuts++;
    const g = W.sample(x, z, _g);
    set(this.n, g.nx, g.ny, g.nz);
    set(this.base, x, g.y, z);
    flatten(set(this.f, fx, 0, fz), this.n);
    cross(this.r, this.f, this.n);
    this.surface = g.surface;
    this.under = g.mover;
    this.sand = g.surface.kind === 'sand';
    this.ski = this.sand ? SKIS.countertop : SKIS.no4;
    this.leg = this.legGoal = this.sand ? SAND_STAND : STAND;
    copy(this.p, this.base);
    addScaled(this.p, this.n, this.leg);
    set(this.v, 0, 0, 0);
    this.mode = GROUND;
    this.press = GRAVITY;
    this.swing = this.lean = this.leanRate = this.leanGoal = this.pitch = this.sway = this.shaky = 0;
    this.weight = this.crouch = this.deepest = this.steep = this.pumped = this.bend = this.tuck = this.edgeL = this.edgeR = 0;
    this.slipL = this.slipR = this.looseL = this.looseR = 0;
    this.plow = this.spread = this.splits = this.hard = this.dig = this.dragL = this.dragR = 0;
    this.pivot = this.slab = this.ahead = this.tired = this.shove = this.heels = this.kick = 0;
    this.heelsAt = -9;
    this.pressing = this.pressed = this.pressFor = 0;
    this.pressOld = 0;
    this.slashed = this.halves = 0;
    this.slashAt = this.pivotAt = -9;
    this.butter = this.buttered = this.round = this.combed = this.wet = 0;
    this.flight.hand = 0; // whatever was going on up there is over
    this.flight.trip = false;
    forgetRail(this);
    this.slabbed = -9;
    this.carpet = false;
    this.switched = false;
    this.speed = 0;
    this.quick = 1;
    set(this.footing, 0, 0, 0);
    this.wind = this.windTime = this.setting = 0;
    this.windOld = false;
    this.windHeld = this.edgeAt = -9;
    this.lipIn = Infinity;
    this.primed = this.byHand = this.spent = false;
    this.gripTop = 0;
    this.popReady = this.popError = 0;
    this.said.size = this.aside = this.goes = 0;
    this.tapped = false;
    this.airTime = this.landIn = 0;
    this.landedAt = this.kneesAt = this.bothAt = -9;
    this.give = 0;
    this.almost = false;
    this.idle = this.poling = 0;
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
    const moving = rolling && at.speed > 0;
    const from = moving || !at.gate ? at : at.gate;
    this.home = place;
    this.stand(from.x, from.z, at.fx, at.fz);
    if (moving) this.roll(this.f.x * at.speed, this.f.y * at.speed, this.f.z * at.speed);
    note(this, this.marker, moving);
    this.on('place', place);
  }

  /** Wherever you were on the way to, you aren't going there any more. */
  stay() {
    this.next = this.booked = '';
    this.going = this.veil = 0;
    this.getUp = this.toRolling = false;
    this.dropHeld = -1;
  }

  step(pad) {
    const dt = STEP;
    this.tick++;
    this.time += dt;
    W.clock.t = this.time;
    this.lag = pad.lag;
    const h = readHands(this.hands, pad, this.help, this.autoCrouch, this.mode === AIR);
    this.buttons(pad, h, dt);

    if (this.going > 0) {
      // Cover the picture, move, uncover it. The world holds still for a rolling start.
      const before = this.going;
      this.going = Math.max(0, before - dt);
      const half = FADE * 0.5;
      this.veil = 1 - Math.abs(this.going - half) / half;
      if (before > half && this.going <= half) arrive(this);
      if (this.going === 0) this.veil = 0;
      if (this.going < half && this.toRolling && this.going > 0) {
        copyPad(this.prev, pad);
        return;
      }
    }

    meetMovers(this);
    if (this.mode === GROUND) kickOver(this);
    if (this.mode === GROUND) groundStep(this, h, dt);
    else if (this.mode === AIR) airStep(this, h, dt);
    else if (this.mode === RAIL) railStep(this, h, dt);
    else downStep(this, h, pad, dt);
    if (this.booked && this.mode !== AIR) travel(this, this.booked);
    copyPad(this.prev, pad);
  }

  buttons(pad, h, dt) {
    const prev = this.prev;
    if (pad.back > 0.5 && prev.back <= 0.5) backToMarker(this);
    if (pad.hold > 0.5 && prev.hold <= 0.5) holdOn(this);
    // Tap to drop a marker, hold to drop one that remembers how fast you were going. Either way
    // it is the moment you reached for it that counts.
    if (pad.drop > 0.5) {
      if (prev.drop <= 0.5 && this.mode === GROUND) {
        note(this, this.seen, true);
        this.dropHeld = 0;
      } else if (this.dropHeld >= 0) {
        this.dropHeld += dt;
        if (this.dropHeld >= MARKER_HOLD) dropMarker(this, true);
      }
    } else if (this.dropHeld >= 0) dropMarker(this, false);

    if (this.mode === GROUND && pad.push > 0.5 && (prev.push <= 0.5 || this.time - this.lastPush > STROKE)) {
      // Kicking off while a hand drags takes you over the top of that arm.
      if (prev.push <= 0.5 && handPlant(this)) this.lastPush = this.time;
      else {
        push(this);
        this.poled = this.time;
      }
    }
    if (pad.bail > 0.5 && prev.bail <= 0.5 && this.mode !== DOWN && this.going <= 0) fall(this, 'bail');

    this.rest = h.busy ? 0 : this.rest + dt;
    backAlone(this, h, dt);
  }

  // What others may ask for: the map, the speed test, the sand.

  travel(place) {
    travel(this, place);
  }

  fall(kind) {
    fall(this, kind);
  }

  kickSlab() {
    kickSlab(this);
  }
}
