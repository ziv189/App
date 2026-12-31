// What a landing costs you (p.46, p.57, p.68). A straight air is only worth doing a hundred
// times if coming down can go wrong, so everything you leave undone up there counts here: a
// hand still on a ski, feet still sideways, legs still folded, knees you forgot to bend.

import { HELP, LIMITS } from './numbers.js';
import { ramp } from './vec.js';

// How much of the drop your legs can take without soft knees. Bend them as you touch and they
// take all of it. The more help, the more your knees do by themselves.
const STIFF = { cruise: 0.92, session: 0.85, feet: 0.78 };
const KNEES_BEFORE = 0.26; // a squeeze that starts this long before touchdown is soft knees
const SWIVEL = 40; // degrees both skis can point aside
const TIP = 18; // degrees the tips lift when both feet go forward

export const landing = {
  grade: '', kind: '', off: 0, load: 0, heading: 0, pitch: 0, takes: 0,
  knees: false, folded: false, fromFeet: false, holding: false, crossed: false, almost: false,
};

/** `m` is the measured landing from air.js, `s` the skier in the last moment of the flight. */
export function judge(s, m, surface) {
  const out = landing;
  const lim = LIMITS[s.limit];
  const help = HELP[s.help];
  const sand = surface.kind === 'sand';
  const feet = s.feet;

  // The skis point where the feet put them.
  const share = help.landing === 25 ? 0 : help.landing > 0 ? 0.6 : 1;
  const aside = -((feet.lx + feet.rx) / 2) * SWIVEL * share * (m.switched ? -1 : 1);
  const lift = -((feet.ly + feet.ry) / 2) * TIP * share;
  out.heading = m.heading + aside;
  out.pitch = m.pitch + lift;
  out.fromFeet = Math.abs(aside) > Math.abs(m.heading) + 4;
  const tilt = Math.hypot(out.pitch, m.roll);

  // Knees.
  out.knees = s.crouch > 0.06 && s.time - s.kneesAt < KNEES_BEFORE;
  out.folded = !out.knees && s.leg < 0.72 && !s.flight.hop;
  let give = out.knees ? 1 : STIFF[s.help];
  if (out.folded) give = help.landing === 25 ? 0.75 : 0.6;
  out.takes = surface.absorbs * lim.legs * give;
  out.load = m.drop / out.takes;

  // Sand has nothing to catch an edge on, so it forgives skis that land crooked. A drift you took
  // off in is a drift you can land in.
  const forgives = sand ? (s.flight.thrown ? 12 : 40) : 0;
  const offHeading = Math.abs(out.heading) / (lim.save + forgives);
  const offTilt = tilt / (lim.save * 1.08);
  out.off = Math.max(offHeading, offTilt);

  out.holding = s.grab[0].hold > 0.5 || s.grab[1].hold > 0.5;
  const letGo = Math.min(s.time - s.grab[0].letGo, s.time - s.grab[1].letGo);
  const apart = Math.min(1, Math.max(0, feet.rx - feet.lx) / 2 + Math.abs(feet.ly - feet.ry) / 2.4) * share;
  out.crossed = (feet.lx - feet.rx) / 2 * share > 0.55;

  out.kind = '';
  if (out.off > 1) out.kind = offTilt > offHeading ? 'tilt' : 'heading';
  if (out.load > 1 && out.load > out.off) out.kind = 'drop';
  else if (out.holding && m.drop > 0.5) out.kind = 'hand';
  else if (out.crossed && m.drop > 0.3) out.kind = 'crossed';

  if (out.kind) out.grade = 'crash';
  else if (out.off > 0.85 || out.load > 0.93 || out.holding || letGo < 0.1) out.grade = 'sketchy';
  else if (out.off > 0.62 || out.load > 0.82 || apart > 0.5) out.grade = 'hand drag';
  else if (out.off > 0.36 || out.load > 0.62 || letGo < 0.2 || s.flight.helped > 0.1) out.grade = 'clean';
  else out.grade = out.knees ? 'stomped' : 'clean';
  // Everything was right except the knees, and there is still a moment to bend them.
  out.almost = out.grade === 'clean' && !out.knees && out.off <= 0.36 && letGo >= 0.2 && s.flight.helped <= 0.1;
  return out;
}

/** How much speed is left after each kind of landing. */
export const KEEPS = { stomped: 1, clean: 0.98, 'hand drag': 0.92, sketchy: 0.8, crash: 1, '': 1 };

/** How shaky you ride away. */
export const SHAKES = { stomped: 0, clean: 0.12, 'hand drag': 0.55, sketchy: 1, crash: 0, '': 0 };

/** Feet and hands come home by themselves before a landing on Cruise: 1 free, 0 home. */
export function homeward(helpName, landIn) {
  return HELP[helpName].landing === 25 ? ramp(landIn, 0.12, 0.4) : 1;
}
