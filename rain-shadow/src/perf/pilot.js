// The skier in the speed test (p.23): "Record the controls of a single 60-second run with
// everything in it: a fast groomer, trees, a big jump and a hard stop. Play it back after every
// change."
//
// A recording of buttons would miss the jump the first time anybody tunes the snow, so this is a
// pilot instead: 240 times a second it looks at the skier and presses what a good one would press.
// It never looks at the clock or the screen, so the run is the same every time, to the last bit, at
// any frame rate and on any machine whose browser does its sums the same way.
//
//   Button Shack: linked turns, slower, through the trees, more turns, slower again
//   Pour:         a perfect pop, one full spin, a hard stop
//   Pour again:   from the marker it dropped on the way in, a straight air with a hand on the ski
//   Short Shift:  back flips until the minute is over, so sand is in it too

import { AIR, DOWN, GROUND } from '../sim/skier.js';
import { DRAG_STANDING, GRAVITY, RAD, STEP, SURFACES } from '../sim/numbers.js';
import { SLIM, TUCK } from '../sim/air.js';
import * as Pour from '../sim/pour.js';
import * as W from '../sim/world.js';
import { clamp, length, ramp } from '../sim/vec.js';

export const RUN = 60; // seconds

const LIP = Pour.LIP.s; // meters down the hill from Button Shack
const GATE = Pour.GATE.s;
const LONG = Math.ceil(LIP) + 2;
const TREES = W.TREES.filter((t) => -t.x > 5 && -t.x < GATE && Math.abs(-t.z - Pour.center(-t.x)) < Pour.GROOMED_HALF - 2);
const TREES_FROM = Math.min(...TREES.map((t) => -t.x)) - 6;
const TREES_TO = Math.max(...TREES.map((t) => -t.x)) + 4;

// Speeds in m/s. The bible gives the one that matters: 52 km/h at the lip (p.36).
const THROUGH_TREES = 10;
const OVER_GATE = 5;
const AT_LIP = 52 / 3.6;

// What it does with each air. `turn` is how many degrees to bring round, `wind` seconds of winding up.
const PLAN = [{ turn: 360, wind: 0.3 }, { grab: true }, { turn: 360, back: true }];

