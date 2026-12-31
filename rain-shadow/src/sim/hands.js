// From thumbs to body (p.43 to p.45). "Sticks are your feet. Bumpers are your shoulders.
// Triggers are how small you make yourself." That holds on snow, on sand and in the air.
//
// The three help levels only decide who moves the second foot. They never touch the physics.

import { HELP } from './numbers.js';

/** One moment of a controller. Sticks are -1 to 1 with forward positive, triggers 0 to 1. */
export function makePad() {
  return {
    lx: 0, ly: 0, rx: 0, ry: 0,
    lt: 0, rt: 0, lb: 0, rb: 0,
    push: 0, bail: 0, drop: 0, back: 0,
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
    // Where each foot wants to be in the air. x to the right, y forward.
    footLX: 0, footLY: 0, footRX: 0, footRY: 0,
    left: 0, right: 0, // squeeze of each hand
    squeeze: 0, // how small
    wind: 0, // 1 winds up to spin left, -1 to spin right
    slow: 0, // pulling straight back with help on: slow down
    push: 0, bail: 0,
  };
}

function longer(ax, ay, bx, by) {
  return ax * ax + ay * ay >= bx * bx + by * by;
}

export function readHands(out, pad, helpName, autoCrouch) {
  const help = HELP[helpName];
  const useLeft = longer(pad.lx, pad.ly, pad.rx, pad.ry);
  const mainX = useLeft ? pad.lx : pad.rx;
  const mainY = useLeft ? pad.ly : pad.ry;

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
    const x = either ? mainX : pad.lx;
    const y = either ? mainY : pad.ly;
    out.rollL = x;
    out.rollR = x;
    out.weightL = y;
    out.weightR = y;
    out.leanX = mainX;
    out.leanY = mainY;
    out.slow = Math.max(0, -y);
  }

  if (help.airSticks === 2) {
    out.footLX = pad.lx;
    out.footLY = pad.ly;
    out.footRX = pad.rx;
    out.footRY = pad.ry;
  } else {
    out.footLX = mainX;
    out.footLY = mainY;
    out.footRX = mainX;
    out.footRY = mainY;
  }

  out.left = pad.lt;
  out.right = pad.rt;
  const both = Math.min(pad.lt, pad.rt);
  const most = Math.max(pad.lt, pad.rt);
  // One hand down is half a crouch, two are a whole one.
  out.squeeze = both + (most - both) * 0.55;

  out.wind = pad.lb > 0.5 === pad.rb > 0.5 ? 0 : pad.lb > 0.5 ? 1 : -1;
  if (autoCrouch && out.wind !== 0) out.squeeze = Math.max(out.squeeze, 0.9);

  out.push = pad.push;
  out.bail = pad.bail;
  return out;
}
