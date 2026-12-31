// The marker (p.29): "The one place where a jump is the same twice." Drop it, and from then on you are
// always a second and a half away from trying again.

import { AIR, DOWN, GROUND } from './legs.js';
import { HELP, MARKER_TIME } from './numbers.js';
import * as W from './world.js';

const ROLLING = 4; // m/s, about two good pushes
export const DOWN_TIME = 1.04; // how long you get to watch yourself fall
export const FADE = MARKER_TIME - DOWN_TIME - 0.01; // then this long to be back on the marker, with a hair to spare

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
  s.toRolling = Boolean(W.PLACES[place].rolling);
  s.on('back');
}

/** `alone` is 1 when nobody asked for it. */
export function backToMarker(s, alone = 0) {
  if (!s.marker.set || s.going > 0) return;
  const m = s.marker;
  const below = W.below(m.x);
  // You came back, did nothing, and want back again. With the jump above you that means back up:
  // "You are never more than two button presses from your next try" (p.29).
  const nothing = s.onMarker && s.rest > s.time - s.cameAt;
  // And on Cruise it is enough to come back three times without a single flight.
  const lost = !s.flown && (below || (nothing && s.mode === DOWN));
  s.trips = lost ? s.trips + 1 : 0;
  if (s.mode !== AIR && ((nothing && below) || (s.trips > 3 && HELP[s.help].pickGrab))) {
    s.trips = 0;
    travel(s, W.isSand(m.x) ? 'shift' : 'pour');
    return;
  }
  s.next = s.booked = '';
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

/** When nobody asked: past the edge of the map, or out of hill. Doing nothing shows a beginner what this is. */
export function backAlone(s, h, dt) {
  const { mode, marker, p } = s;
  if (mode === AIR && s.airTime > 0.42) s.flown = true;
  if ((s.tick & 31) === 0 && mode !== AIR && s.going <= 0 && W.offTheMap(p.x, p.z)) {
    if (!marker.set || W.offTheMap(marker.x, marker.z)) travel(s, W.isSand(p.x) ? 'shift' : 'pour');
    else backToMarker(s, 1);
  }
  const waiting = mode === GROUND && s.going <= 0 && HELP[s.help].pickGrab;
  const still = waiting && s.speed < 1;
  const poling = waiting && s.speed < CRAWL && h.leanY > 0.35 && Math.abs(h.leanX) < 0.3 && W.below(p.x);
  s.idle = still ? s.idle + dt : 0;
  s.poling = poling ? s.poling + dt : Math.max(0, s.poling - dt);
  if (s.idle > (s.rest - s.idle > ROLLED ? DONE : IDLE) || s.poling > POLING) {
    if (Math.abs(p.x - marker.x) + Math.abs(p.z - marker.z) > 25 || W.below(marker.x)) backToMarker(s, 1);
  }
}

export function arrive(s) {
  if (s.next) {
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
    s.stand(m.x, m.z, m.fx, m.fz);
    if (m.rolling) s.roll(m.vx, m.vy, m.vz);
    s.onMarker = true;
  }
  s.flown = false;
  s.cameAt = s.time;
  s.on('arrive');
}
