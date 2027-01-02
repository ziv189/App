// From thumbs to body (p.43 to p.45). "Sticks are your feet. Bumpers are your shoulders.
// Triggers are how small you make yourself." That holds on snow, on sand and in the air.
//
// The three help levels only decide who moves the second foot and who brings things home before
// a landing. They never touch the physics.

import { HELP } from './numbers.js';

const PRESS = 0.6; // how far both sticks have to go for it. Two keys on one stick still get there, so you can steer in it

/** One moment of a controller. Sticks are -1 to 1 with forward positive, triggers 0 to 1. */
export function makePad() {
  return {
    lx: 0, ly: 0, rx: 0, ry: 0,
    lt: 0, rt: 0, lb: 0, rb: 0,
    push: 0, bail: 0, drop: 0, back: 0, hold: 0,
    lag: 0, // seconds between what the player saw and what their hands say now
  };
}

export const PAD_FIELDS = Object.keys(makePad());

export function copyPad(to, from) {
  for (let i = 0; i < PAD_FIELDS.length; i++) to[PAD_FIELDS[i]] = from[PAD_FIELDS[i]];
  return to;
}

export function makeHands() {
  return {
    // Per foot, left then right. roll: -1 left edge, 1 right edge. weight: -1 tails, 1 tips.
    rollL: 0, rollR: 0,
    weightL: 0, weightR: 0,
    // The stick the skier leans with, for setting the axis of a trick.
    leanX: 0, leanY: 0,
    both: false, // both sticks to the same side. "Pull both sticks back and to the left" is a throw, one is steering
    // Where each foot wants to be in the air. x to the right, y forward.
    footLX: 0, footLY: 0, footRX: 0, footRY: 0,
    left: 0, right: 0, // squeeze of each hand
    squeeze: 0, // how small
    grip: 0, // how hard you are holding on to a crouch, in the air or not. Letting go of it pops
    comb: 0, // one hand on the snow through a turn: -1 left, 1 right
    sitBack: false, // everything back and both hands down (p.55)
    press: 0, // both sticks forward 1, both back -1: up on the tips or the tails (press.js)
    own: false, // crouched by hand during this wind-up, not only by winding up
    wind: 0, // 1 winds up to spin left, -1 to spin right
    slow: 0, // how hard you are asking to slow down (with help on)
    busy: false, // anything at all being pressed
  };
}

export function readHands(out, pad, helpName, autoCrouch, flying) {
  const help = HELP[helpName];
  const useLeft = pad.lx * pad.lx + pad.ly * pad.ly >= pad.rx * pad.rx + pad.ry * pad.ry;
  out.press = Math.min(pad.ly, pad.ry) > PRESS ? 1 : Math.max(pad.ly, pad.ry) < -PRESS ? -1 : 0;
  // Up on the tips or the tails both sticks are busy, and whichever also points to a side steers.
  const mainX = (out.press !== 0 ? Math.abs(pad.lx) >= Math.abs(pad.rx) : useLeft) ? pad.lx : pad.rx;
  const mainY = useLeft ? pad.ly : pad.ry;
  // Left foot left and right foot right at once: not "nothing", but feet apart.
  const apart = Math.max(0, Math.min(-pad.lx, pad.rx));

  if (help.groundSticks === 2) {
    out.rollL = pad.lx;
    out.rollR = pad.rx;
    out.weightL = pad.ly;
    out.weightR = pad.ry;
    out.leanX = (pad.lx + pad.rx) / 2;
    out.leanY = (pad.ly + pad.ry) / 2;
    out.slow = 0;
  } else {
    // Cruise takes either stick. Session steers with the left one.
    const either = help.airSticks === 1;
    const x = apart > 0.3 ? 0 : either ? mainX : pad.lx;
    const y = pad.ly * pad.ry < -0.1 ? 0 : either ? mainY : pad.ly;
    out.rollL = out.rollR = x;
    out.weightL = out.weightR = y;
    out.leanX = apart > 0.3 ? 0 : mainX;
    out.leanY = y;
    out.slow = Math.max(-y, apart * 0.85, 0);
  }

  out.both = pad.lx * pad.rx > 0.4;

  // Two sticks are two feet. With one, both feet follow it, unless you pull them apart.
  const split = apart > 0.3 || pad.ly * pad.ry < -0.1;
  if (help.airSticks === 2 || split) {
    out.footLX = pad.lx;
    out.footLY = pad.ly;
    out.footRX = pad.rx;
    out.footRY = pad.ry;
  } else {
    out.footLX = out.footRX = mainX;
    out.footLY = out.footRY = mainY;
  }

  out.left = pad.lt;
  out.right = pad.rt;
  const most = Math.max(pad.lt, pad.rt);
  const least = Math.min(pad.lt, pad.rt);
  // On the snow one trigger is a whole crouch, so the other hand is free to wind up. Unless you
  // are leaning that way: then that hand combs the snow (p.44). In the air one hand on a ski
  // only folds you halfway.
  out.comb = 0;
  if (!flying && most > 0.4 && least < 0.25) {
    if (pad.rt > pad.lt && out.leanX > 0.35) out.comb = 1;
    else if (pad.lt > pad.rt && out.leanX < -0.35) out.comb = -1;
  }
  out.sitBack = least > 0.6 && (out.weightL + out.weightR) / 2 < -0.7 && Math.abs(out.leanX) < 0.4;
  if (flying) out.squeeze = Math.max(least, most * 0.6);
  else out.squeeze = out.comb !== 0 ? 0.25 : most;

  const left = pad.lb > 0.5;
  const right = pad.rb > 0.5;
  out.wind = left === right ? 0 : left ? 1 : -1;
  out.grip = out.comb !== 0 ? 0 : most;
  // Bent knees come with the wind-up. But crouch as well, and your own hand decides when you pop.
  if (out.wind === 0) out.own = false;
  else if (most > 0.8) out.own = true;
  if ((autoCrouch || help.pickGrab) && out.wind !== 0) {
    if (!out.own) out.grip = Math.max(out.grip, 0.85);
    if (!flying) out.squeeze = Math.max(out.squeeze, 0.85);
  }

  out.busy = most > 0.1 || left || right || pad.push > 0.5 || Math.abs(mainX) > 0.2 || Math.abs(mainY) > 0.2;
  return out;
}
