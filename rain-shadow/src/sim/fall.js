// "When you crash, you should know exactly why." (p.2) One line, in plain words, with a number
// in it, and always something you can do differently next time. It names the thing that went
// wrong first: the pop, then the speed, then the shape, then the hands and knees.

import { LIMITS, RAD, SURFACES, WIND_SLIP } from './numbers.js';
import * as W from './world.js';
import { SLIM, TUCK } from './air.js';
import { landing } from './land.js';
import { AIR } from './legs.js';
import { worthEarly, worthLate } from './lip.js';
import { COME_ROUND } from './setup.js';
import { length } from './vec.js';
import { PLANES } from './water.js';

/** What you can run into that is no tree. */
const STANDS = { 'a boulder': 'Boulder', 'a stump': 'Stump', 'a log': 'Fallen log', 'the groomer': 'Groomer', 'the chimney': 'The chimney' };

const ms = (seconds) => Math.round(Math.abs(seconds) * 100) * 10;
const deg = (d) => Math.min(180, Math.round(Math.abs(d) / 5) * 5);
const kmh = (v) => Math.round(v * 3.6);
const meters = (m) => `${m.toFixed(1)} meters`;

function popped(a) {
  if (Number.isNaN(a.popError) || Math.abs(a.popError) <= a.window + 0.005) return '';
  return `Popped ${ms(a.popError)} ms ${a.popError > 0 ? 'late' : 'early'}`;
}

/** Seconds of air that a badly timed pop took away: less push, so less time for the same spin. */
function airLost(s, a) {
  const by = Math.abs(a.popError) - a.window;
  if (!(by > 0)) return 0;
  // Late also means that you have begun to drop before you push.
  const gone = a.popError > 0 ? 1.12 - worthLate(by) : 1 - worthEarly(by);
  return LIMITS[s.limit].pop * gone * 0.35; // about a third of a second for every m/s
}

/** Stand up before the lip and your skis lose the head start they get on the ramp (`comeRound` in setup.js). In degrees. */
function headStartLost(a) {
  const { wind, x, y } = a.throw;
  return a.popError < 0 && x === 0 && y === 0 ? Math.max(0, (Math.abs(wind) * COME_ROUND - Math.abs(a.ahead)) / RAD) : 0;
}

/** And how far it tipped you, in degrees (jump.js, lip.js). */
const tipped = (a) => (a.popError > 0 ? 30 : 90) * Math.max(0, Math.abs(a.popError) - a.window);

/** The pop, but only if it is to blame for at least half of what went wrong. */
const blame = (a, cost, off) => (cost > off * 0.5 ? popped(a) : '');

function slipped(a) {
  const { wind, time } = a.throw;
  return wind !== 0 && time > WIND_SLIP + 0.3 ? `Wound up for ${time.toFixed(1)} seconds, edges slip at ${WIND_SLIP}` : '';
}

/** Two halves of a sentence, or whichever half there is. */
function because(cause, effect) {
  if (!cause) return `${effect.charAt(0).toUpperCase()}${effect.slice(1)}.`;
  return `${cause}, ${effect}.`;
}

/** Turned too little or too much: what about your size would have fixed it? */
function round(s, a, off, how, short) {
  const spin = (length(a.L) / RAD) * (Math.abs(a.dips) > 60 && Math.abs(a.turns) < 60 ? 1 : SLIM); // degrees a second
  const time = Math.max(0.1, off / Math.max(60, spin * (TUCK - 1))).toFixed(1); // longer or shorter in a tuck
  if (short > 0) {
    const usual = (Math.abs(a.dips) + Math.abs(a.turns)) / s.airTime; // degrees a second, small and tall together
    // Let go late and you stay small for longer, which gives two thirds of the spin back.
    const pop = blame(a, airLost(s, a) * usual * (a.popError > 0 ? 0.33 : 1) + headStartLost(a), off);
    if (pop) return because(pop, `landed ${how}`);
    if (slipped(a)) return because(slipped(a), `landed ${how}`);
    if (a.smallAt < 0) return because('', `never got small, landed ${how}`);
    if (s.airTime - a.smallAt > 0.3) return because(`Opened up ${time} seconds early`, `landed ${how}`);
    return because('', `ran out of air, ${how}`);
  }
  if (a.smallAt >= 0) return because(`Stayed small ${time} seconds too long`, `went ${how}`);
  return because('', `went ${how}`);
}