/** `s` is a new skier standing at Button Shack. */
export function makePilot(s) {
  // Cruise, because it gives the most help with landings (p.45).
  s.help = 'cruise';
  s.limit = 'real';
  s.autoCrouch = false;

  const line = drawLine();
  const runIn = findSpeeds();
  const seen = { trees: 0, jumps: 0, flips: 0, stops: 0, falls: 0 }; // what the run had in it so far
  const names = []; // of the tricks it landed
  // The steps at which something typical is in the picture. The speed test goes back to these.
  const moments = { trees: 0, landing: 0, sand: 0 };
  let tick = 0;
  let leg = 0; // which line of the plan
  let landed = -1; // seconds since the last landing, or -1 before the jump
  let resting = 0; // seconds since the hard stop
  let holding = 0; // steps the marker button has been down
  let was = GROUND; // the skier's mode one step ago
  let hash = 0x811c9dc5;

  // ------------------------------------------------------------------------------ down the run

  /** Follow a line down the hill: where it goes next, how far off it you are, which way you point. */
  function follow(pad) {
    const down = -s.base.x;
    const v = Math.max(4, s.speed);
    const soon = down + v * 0.18; // a ski answers about this many seconds late
    const heading = Math.atan2(-s.v.z - s.f.z * 2, -s.v.x - s.f.x * 2);
    let bend = curve(line, soon); // one over the radius of the turn, right positive
    bend += (7.6 / v) * (Math.atan(slope(line, soon)) - heading);
    bend += (17 / (v * v)) * (read(line, down) + s.base.z);
    // Never ask for more than about 1 g sideways: groomed snow holds nearly twice that.
    const most = 10 / (v * v);
    bend = clamp(bend, -most, most);
    // All the way over, a ski turns in a circle of 6.8 m, and the last bit of edge does the most (snow.js).
    pad.lx = clamp(Math.sign(bend) * Math.pow(Math.abs(bend) * 6.8, 0.83), -1, 1);
  }

  /** How fast is fast enough here? Slow before the trees, and at the gate above Pour. */
  function limit(down) {
    if (down > GATE) return read(runIn, down) + 0.4;
    const gate = Math.sqrt(OVER_GATE ** 2 + 4.6 * (GATE - down));
    if (down > TREES_TO) return gate;
    return Math.min(gate, Math.sqrt(THROUGH_TREES ** 2 + 3.2 * Math.max(0, TREES_FROM - down)));
  }

  function descend(pad) {
    const down = -s.base.x;
    const most = limit(down);
    follow(pad);
    if (edgeIn() < 0.8) return;
    if (s.speed > most && !(down > TREES_FROM && Math.abs(pad.lx) > 0.24)) {
      // Straight back is a snowplow. With more than a little steering it would be a hockey stop.
      pad.ly = -clamp((s.speed - most) * 1.2, 0, 1);
      pad.lx = clamp(pad.lx, -0.24, 0.24);
    } else if (s.speed < Math.min(6, most - 0.8) && s.time - s.lastPush > 0.5) pad.push = 1;
  }

  // -------------------------------------------------------------------------------- the jump

  /** Seconds until the edge of the lip or the brink. */
  function edgeIn() {
    return (s.base.x - (leg < 2 ? W.POUR.lipX : W.SHIFT.brinkX)) / Math.max(2, -s.v.x);
  }

  /** Get small, wind up or lean, and let go of everything on the lip. */
  function setUp(pad, trick) {
    const left = edgeIn();
    if (left > 0.7) return;
    if (left > 0.012) pad.lt = pad.rt = 0.95;
    if (trick.wind && left < trick.wind) pad.lb = 1;
    if (left < 0.3) pad.lx = 0; // feet quiet
    if (trick.back && left < 0.25) pad.ly = -1;
  }

  /**
   * "If you are early, open up. If you are late, stay small." (p.44) So it stays small until opening
   * up would bring it round just as it touches down.
   */
  function fly(pad, trick) {
    const a = s.flight;
    const left = s.landIn;
    if (!a.popped && s.airTime < 0.05) return; // letting go is the pop
    if (left < 0.2) pad.lt = pad.rt = 0.4; // soft knees
    else if (trick.turn) {
      const speed = (length(a.L) * (trick.back ? 1 : SLIM)) / RAD;
      const opening = (TUCK - 1) * s.tuck * s.tuck * 0.115; // it takes a moment to get long again
      const turned = Math.abs(a.dips) + Math.abs(a.turns);
      if (turned + speed * (left + opening) < trick.turn) pad.lt = pad.rt = 0.82;
    } else if (trick.grab && s.airTime > 0.15 && left > 0.6) {
      pad.rt = 1;
      pad.lx = 0.5;
    }
  }

  // ------------------------------------------------------------------------------- afterwards

  function hardStop(pad) {
    if (resting > 0) {
      resting += STEP;
      if (resting < 0.25) return;
      pad.back = 1;
      next(1);
    } else if (s.speed > 0.4 && landed < 6) {
      if (landed < 0.4) return;
      pad.ly = -1;
      pad.lx = -1;
    } else {
      resting = STEP;
      seen.stops++;
    }
  }

  function rideOut(pad) {
    pad.lx = clamp((s.base.z + s.v.z * 0.9) * 0.12, -0.3, 0.3);
    if (landed < 1) return;
    s.travel('shift'); // like picking it on the map
    next(2);
  }

  /** Dry sand stops you by itself. One lazy turn on the way, then up again. */
  function sandOut(pad) {
    if (landed > 0.35 && landed < 1.3) pad.lx = 0.55;
    if (landed < 2.2 && (landed < 1 || s.speed > 0.6)) return;
    pad.back = 1;
    next(2);
  }

  function next(to) {
    leg = to;
    landed = -1;
    resting = holding = 0;
  }

  // -------------------------------------------------------------------------------- every step

  function count() {
    if (s.mode === DOWN && was !== DOWN) seen.falls++;
    if (s.mode === GROUND && was === AIR && s.last.air > 0.5) {
      landed = 0;
      seen.jumps++;
      if (PLAN[leg].back) seen.flips++;
      if (names.length < 12) names.push(s.last.name);
    } else if (landed >= 0) landed += STEP;
    was = s.mode;

    const down = -s.base.x;
    if (!moments.trees && leg === 0 && down > (TREES_FROM + TREES_TO) / 2) moments.trees = tick;
    if (leg === 0 && landed < 0 && down > TREES_TO && down < TREES_TO + 5) seen.trees = 1;
    if (!moments.landing && leg === 0 && landed > 0.12) moments.landing = tick;
    if (!moments.sand && leg === 2 && landed > 0.7) moments.sand = tick;

    if ((tick & 7) === 0) {
      hash = stir(hash, s.p.x);
      hash = stir(hash, s.p.y);
      hash = stir(hash, s.p.z);
    }
  }

  return {
    seen, names, moments,

    /** Call this right before every step of the skier, with the pad that step will get. */
    step(pad) {
      for (const button in pad) pad[button] = 0;
      count();
      tick++;
      if (s.mode === DOWN || s.going > 0) {
        landed = -1; // the game takes you back to the marker, and then you try again
        return;
      }
      const trick = PLAN[leg];
      if (s.mode === AIR) fly(pad, trick);
      else if (landed >= 0) {
        if (leg === 0) hardStop(pad);
        else if (leg === 1) rideOut(pad);
        else sandOut(pad);
      } else if (leg < 2) {
        descend(pad);
        setUp(pad, trick);
        // Hold the button on the way in, and the marker remembers how fast you were going.
        if (leg === 0 && -s.base.x > GATE && (holding > 0 || s.speed > 7) && holding < 100) {
          holding++;
          pad.drop = 1;
        }
      } else {
        pad.lx = clamp((s.base.z - W.SHIFT.z + s.v.z * 0.9) * 0.12, -1, 1);
        if (s.speed < 5 && s.time - s.lastPush > 0.6) pad.push = 1;
        setUp(pad, trick);
      }
    },

    /** Eight letters that are only the same twice if the whole run was. */
    get print() {
      return (hash >>> 0).toString(16).padStart(8, '0');
    },
    get ticks() {
      return tick;
    },
  };
}

