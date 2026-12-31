// "When you crash, you should know exactly why." (p.2) One line, in plain words, with a number
// in it, and always something you can do differently next time. It names the thing that went
// wrong first: the pop, then the speed, then the shape, then the hands and knees.

import { LIMITS, RAD, WIND_SLIP } from './numbers.js';
import * as W from './world.js';
import { SLIM, TUCK } from './air.js';
import { landing } from './land.js';
import { length } from './vec.js';

const ms = (seconds) => Math.round(Math.abs(seconds) * 100) * 10;
const deg = (d) => Math.round(Math.abs(d) / 5) * 5;
const kmh = (v) => Math.round(v * 3.6);
const meters = (m) => `${m.toFixed(1)} meters`;

function popped(a) {
  if (Number.isNaN(a.popError) || Math.abs(a.popError) <= a.window + 0.005) return '';
  return `Popped ${ms(a.popError)} ms ${a.popError > 0 ? 'late' : 'early'}`;
}

function slipped(a) {
  const { wind, time } = a.throw;
  return wind !== 0 && time > WIND_SLIP + 0.1 ? `Wound up for ${time.toFixed(1)} seconds, edges slip at ${WIND_SLIP}` : '';
}

/** Two halves of a sentence, or whichever half there is. */
function because(cause, effect) {
  if (!cause) return `${effect.charAt(0).toUpperCase()}${effect.slice(1)}.`;
  return `${cause}, ${effect}.`;
}

/** Turned too little or too much: what about your size would have fixed it? */
function round(s, a, off, how, short) {
  const quicker = ((length(a.L) * (TUCK - 1)) / RAD) * (Math.abs(a.dips) > 60 && Math.abs(a.turns) < 60 ? 1 : SLIM);
  const time = Math.max(0.1, off / Math.max(60, quicker)).toFixed(1); // longer or shorter in a tuck
  const pop = popped(a);
  if (pop && short <= 0) return because(pop, `went ${how}`);
  if (short > 0) {
    if (pop || slipped(a)) return because(pop || slipped(a), `landed ${how}`);
    if (a.smallAt < 0) return because('', `never got small, landed ${how}`);
    if (s.airTime - a.smallAt > 0.3) return because(`Opened up ${time} seconds early`, `landed ${how}`);
    return because('', `ran out of air, ${how}`);
  }
  if (a.smallAt >= 0) return because(`Stayed small ${time} seconds too long`, `went ${how}`);
  return because('', `went ${how}`);
}

/** Came down in the wrong place: how far short of the landing, or how far past it. */
function wrongPlace(s, a, drop) {
  const speed = kmh(a.lipSpeed);
  const short = s.p.x - W.POUR.knuckleX;
  const pop = popped(a) || slipped(a);
  const before = a.x - W.POUR.lipX; // meters before the lip that you left the snow
  if (before > 2 && before < 14 && Math.abs(a.z) > 2.5) return `Rode off the ${a.z > 0 ? 'left' : 'right'} side of the jump, not the end.`;
  if (Math.abs(before) > 2) return drop; // some other hop
  if (short > 0.3) {
    const how = `came up ${meters(short)} short`;
    if (pop) return because(pop, how);
    if (!a.popped) return because(a.throw.set > 0 ? 'Never let go, so no pop' : 'Never got small, so no pop', how);
    return because(`Hit the lip at ${speed} km/h`, how);
  }
  const past = W.POUR.softEndX - s.p.x;
  if (past > 0) return `Hit the lip at ${speed} km/h, flew ${meters(past)} past the soft part.`;
  return drop;
}

export function whyYouFell(kind, s, a, m) {
  const flipping = Math.abs(a.dips) > 60;
  switch (kind) {
    case 'hand':
      return 'Still holding the ski when the ground arrived.';
    case 'crossed':
      return 'Skis still crossed at touchdown. One had to win.';
    case 'heading': {
      if (landing.fromFeet) return `Feet still ${deg(landing.heading)} degrees sideways at touchdown.`;
      const off = deg(m.heading);
      const last = dropped(s, a);
      if (last) return last;
      if (m.short === 0) return because(popped(a), `landed ${off} degrees sideways`);
      return round(s, a, off, `${off} degrees ${m.short > 0 ? 'short' : 'too far'}`, m.short);
    }
    case 'tilt': {
      const last = dropped(s, a);
      if (last) return last;
      const off = deg(m.tilt);
      if (flipping && m.tilt > 135) {
        const pop = popped(a) || (a.smallAt < 0 ? 'Never got small' : '');
        return because(pop, `upside down after ${(Math.round(a.dips / 180) / 2).toFixed(1)} flips`);
      }
      if (flipping && m.short !== 0) return round(s, a, off, `${off} degrees ${m.short > 0 ? 'short' : 'too far'}`, m.short);
      const pitch = landing.pitch;
      if (Math.abs(pitch) >= Math.abs(m.roll)) {
        return because(popped(a), pitch > 0 ? `tips went in first, ${deg(pitch)} degrees too steep` : `came down on the tails, ${deg(pitch)} degrees off`);
      }
      return because(popped(a), `landed on your side, ${deg(m.roll)} degrees over`);
    }
    case 'drop': {
      let line;
      if (landing.folded) line = 'Legs already folded at touchdown. Nothing left to bend.';
      else if (!landing.knees && m.drop < landing.takes * 1.2) line = `Fell ${meters(m.drop)} onto straight legs.`;
      else line = `Fell ${meters(m.drop)}. ${LIMITS[s.limit].name} legs take ${landing.takes.toFixed(1)} here.`;
      return W.isSand(s.p.x) || landing.folded ? line : wrongPlace(s, a, line);
    }
    case 'tree':
      return `Tree, at ${kmh(s.speed)} km/h.`;
    case 'wall':
      return 'Skied into the side of the jump.';
    case 'tips':
      return `Buried the tips at ${kmh(s.speed)} km/h. Weight back where the sand goes flat.`;
    case 'splits':
      return 'Feet kept drifting apart. Splits.';
    case 'bail':
      return 'Bailed.';
    default:
      return 'Lost it.';
  }
}

/** A shoulder dropped at the very end of a flip twists you off the landing. */
function dropped(s, a) {
  const left = s.airTime - a.dropAt;
  if (a.dropAt < 0 || left > 0.5) return '';
  return `Dropped a shoulder with ${Math.max(0.1, left).toFixed(1)} seconds left. That starts a twist.`;
}