/** A point seen from the lip of a jump: meters past it, and meters to its right. */
const on = (j, x, z) => (x - j.lip.x) * j.frame.fx + (z - j.lip.z) * j.frame.fz;
const aside = (j, x, z) => (z - j.lip.z) * j.frame.fx - (x - j.lip.x) * j.frame.fz;
const hand = (t) => (t < 0 ? 'left' : 'right');

/** Left at the lip and came down next to the landing: then that is the reason, not the body and not the pop. */
function offTheSide(s, a) {
  const j = W.jumpAt(a.x, a.z);
  if (!j || Math.abs(on(j, a.x, a.z)) > 2) return '';
  const far = on(j, s.p.x, s.p.z);
  const t = aside(j, s.p.x, s.p.z);
  if (far < 0 || j.lip.s + far > j.soft || Math.abs(t) <= j.halfAt(j.lip.s + far)) return '';
  return `Came down ${meters(Math.abs(t))} to the ${hand(t)}, off the side of the jump.`;
}

/** Came down in the wrong place: how far short of the landing, or how far past it. */
function wrongPlace(s, a, drop) {
  const j = W.jumpAt(a.x, a.z);
  if (!j) return drop; // some other hop
  const speed = kmh(a.lipSpeed);
  const far = on(j, s.p.x, s.p.z);
  const short = j.gap - far;
  const pop = blame(a, airLost(s, a) * a.lipSpeed, Math.abs(short));
  const before = -on(j, a.x, a.z); // meters before the lip that you left the snow
  const t = aside(j, a.x, a.z);
  if (before > 2 && before < 14 && Math.abs(t) > 2.5) return `Rode off the ${hand(t)} side of the jump, not the end.`;
  if (Math.abs(before) > 2) return drop; // some other hop
  const side = offTheSide(s, a);
  if (side) return side;
  if (short > 0.3) {
    const how = `came up ${meters(short)} short`;
    if (pop) return because(pop, how);
    if (!a.popped) return because('No pop at the lip', how);
    return because(`Hit the lip at ${speed} km/h`, how);
  }
  const past = j.lip.s + far - j.soft;
  if (past > 0) return `Hit the lip at ${speed} km/h, flew ${meters(past)} past the soft part.`;
  return drop;
}

function onTheEdge(s, a) {
  const j = W.jumpAt(a.x, a.z);
  const t = j ? aside(j, s.p.x, s.p.z) : 0;
  return j ? `Came down on the ${hand(t)} edge of the jump, ${meters(Math.abs(t))} off the middle.` : `Came down on the edge of ${called(W.standsAt(s.base.x, s.base.z))}.`;
}

