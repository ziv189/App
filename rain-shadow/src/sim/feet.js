// Feet and hands in the air (p.43, p.53). Each stick moves a foot, a full squeeze puts that hand
// on a ski, and where the feet are decides which grab it is.

import { HELP } from './numbers.js';
import { GRABS, pickGrab, readGrab } from './tricks.js';
import { homeward } from './land.js';
import { clamp, share, toward } from './vec.js';

const HOLD = 0.88; // squeezed this hard, the hand takes hold...
const DROP = 0.7; // ...and lets go again below this

export function makeHand() {
  return { what: null, held: 0, hold: 0, slide: 0, fresh: false, on: false, letGo: -9 };
}

export function clearHands(s) {
  for (let i = 0; i < 2; i++) {
    const hand = s.grab[i];
    hand.what = null;
    hand.held = hand.hold = hand.slide = 0;
    hand.fresh = hand.on = false;
    hand.letGo = -9;
  }
  s.grabs.length = 0;
  s.shape.shifty = s.shape.spread = s.shape.daffy = 0;
}

/** Is this hand holding on? Still squeezing from the run-in is a tuck, not a grab. */
function wants(hand, squeeze) {
  if (squeeze < 0.5) hand.fresh = true;
  if (hand.on ? squeeze < DROP : squeeze > HOLD && hand.fresh) hand.on = !hand.on;
  return hand.on;
}

export function moveFeet(s, h, dt) {
  const help = HELP[s.help];
  const { feet, shape } = s;
  const L = s.grab[0];
  const R = s.grab[1];
  const home = homeward(s.flight.wall && help.landing > 0 ? 'cruise' : s.help, s.landIn);
  const free = s.airTime > 0.1 && (help.landing < 25 || s.landIn > 0.34);
  const left = wants(L, h.left) && free;
  const right = wants(R, h.right) && free;

  let whatL = null;
  let whatR = null;
  let lx = h.footLX;
  let ly = h.footLY;
  let rx = h.footRX;
  let ry = h.footRY;
  // Out of a pipe one stick pushed aside is the next turn, not a shape.
  if (s.flight.wall && (help.airSticks === 1 ? lx === rx : Math.abs(rx) < 0.2)) lx = rx = 0;
  if (left || right) {
    if (help.pickGrab && Math.abs(lx) + Math.abs(ly) + Math.abs(rx) + Math.abs(ry) < 0.6) {
      // Cruise picks a grab and puts the feet where it needs them.
      const side = left && right ? 0 : right ? 1 : -1;
      const now = (right ? R.what : L.what) || pickGrab(side, s.flight.L.y, s.flight.leanY);
      if (side <= 0) whatL = now;
      if (side >= 0) whatR = now;
      const flip = side < 0;
      lx = flip ? -now.right[0] : now.left[0];
      ly = flip ? now.right[1] : now.left[1];
      rx = flip ? -now.left[0] : now.right[0];
      ry = flip ? now.left[1] : now.right[1];
    } else if (left && right) whatL = whatR = readGrab(0, lx, ly, rx, ry);
    else if (right) whatR = readGrab(1, lx, ly, rx, ry);
    else whatL = readGrab(-1, lx, ly, rx, ry);
  }
  const k = share(dt, 0.075);
  feet.lx += (lx * home - feet.lx) * k;
  feet.ly += (ly * home - feet.ly) * k;
  feet.rx += (rx * home - feet.rx) * k;
  feet.ry += (ry * home - feet.ry) * k;
  hold(s, L, whatL, dt);
  hold(s, R, whatR, dt);
  slideAlong(L, whatL, whatL && whatL.on === 0 ? ry : ly, dt);
  slideAlong(R, whatR, whatR && whatR.on === 0 ? ly : ry, dt);

  // Shapes with no hand in them have names too, from long before grabs did.
  if (feet.lx * feet.rx > 0.36) shape.shifty += dt;
  if (feet.lx < -0.5 && feet.rx > 0.5) shape.spread += dt;
  if (Math.abs(feet.ly - feet.ry) > 1.1) shape.daffy += dt;
}

/**
 * "A hand can take any part of a ski it can reach, so the game has more grabs than there are names for"
 * (p.54). Where the stick is compared to the textbook, that is how far along the ski the hand ends up.
 */
function slideAlong(hand, what, y, dt) {
  if (!what || what === GRABS.bow) return;
  const book = what.on === 0 ? what.left[1] : what.right[1];
  const goal = clamp(what.at + (y - book) * 0.26, Math.max(-0.98, what.at - 0.17), Math.min(0.97, what.at + 0.17)) - what.at;
  hand.slide += (goal - hand.slide) * share(dt, hand.hold < 0.3 ? 0.03 : 0.14);
}

function hold(s, hand, what, dt) {
  if (what) {
    if (hand.what && hand.what !== what && hand.held < 0.2) hand.held = 0;
    hand.what = what;
    hand.hold = toward(hand.hold, 1, dt * 7);
    hand.held += dt;
    if (hand.held > 0.2 && s.grabs[s.grabs.length - 1] !== what.name && s.grabs.length < 3) {
      s.grabs.push(what.name);
      s.on('grab');
    }
    return;
  }
  if (hand.what && hand.hold > 0.5 && hand.letGo < s.time - s.airTime) hand.letGo = s.time;
  hand.hold = toward(hand.hold, 0, dt * 8);
  if (hand.hold === 0) {
    hand.what = null;
    hand.held = hand.slide = 0;
  }
}

/** After touching down the feet go back under you. */
export function settleFeet(s, dt) {
  const k = 1 - Math.min(1, dt / 0.12);
  s.feet.lx *= k;
  s.feet.ly *= k;
  s.feet.rx *= k;
  s.feet.ry *= k;
  for (let i = 0; i < 2; i++) {
    const hand = s.grab[i];
    if (hand.hold > 0) hand.hold = toward(hand.hold, 0, dt * 8);
    else hand.what = null;
  }
}