// ---------------------------------------------------------------------------- the line it follows

/**
 * One number per meter down the hill: how far to the right the line runs. It wants to swing from
 * side to side, trees push it away, and it settles as smoothly as it can between the two.
 */
function drawLine() {
  const line = new Float64Array(LONG);
  const wish = new Float64Array(LONG);
  for (let q = 0; q < LONG; q++) {
    // Turns above the trees and below them, and none on the way into them or down to the gate.
    const above = ramp(q, 22, 45) * ramp(q, TREES_FROM - 20, TREES_FROM - 36);
    const swing = above + ramp(q, TREES_TO + 2, TREES_TO + 18) * ramp(q, 212, 196);
    line[q] = wish[q] = Pour.center(q) + swing * 2.6 * Math.sin((q * 2 * Math.PI) / 46);
  }
  const ROOM = 2.1; // meters beside a trunk
  const REACH = 11; // meters before and after it
  for (let i = 0; i < 600; i++) {
    for (let q = 1; q < LONG - 1; q++) {
      line[q] += ((line[q - 1] + line[q + 1]) / 2 - line[q]) * 0.5 + (wish[q] - line[q]) * 0.02;
    }
    for (const t of TREES) {
      const side = wish[Math.round(-t.x)] + t.z < 0 ? -1 : 1;
      for (let q = Math.ceil(-t.x - REACH); q < -t.x + REACH; q++) {
        const far = (q + t.x) / REACH;
        const need = ROOM * (2 * (1 - far * far) ** 2 - 1);
        const room = (line[q] + t.z) * side;
        if (room < need) line[q] += side * (need - room) * 0.3;
      }
    }
  }
  return line;
}

/** How fast you want to be at every meter above the lip, to leave it at the right speed. */
function findSpeeds() {
  const speeds = new Float64Array(LONG).fill(AT_LIP);
  const high = (q) => W.height(-Math.min(q, LIP), 0);
  let v2 = AT_LIP * AT_LIP;
  for (let q = Math.floor(LIP); q >= 0; q--) {
    const drop = high(q) - high(q + 1);
    v2 -= 2 * (GRAVITY * (drop - SURFACES.salted.friction) - DRAG_STANDING * v2 * Math.hypot(1, drop));
    speeds[q] = Math.sqrt(Math.max(OVER_GATE ** 2, v2));
  }
  return speeds;
}

function read(list, q) {
  const at = clamp(q, 0, LONG - 1.001);
  const i = Math.floor(at);
  return list[i] + (list[i + 1] - list[i]) * (at - i);
}

const slope = (list, q) => (read(list, q + 1.5) - read(list, q - 1.5)) / 3;
const curve = (list, q) => (read(list, q + 3) - 2 * read(list, q) + read(list, q - 3)) / 9;

const number = new Float64Array(1);
const bits = new Uint32Array(number.buffer);

/** Mix every bit of a number into a running fingerprint. */
function stir(hash, value) {
  number[0] = value;
  let h = Math.imul(hash ^ bits[0], 0x01000193);
  h = Math.imul(h ^ bits[1], 0x01000193);
  return h ^ (h >>> 15);
}