/** Things carry their own names: "Mrs. Vance’s house", "the hedge", "wagon 7". The plain ones get a word in front of them. */
function called(name) {
  if (!name) return 'the hill';
  if (/^(the|a|an) |^[A-Z]|\d$/.test(name)) return name;
  return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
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
      if (m.short === 0) return because('', `landed ${off} degrees sideways`);
      return round(s, a, off, `${off} degrees ${m.short > 0 ? 'short' : 'too far'}`, m.short);
    }
    case 'tilt': {
      if (landing.feetPushed) {
        const way = landing.feetPushed > 0 ? ['forward', 'tails'] : ['back', 'tips'];
        return `Feet still pushed ${way[0]} at touchdown, ${way[1]} first, ${deg(landing.pitch)} degrees off.`;
      }
      const last = dropped(s, a);
      if (last) return last;
      const off = deg(m.tilt);
      if (flipping && m.tilt > 135) {
        return because(a.smallAt < 0 ? 'Never got small' : '', `upside down after ${(Math.round(a.dips / 180) / 2).toFixed(1)} flips`);
      }
      if (flipping && m.short !== 0) return round(s, a, off, `${off} degrees ${m.short > 0 ? 'short' : 'too far'}`, m.short);
      const side = offTheSide(s, a);
      if (side) return side;
      const pitch = landing.pitch;
      if (Math.abs(pitch) >= Math.abs(m.roll)) {
        const pop = blame(a, tipped(a), Math.abs(pitch));
        return because(pop, pitch > 0 ? `tips went in first, ${deg(pitch)} degrees too steep` : `came down on the tails, ${deg(pitch)} degrees off`);
      }
      return because('', `landed on your side, ${deg(m.roll)} degrees over`);
    }
    case 'drop': {
      let line;
      if (landing.folded) line = 'Legs already folded at touchdown. Nothing left to bend.';
      else if (!landing.knees && m.drop < landing.takes * 1.2) line = `Fell ${meters(m.drop)} onto straight legs.`;
      else line = `Fell ${meters(m.drop)}. ${LIMITS[s.limit].name} legs take ${landing.takes.toFixed(1)} here.`;
      return landing.folded ? line : wrongPlace(s, a, line);
    }
    case 'tree':
      return `${STANDS[s.met] || 'Tree'}, at ${kmh(s.speed)} km/h.`;
    case 'edge':
      return onTheEdge(s, a);
    case 'hit':
      return `Hit by ${s.met}, at ${kmh(s.metAt)} km/h.`;
    case 'wall':
      return `${s.mode === AIR ? 'Flew' : 'Skied'} into the side of ${called(s.met)} at ${kmh(s.speed)} km/h.`;
    case 'tips':
      return `Buried the tips at ${kmh(s.speed)} km/h. Weight back where the sand goes flat.`;
    case 'splits':
      return 'Feet kept drifting apart. Splits.';
    case 'shins':
    case 'across':
    case 'short':
    case 'hard':
    case 'leaning':
      return onTheRail(kind, s, a, m);
    case 'water':
      // The Coldwater needs no number. Anywhere else the number is the lesson (p.43).
      return s.surface === SURFACES.water ? 'Wet.' : `Too slow for water. ${kmh(PLANES)} km/h, you had ${Math.min(kmh(PLANES) - 1, kmh(s.had))}.`;
    case 'bail':
      return 'Bailed.';
    default:
      return 'Lost it.';
  }
}

/** The four ends of the map (p.29), for somebody who has gone past one of them. */
export function whyTheEnd(end, s) {
  switch (end) {
    case 'river':
      return 'Wrong side of the river.';
    case 'rope':
      return 'Anjali says your name on the radio. Once.';
    case 'haze':
      return 'The haze closed in. Somewhere in it you turned around.';
    default: {
      const far = s.mode === AIR ? Math.round(Math.hypot(s.p.x - s.flight.x, s.p.z - s.flight.z)) : 0;
      return far > 3 && far < 40 ? `The gorge is 40 meters across. You flew ${far}.` : 'The gorge is 40 meters across. Nobody has landed it yet.';
    }
  }
}

/** Meeting a rail the wrong way. `s.slide` still knows how (railaim.js, rail.js). */
function onTheRail(kind, s, a, m) {
  const o = s.slide;
  switch (kind) {
    case 'shins':
      if (s.mode !== AIR) return `Skied into the rail at ${kmh(s.speed)} km/h. Its top is ${meters(o.up)} up.`;
      return because(popped(a) || (a.popped ? '' : 'No pop at the edge'), `shins into the rail, ${meters(o.up)} too low`);
    case 'across':
      return `Met the rail ${deg(o.across)} degrees across it. Come in along it.`;
    case 'short':
      return `Skis ${deg(o.across)} degrees ${o.front ? 'short of' : 'past'} lying across the rail.`;
    case 'hard':
      return `Fell ${meters(m.drop)} onto ${o.made}. ${LIMITS[s.limit].name} legs take ${o.takes.toFixed(1)} there.`;
    default: {
      if (Math.abs(m.roll) > Math.abs(m.pitch)) return `Came onto the rail leaning ${deg(m.roll)} degrees to the ${hand(m.roll)}.`;
      return `Came onto the rail ${m.pitch > 0 ? 'tips' : 'tails'} first, ${deg(m.pitch)} degrees off.`;
    }
  }
}

/** A shoulder dropped at the very end of a flip twists you off the landing. */
function dropped(s, a) {
  const left = s.airTime - a.dropAt;
  if (a.dropAt < 0 || left > 0.5) return '';
  return `Dropped a shoulder with ${Math.max(0.1, left).toFixed(1)} seconds left. That starts a twist.`;
}
