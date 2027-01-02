// The marker (p.29): "The one place where a jump is the same twice." Drop it, and from then on you are
// always a second and a half away from trying again.

import { whyTheEnd } from './fall.js';
import { AIR, DOWN, GROUND } from './legs.js';
import { HELP, MARKER_TIME } from './numbers.js';
import { railInTheWay } from './railside.js';
import * as W from './world.js';

const ROLLING = 4; // m/s, about two good pushes
export const DOWN_TIME = 1.04; // how long you get to watch yourself fall
export const FADE = MARKER_TIME - DOWN_TIME - 0.01; // then this long to be back on the marker, with a hair to spare

const SAFE = 1.6; // seconds between two places the game remembers by itself
const TOUR = 260; // meters from your marker: further than that, a fall is no failed try but a part of the way
const UP = 5; // m/s, how fast you are moving again when you have got up

export function makeMarker() {
  return { x: 0, y: 0, z: 0, fx: -1, fz: 0, rolling: false, vx: 0, vy: 0, vz: 0, set: false };
}

/** Write down where you are and how fast you're going. */
export function note(s, m, rolling) {
  m.x = s.base.x;
  m.y = s.base.y;
  m.z = s.base.z;
  m.fx = s.f.x;
  m.fz = s.f.z;
  m.vx = s.v.x;
  m.vy = s.v.y;
  m.vz = s.v.z;
  m.rolling = rolling && s.speed > 1.5;
  m.set = true;
}

export function dropMarker(s, rolling) {
  const m = s.marker;
  Object.assign(m, s.seen);
  m.rolling = rolling && s.seen.rolling;
  s.dropHeld = -1;
  s.onMarker = false;
  s.trips = 0;
  s.on('marker', m.rolling ? 1 : 0);
}

/**
 * Fast travel (p.30): covered, moved and standing there, all in under half a second. "You can leave from
 * anywhere except mid-air", so in the middle of a jump you land first.
 */
export function travel(s, place) {
  if (s.mode === AIR) {
    s.booked = place;
    return;
  }
  s.booked = '';
  s.next = place;
  s.going = FADE;
  s.toRolling = W.PLACES[place].speed > 0;
  s.on('back');
}

/** While all is well, remember where you are. Whoever falls on a tour gets up there. */
export function remember(s) {
  if (s.time - s.safeAt < SAFE || s.surface.kind === 'water' || s.speed < 2 || s.shaky > 0.15 || Math.abs(s.lean) > 0.6 || s.time - s.landedAt < 0.8) return;
  const [now, before] = s.safe;
  Object.assign(before, now);
  note(s, now, true);
  s.safeAt = s.time;
}

const WAYS = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.15, -1.15, 1.5, -1.5];
const AHEAD = 17; // meters that should be free in front of somebody who has just got up

/** Turn a place to the nearest way that has nothing standing in it, or you would only meet the same tree again. */
function freeWay(at) {
  let best = -1;
  let fx = at.fx;
  let fz = at.fz;
  for (let i = 0; i < WAYS.length && best < AHEAD; i++) {
    const c = Math.cos(WAYS[i]);
    const n = Math.sin(WAYS[i]);
    const x = at.fx * c - at.fz * n;
    const z = at.fz * c + at.fx * n;
    let free = 0;
    let y = at.y;
    while (free < AHEAD) {
      const px = at.x + x * (free + 1);
      const pz = at.z + z * (free + 1);
      const h = W.height(px, pz);
      if (h - y > 0.7 || W.treeAt(px, pz, 0.8) || W.deep(px, pz) || railInTheWay(px, pz)) break;
      y = h;
      free++;
    }
    if (free > best) {
      best = free;
      fx = x;
      fz = z;
    }
  }
  at.fx = fx;
  at.fz = fz;
}

const CLIMBS = 0.9; // meters: higher than that nobody gets with what is left of UP

/**
 * Came up short on a big one? From right in front of it nobody gets up its lip a second time, and then you stand there, or
 * you roll off its edge and fall again. So you get up behind it, where you lie, and the landing is in front of you.
 */
function behindIt(s, at) {
  const { flight, p } = s;
  const j = W.jumpAt(flight.x, flight.z);
  if (!j || j.lip.y - at.y < CLIMBS) return;
  const on = (x, z) => (x - j.lip.x) * j.frame.fx + (z - j.lip.z) * j.frame.fz;
  if (on(at.x, at.z) > 0 || on(p.x, p.z) < 4) return;
  at.x = p.x;
  at.z = p.z;
  at.y = W.height(p.x, p.z);
  at.fx = j.frame.fx;
  at.fz = j.frame.fz;
}

const SOON = [0, 1, 2, 3]; // seconds
const _spot = { x: 0, z: 0 };

/** Where to stand when (x, z) is on the way of something that is there, or will be in a moment: beside it. */
function outOfTheWay(s, x, z) {
  _spot.x = x;
  _spot.z = z;
  for (const m of W.movers) {
    for (const later of SOON) {
      m.move(s.time + later);
      if (!m.covers(x, z, 0.8)) continue;
      const aside = (z - m.z) * m.fx - (x - m.x) * m.fz;
      const by = (m.wide / 2 + 1.8 - Math.abs(aside)) * (Math.sign(aside) || 1);
      _spot.x = x - m.fz * by;
      _spot.z = z + m.fx * by;
      return _spot;
    }
  }
  return _spot;
}

