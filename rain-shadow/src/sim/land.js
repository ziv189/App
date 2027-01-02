// What a landing costs you (p.46, p.57, p.68). A straight air is only worth doing a hundred
// times if coming down can go wrong, so everything you leave undone up there counts here: a
// hand still on a ski, feet still sideways, legs still folded, knees you forgot to bend.

import { GRAVITY, HELP, legsOf, LIMITS, RAD } from './numbers.js';
import { clamp, copy, cross, dot, flatten, length, normalize, qrotate, ramp, set, vec } from './vec.js';
import * as W from './world.js';

// How much of the drop your legs can take without soft knees. Bend them as you touch and they
// take all of it. The more help, the more your knees do by themselves.
export const STIFF = { cruise: 0.92, session: 0.85, feet: 0.78 };
const KNEES_BEFORE = 0.26; // a squeeze that starts this long before touchdown is soft knees
const SWIVEL = 40; // degrees both skis can point aside
const TIP = 18; // degrees the tips lift when both feet go forward
const HALF = 0.6; // meters from your boots to where a ski still carries you
const CREASE = Math.cos(20 * RAD); // two sides that meet at more than this make a crest, or a crease

export const landing = {
  grade: '', kind: '', off: 0, load: 0, heading: 0, pitch: 0, takes: 0,
  knees: false, folded: false, fromFeet: false, feetPushed: 0, holding: false, crossed: false, almost: false,
};

const UP = vec(0, 1, 0);
const AHEAD = vec(0, 0, -1);
const _a = vec();
const _n = vec();
const _f = vec();
const _r3 = vec();
const _t = vec();
const _m = vec();
const _best = vec();
const _g = W.makeSample();
export const judged = { heading: 0, pitch: 0, roll: 0, tilt: 0, tipped: 0, leaned: 0, drop: 0, short: 0, switched: false, speed: 0 };

/**
 * Skis are almost two meters long. On a crest, in a crease and on the ridge of a roof they lie across both sides, and then
 * the side counts that suits you best, or something in between. Anywhere else the ground is what it is right under you.
 */
function underTheSkis(s, up) {
  copy(_best, _n);
  for (let i = 0; i < 4; i++) {
    const a = i < 2 ? _f : _r3;
    const by = i % 2 ? HALF : -HALF;
    W.sample(s.base.x + a.x * by, s.base.z + a.z * by, _g);
    set(_m, _g.nx, _g.ny, _g.nz);
    if (_g.cut || dot(_m, _n) > CREASE) continue;
    if (dot(_m, up) > dot(_best, up)) copy(_best, _m);
    normalize(set(_m, _m.x + _n.x, _m.y + _n.y, _m.z + _n.z));
    if (dot(_m, up) > dot(_best, up)) copy(_best, _m);
  }
  return _best;
}

/**
 * How far off is this landing? Heading against the way you are moving, lean against the slope,
 * and the hit as a drop onto flat ground (p.46).
 */
export function measureLanding(s, a, g) {
  set(_n, g.nx, g.ny, g.nz);
  const up = qrotate(_a, s.q, UP);
  qrotate(_f, s.q, AHEAD);
  if (Math.abs(dot(_f, _n)) > 0.985) copy(_f, s.f);
  flatten(_f, _n);
  cross(_r3, _f, _n);
  const down = -dot(s.v, _n);
  copy(_t, s.v);
  _t.x += _n.x * down;
  _t.y += _n.y * down;
  _t.z += _n.z * down;
  const speed = length(_t);
  let heading = 0;
  let switched = false;
  if (speed > 1.2) {
    const ahead = dot(_t, _f);
    const side = dot(_t, _r3);
    heading = Math.atan2(side, ahead); // + when the skis have turned left of where you're going
    if (Math.abs(heading) > Math.PI / 2) {
      switched = true;
      heading -= Math.sign(heading) * Math.PI;
    }
  } else {
    switched = s.switched;
  }
  judged.heading = heading / RAD;
  judged.switched = switched;
  judged.drop = (down * down) / (2 * GRAVITY);
  judged.tipped = Math.atan2(dot(up, _f), dot(up, _n)) / RAD; // how you stand on the ground right under you, and...
  judged.leaned = Math.atan2(dot(up, _r3), dot(up, _n)) / RAD;
  underTheSkis(s, up);
  flatten(_f, _best);
  cross(_r3, _f, _best);
  const over = dot(up, _best);
  judged.pitch = Math.atan2(dot(up, _f), over) / RAD; // ...how that counts. + is over the tips
  judged.roll = Math.atan2(dot(up, _r3), over) / RAD;
  judged.tilt = Math.acos(clamp(over, -1, 1)) / RAD;
  // Short of the landing (1) or past it (-1), going by the way you were turning.
  if (Math.abs(a.L.y) > 0.15 * length(a.L)) judged.short = -Math.sign(heading) * Math.sign(a.L.y);
  else if (Math.abs(a.L.x) > 0.1) judged.short = Math.sign(judged.pitch) * (switched ? -1 : 1) * Math.sign(a.L.x);
  else judged.short = 0;
  judged.speed = speed;
  return judged;
}

/** `m` is what measureLanding found, `s` the skier in the last moment of the flight. */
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
  out.feetPushed = Math.abs(lift) > Math.abs(m.pitch) + 4 ? -Math.sign(lift) : 0; // 1 forward, -1 back
  const tilt = Math.hypot(out.pitch, m.roll);

  // Knees.
  out.knees = s.crouch > 0.06 && s.time - s.kneesAt < KNEES_BEFORE;
  out.folded = !out.knees && s.leg < 0.72 && !s.flight.hop;
  let give = out.knees ? 1 : STIFF[s.help];
  if (out.folded) give = help.landing === 25 ? 0.75 : 0.6;
  out.takes = surface.absorbs * legsOf(s) * give;
  out.load = m.drop / out.takes;

  // Sand has nothing to catch an edge on, so it forgives skis that land crooked. A drift you took
  // off in is a drift you can land in.
  const forgives = sand ? (s.flight.thrown ? 12 : 40) : 0;
  const offHeading = (Math.abs(out.heading) / (lim.save + forgives)) * ramp(m.speed, 1.2, 3.5); // at walking pace nobody falls over his own skis
  const offTilt = tilt / (lim.save * 1.08);
  out.off = Math.max(offHeading, offTilt);

  out.holding = s.grab[0].hold > 0.5 || s.grab[1].hold > 0.5;
  const letGo = Math.min(s.time - s.grab[0].letGo, s.time - s.grab[1].letGo);
  const apart = Math.min(1, Math.max(0, feet.rx - feet.lx) / 2 + Math.abs(feet.ly - feet.ry) / 2.4) * share;
  out.crossed = (feet.lx - feet.rx) / 2 * share > 0.55;

  out.kind = '';
  if (out.off > 1) out.kind = offTilt > offHeading ? 'tilt' : 'heading';
  if (out.load > 1 && out.load > out.off) out.kind = 'drop';
  else if (out.holding && m.drop > (sand ? 1.4 : 0.5)) out.kind = 'hand'; // sand lets you keep it on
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
