// The marker (p.29): "The one place where a jump is the same twice." Drop it, and from then on you are
// always a second and a half away from trying again.

import { AIR } from './legs.js';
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
  // Three trips back and not one landing: on Cruise that marker is in a silly place. Start above the jump again.
  s.trips = s.landedAt > s.cameAt && s.last.air > 0.42 ? 0 : s.trips + 1;
  if (s.trips > 3 && HELP[s.help].pickGrab) {
    s.trips = 0;
    travel(s, W.isSand(s.p.x) ? 'shift' : 'pour');
    if (s.going > 0) return;
  }
  s.next = s.booked = '';
  s.going = FADE;
  s.toRolling = s.marker.rolling;
  s.on('back', alone);
}

export function arrive(s) {
  if (s.next) {
    s.goTo(s.next, true);
    s.next = '';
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
  }
  s.cameAt = s.time;
  s.on('arrive');
}