const touring = (s) => {
  const m = s.marker;
  return !m.set || Math.hypot(s.p.x - m.x, s.p.z - m.z) > TOUR;
};

/** You have fallen, and seen enough of it. Near your marker that means another try. Out on the mountain you just get up. */
export function afterFall(s) {
  const at = s.safe[1].set ? s.safe[1] : s.safe[0];
  if (!at.set || !touring(s) || Math.hypot(s.p.x - at.x, s.p.z - at.z) > TOUR || s.going > 0) {
    backToMarker(s);
    return;
  }
  s.next = s.booked = '';
  s.getUp = true;
  s.going = FADE;
  s.toRolling = true;
  s.on('back', 2);
}

/** `alone` is 1 when nobody asked for it, and 3 at the end of the map. */
export function backToMarker(s, alone = 0) {
  if (!s.marker.set || s.going > 0) return;
  const m = s.marker;
  const below = W.below(m.x, m.z, s.home);
  // You came back, did nothing, and want back again. With the jump above you that means back up:
  // "You are never more than two button presses from your next try" (p.29).
  const nothing = s.onMarker && s.rest > s.time - s.cameAt;
  // And on Cruise it is enough to come back three times without a single flight.
  const lost = !s.flown && (below || (nothing && s.mode === DOWN));
  s.trips = lost ? s.trips + 1 : 0;
  if (s.mode !== AIR && ((nothing && below) || (s.trips > 3 && HELP[s.help].pickGrab))) {
    s.trips = 0;
    travel(s, s.home);
    return;
  }
  s.next = s.booked = '';
  s.getUp = false;
  s.going = FADE;
  s.toRolling = s.marker.rolling;
  s.on('back', alone);
}

// On Cruise, standing still takes you back to the marker by itself. If you simply rolled to a stop, that run is
// over. If you braked or are trying out keys, take your time.
const DONE = 1.4;
const IDLE = 10;
const ROLLED = 2; // seconds without touching anything before you stood still: nobody braked
const POLING = 3; // seconds of holding forward and getting nowhere on the flat below a jump: out of hill, too
const CRAWL = 4.2; // m/s, about as fast as poles get you there

/** Past the end of the map. One line says why, and you are back where you can ski. */
function turnBack(s, end) {
  const { marker } = s;
  s.why = whyTheEnd(end, s);
  if (s.mode === AIR) s.mode = DOWN; // nobody has to fly to the bottom of it
  s.on('end', end);
  if (!marker.set || W.offTheMap(marker.x, marker.z)) travel(s, s.home);
  else backToMarker(s, 3);
}

/** When nobody asked: past the edge of the map, or out of hill. Doing nothing shows a beginner what this is. */
export function backAlone(s, h, dt) {
  const { mode, marker, p } = s;
  if (mode === AIR && s.airTime > 0.42) s.flown = true;
  if ((s.tick & 31) === 0 && s.going <= 0) {
    const end = W.endAt(p.x, p.y, p.z);
    if (end === 'gorge' || (end && mode !== AIR)) turnBack(s, end);
  }
  const waiting = mode === GROUND && s.going <= 0 && s.under === null && HELP[s.help].pickGrab; // on a train you wait for it to go
  const still = waiting && s.speed < 1;
  const poling = waiting && s.speed < CRAWL && h.leanY > 0.35 && Math.abs(h.leanX) < 0.3 && W.below(p.x, p.z, s.home);
  const away = Math.hypot(p.x - marker.x, p.z - marker.z);
  s.idle = still ? s.idle + dt : 0;
  s.poling = poling ? s.poling + dt : Math.max(0, s.poling - dt);
  // Further away than that it is no try any more but a tour. Stand there and look at the mountain for as long as you like.
  if (away > TOUR && s.poling <= POLING) return;
  if (s.idle > (s.rest - s.idle > ROLLED ? DONE : IDLE) || s.poling > POLING) {
    if (away > 25 || W.below(marker.x, marker.z, s.home)) backToMarker(s, 1);
  }
}

export function arrive(s) {
  if (s.getUp) {
    s.getUp = false;
    const at = s.safe[1].set ? s.safe[1] : s.safe[0];
    behindIt(s, at);
    freeWay(at);
    const { x, z } = outOfTheWay(s, at.x, at.z);
    s.stand(x, z, at.fx, at.fz);
    s.roll(s.f.x * UP, s.f.y * UP, s.f.z * UP);
    s.safe[0].set = s.safe[1].set = false; // fall again at once and it is the marker after all
    s.safeAt = s.time;
  } else if (s.next) {
    s.goTo(s.next, true);
    s.next = '';
    s.onMarker = false;
    if (s.prev.push > 0.5 && s.speed < ROLLING) {
      // "Hold push during the cut and you arrive rolling."
      s.roll(s.f.x * ROLLING, s.f.y * ROLLING, s.f.z * ROLLING);
      s.toRolling = true;
    }
  } else {
    W.mendBrink();
    const m = s.marker;
    const { x, z } = outOfTheWay(s, m.x, m.z);
    s.stand(x, z, m.fx, m.fz);
    if (m.rolling) s.roll(m.vx, m.vy, m.vz);
    s.onMarker = true;
  }
  s.flown = false;
  s.cameAt = s.time;
  s.on('arrive');
}
