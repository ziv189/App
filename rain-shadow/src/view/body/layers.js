// What the body is trying to do right now. Every moment of the ride is a mix of a few poses from
// poses.js plus small additions: leaning, winding up, a push, a wobble. The result is only a wish;
// springs in pose.js take the body there, so nothing here has to be smooth.
//
// `g` is the wish (a row of numbers, see poses.js), `s` the moment the game hands us, `m` what the
// body remembers (memory.js).

import { clamp, mix, ramp } from '../../sim/vec.js';
import * as P from './poses.js';

const { AT, COUNT } = P;
const RAD = Math.PI / 180;

export const both = (p) => [p, P.mirror(p)]; // [as written, the other way round]
const FLOATS = both(P.FLOAT);
const WINGS = both(P.WINGS);
const WOUND = both(P.WOUND);
const SET = both(P.SET);
const WIDE = both(P.SPIN_WIDE);
const OPENED = both(P.OPENED);
const FLUNG = both(P.FLUNG);
const DIVED = both(P.DIVED);
const TIGHT = both(P.SPIN_TIGHT);
const DROPPED = both(P.DROPPED);
const BOWED = both(P.BOWED);
const SPLIT_LEGS = both(P.SPLIT_LEGS);
const CROSSED = both(P.CROSSED);
const X = both(P.X);
const HEELS = both(P.HEELS);
const PIKED = both(P.PIKED);
const ROUND = both(P.ROUND);
const CORK_LOW = both(P.CORK_LOW);
const RISEN = both(P.RISEN);
const SWITCH = both(P.SWITCH);
const BACKED = both(P.BACKED);
const HOME = both(P.SPIN_HOME);
const ON_TIPS = both(P.ON_TIPS);
const OFF_TIPS = both(P.OFF_TIPS);
const COMB = both(P.COMB);
const PRESSED = both(P.PRESSED);
const ON_NOSE = both(P.ON_NOSE);
const CALM = both(P.SWITCH_CALM);
const FIST = both(P.FIST);
const KICKED = both(P.KICKED);

export const wave = (t, a, b, c) => 0.5 * Math.sin(t * a + c) + 0.32 * Math.sin(t * b + 2.1 * c) + 0.18 * Math.sin(t * (a + b) * 0.83 + 4.7 * c);

export function copyIn(g, p) {
  for (let i = 0; i < COUNT; i++) g[i] = p[i];
}

export function mixIn(g, p, k) {
  if (k <= 0) return;
  for (let i = 0; i < COUNT; i++) g[i] += (p[i] - g[i]) * k;
}

/** Only the arms and the trunk, or only the legs, of a pose. */
const LEG_FROM = AT.footX[0] - AT.swing[0];
const PER_SIDE = AT.swing[1] - AT.swing[0];
const isLeg = (i) => i >= AT.swing[0] && (i - AT.swing[0]) % PER_SIDE >= LEG_FROM;
const UPPER = [];
for (let i = 0; i < COUNT; i++) if (!isLeg(i)) UPPER.push(i);

export function mixUpper(g, p, k) {
  if (k <= 0) return;
  for (let j = 0; j < UPPER.length; j++) {
    const i = UPPER[j];
    g[i] += (p[i] - g[i]) * k;
  }
}

const LEGS = [];
for (let i = 0; i < COUNT; i++) if (isLeg(i)) LEGS.push(i);

export function mixLegs(g, p, k) {
  if (k <= 0) return;
  for (let j = 0; j < LEGS.length; j++) {
    const i = LEGS[j];
    g[i] += (p[i] - g[i]) * k;
  }
}

/** Add `by` to a pair of numbers, one per side. */
export function add(g, pair, left, right) {
  g[pair[0]] += left;
  g[pair[1]] += right;
}

/** Small corrections that never stop (p.13). `k` 1 is a calm ride, 3 is hanging on. `busy` is for the arms. */
export function alive(g, m, k, sway, busy = 1) {
  const t = m.clock;
  const d = RAD * k;
  g[AT.pitch] += d * 1.7 * wave(t, 1.9, 3.1, 0.4);
  g[AT.roll] += d * 1.9 * wave(t, 1.5, 2.7, 1.9) * sway;
  g[AT.yaw] += d * 2.4 * wave(t, 1.1, 2.3, 3.3);
  g[AT.hipYaw] += d * 1.2 * wave(t, 1.3, 2.1, 5.0);
  g[AT.hipRoll] += d * 1.4 * wave(t, 1.7, 2.9, 0.9) * sway;
  g[AT.sink] += 0.006 * k * wave(t, 2.4, 4.1, 2.6);
  g[AT.shift] += 0.005 * k * wave(t, 1.4, 2.6, 4.2);
  g[AT.look] += d * 3 * wave(t, 0.7, 1.3, 1.2);
  g[AT.nod] += d * 1.2 * wave(t, 0.9, 1.9, 2.2);
  // The arms do most of the balancing, each one on its own.
  const e = d * busy;
  add(g, AT.swing, e * 5.5 * wave(t, 1.7, 3.3, 0.7), e * 6 * wave(t, 1.45, 2.9, 3.9));
  add(g, AT.out, e * 4.5 * wave(t, 1.9, 3.7, 2.4), e * 4.5 * wave(t, 2.1, 3.4, 5.6));
  add(g, AT.bend, e * 5 * wave(t, 1.3, 2.9, 4.4), e * 5 * wave(t, 1.6, 3.1, 1.5));
  add(g, AT.wrist, e * 5 * wave(t, 2.3, 3.9, 0.2), e * 5 * wave(t, 2.0, 4.3, 2.9));
  add(g, AT.knee, d * 2.6 * wave(t, 1.8, 3.5, 6.1), d * 2.6 * wave(t, 2.2, 3.2, 3.1));
  add(g, AT.footZ, 0.007 * k * wave(t, 1.1, 1.9, 1.1), 0.007 * k * wave(t, 1.2, 2.2, 4.0));
}

// ------------------------------------------------------------------------------------- on the ground

export function onGround(g, s, m) {
  const speed = s.speed;
  const rolling = ramp(speed, 0.4, 2.4);
  copyIn(g, P.STAND);
  mixIn(g, P.RIDE, rolling);
  mixIn(g, P.RIDE_FAST, ramp(speed, 6, 18) * (1 - m.sand));
  mixIn(g, P.RIDE_SAND, rolling * m.sand);

  // Setting down for a jump. The chest follows the legs, whoever folded them.
  const folded = clamp((0.9 - s.leg) / 0.35, 0, 1);
  const low = Math.max(s.crouch, 0.5 * folded);
  mixIn(g, P.CROUCH, low);
  mixIn(g, P.LOADED, ramp(s.setting, 0.1, 0.8) * s.crouch);

  // With time to spare: right down on the heels, hands on the knees or at the hips.
  mixIn(g, P.SIT, m.sit);
  if (m.easy > 0 && m.style > 0) mixIn(g, m.style === 1 ? P.ON_KNEES : P.AT_HIPS, m.easy);

  // Special ways to stand.
  mixIn(g, P.PLOW, s.plow);
  mixIn(g, P.SPLIT, ramp(s.spread, 0.15, 0.85));
  if (s.spread > 0.01) g[AT.sink] += 0.06 * s.spread;

  // Turning: legs lean, trunk stays up. `lean` is already in the whole body, so take some of it
  // back out. Shoulders stay facing down the hill while the skis come round underneath.
  const lean = s.lean;
  const side = clamp(lean / 0.75, -1, 1); // + to the body's right
  const steep = Math.abs(side);
  const free = 1 - 0.6 * s.crouch;
  g[AT.roll] -= lean * 0.62 * free;
  g[AT.hipRoll] -= lean * 0.34 * free;
  const counter = lean * 0.28 * free - clamp(s.swing * 0.09, -0.2, 0.2) * (s.pivot === 0 ? 1 : 0);
  g[AT.yaw] += counter;
  g[AT.hipYaw] += counter * 0.45;
  g[AT.sink] += 0.03 * steep;
  // Both arms go wide (Video 1 at 15.5 s), the outside one low and straight, the inside one higher.
  const inR = Math.max(0, side);
  const inL = Math.max(0, -side);
  add(g, AT.out, 27 * RAD * inL + 18 * RAD * inR, 27 * RAD * inR + 18 * RAD * inL);
  add(g, AT.swing, 16 * RAD * inL + 4 * RAD * inR, 16 * RAD * inR + 4 * RAD * inL);
  add(g, AT.bend, -6 * RAD * inL - 22 * RAD * inR, -6 * RAD * inR - 22 * RAD * inL);
  add(g, AT.footZ, 0.07 * inL - 0.03 * inR, 0.07 * inR - 0.03 * inL); // the inside ski leads
  // A long one: the outside arm level all the way through, the other hand stays at the knee.
  const long = ramp(Math.abs(lean), 0.35, 0.55) * (1 - m.hard) * (1 - s.crouch) * (s.switched ? 0 : 1);
  if (long > 0) {
    const o = side > 0 ? 0 : 1;
    g[AT.out[o]] += (80 * RAD - g[AT.out[o]]) * long;
    g[AT.swing[o]] += (10 * RAD - g[AT.swing[o]]) * long;
    g[AT.bend[o]] += (10 * RAD - g[AT.bend[o]]) * long;
  }

  // Feet doing different things: the knee goes with its own ski, the weight sits over the busy one.
  const way = s.switched ? -1 : 1;
  const el = s.edgeL * way;
  const er = s.edgeR * way;
  const apart = (er - el) * 0.5; // + both skis on their outside edges
  add(g, AT.knee, 14 * RAD * apart, 14 * RAD * apart);
  g[AT.side] -= (s.loadR - 0.5) * 0.05;

  // Hockey stop, and any slide that isn't a carve: skis across, chest down the hill.
  if (m.hard > 0.01) {
    const k = m.hard;
    g[AT.yaw] += clamp(m.slipTo * 0.8, -1.15, 1.15) * k;
    g[AT.hipYaw] += clamp(m.slipTo * 0.3, -0.42, 0.42) * k;
    g[AT.pitch] += 9 * RAD * k;
    g[AT.sink] += 0.07 * k;
    const w = m.slipTo > 0 ? 1 : 0; // the hand nearer the valley reaches out ahead
    g[AT.out[w]] += (34 * RAD) * k;
    g[AT.out[1 - w]] += 22 * RAD * k;
    g[AT.swing[w]] += 34 * RAD * k;
    g[AT.swing[1 - w]] += 12 * RAD * k;
    g[AT.bend[w]] -= 24 * RAD * k;
    g[AT.bend[1 - w]] -= 18 * RAD * k;
    g[AT.footX[0]] += 0.05 * k;
    g[AT.footX[1]] += 0.05 * k;
    // It begins low: hips nearly on the heels, trunk upright, the hand away from the valley up at the helmet.
    const { low } = m;
    g[AT.sink] += (0.12 + 0.1 * m.seat) * low;
    g[AT.hipPitch] -= 14 * RAD * low;
    g[AT.pitch] -= 20 * RAD * low;
    g[AT.swing[1 - w]] += (126 * RAD) * low * (1 - m.seat);
    g[AT.out[1 - w]] -= 18 * RAD * low;
    if (m.seat > 0) {
      // Right out of a landing: one leg stretched flat down the hill, and the hand on the other side goes to the snow.
      const q = m.seat * low;
      g[AT.footX[w]] += 0.3 * q;
      g[AT.shift] -= 0.05 * q;
      g[AT.swing[1 - w]] += (-16 * RAD - g[AT.swing[1 - w]]) * q;
      g[AT.out[1 - w]] += (40 * RAD - g[AT.out[1 - w]]) * q;
      g[AT.bend[1 - w]] += (4 * RAD - g[AT.bend[1 - w]]) * q;
    }
  }

  // Riding backward: half open, looking over a shoulder.
  if (m.over > 0.01) {
    const p = SWITCH[m.overDir > 0 ? 0 : 1];
    // Down backward, the eyes stay on the snow at the ski tips first.
    const k = m.over * (1 - 0.45 * s.crouch) * (m.hit > 0.3 ? ramp(m.landed, 0.45, 1) : 1);
    g[AT.yaw] += p[AT.yaw] * k;
    g[AT.hipYaw] += p[AT.hipYaw] * k;
    g[AT.look] += p[AT.look] * k;
    mixUpper(g, p, 0.75 * k * (1 - s.crouch));
    add(g, AT.footZ, p[AT.footZ[0]] * k, p[AT.footZ[1]] * k);
    if (m.loll > 0) {
      // After a second nobody holds that any more. A look over the shoulder now and then is enough.
      mixIn(g, CALM[m.overDir > 0 ? 0 : 1], m.loll * m.over);
      g[AT.look] += m.overDir * 34 * RAD * m.loll * ramp(Math.sin(m.backs * 4.2), 0.55, 0.9);
    }
  }

  // Swinging the skis round on the spot: shoulders first, arms out, a moment of light feet.
  if (s.pivot !== 0) {
    const d = Math.sign(s.pivot);
    const k = Math.min(1, Math.abs(s.pivot));
    g[AT.yaw] += d * 34 * RAD * k;
    g[AT.look] += d * 30 * RAD * k;
    add(g, AT.out, 34 * RAD, 34 * RAD);
    add(g, AT.swing, 22 * RAD, 22 * RAD);
    g[AT.sink] -= 0.04 * Math.sin(Math.min(Math.PI, Math.abs(s.pivot)));
  }

  windingUp(g, s, m);
  pushing(g, s, m);
  standing(g, s, m, 1 - rolling);
  landing(g, s, m);

  // A hand on the snow. The trunk has to come down to it; pose.js finishes the job.
  // Both hands down means sitting right back (p.55, Layback).
  const lay = Math.min(m.combL, m.combR);
  if (m.combL - lay > 0.01) mixUpper(g, COMB[1], (m.combL - lay) * 0.85);
  if (m.combR - lay > 0.01) mixUpper(g, COMB[0], (m.combR - lay) * 0.85);
  mixIn(g, P.LAYBACK, lay);
  onOneEnd(g, s, m);
  if (m.cheers > 0) {
    if (m.cheer === 2) mixUpper(g, P.ON_HEAD, m.cheers);
    else {
      mixUpper(g, FIST[m.lead], m.cheers);
      g[AT.swing[1 - m.lead]] += 9 * RAD * m.cheers * Math.sin(m.clock * 11); // and it shakes a little
    }
  }

  if (s.kick !== 0) {
    // Long legs push the whole body up over the hand.
    const k = ramp(Math.abs(s.kick), 0, 0.5);
    mixIn(g, KICKED[s.kick < 0 ? 0 : 1], k);
    g[AT.sink] -= 0.3 * k;
  }
  letGo(g, m, 0.75);
  mixUpper(g, DIVED[m.windDir > 0 ? 0 : 1], m.dive);
  // Braced for a spin you stand tall, however deep the crouch is that the legs are loading, and taller toward the lip.
  if (m.tall > 0) g[AT.sink] = mix(g[AT.sink], s.leg - 0.88 - 0.08 * ramp(s.lipIn, 0.3, 0.05), m.tall);

  if (s.butter !== 0 && s.sand) {
    // Stretched out over the tips on a crest that is going.
    const dir = s.butter > 0 ? 0 : 1;
    mixIn(g, ON_TIPS[dir], ramp(s.buttered, 0, 0.2));
    mixIn(g, OFF_TIPS[dir], ramp(s.buttered, 0.42, 0.56));
    // Those are for level snow. What the crest already tips you forward by, you don't have to lean.
    const part = clamp(1 + m.back / PLANK, 0.3, 1.12);
    g[AT.shift] *= part;
    g[AT.sink] -= 0.35 * (1 - part);
    g[AT.hipPitch] *= part;
    g[AT.pitch] += (part - 1) * PLANK;
  }

  // On a slope the whole body stands square to the snow. The chest doesn't go all the way with it:
  // on the dune in Video 3 it is only 10 to 20 degrees ahead of the slope.
  const upright = clamp(m.back, -0.7, 0.7) * (1 - 0.5 * s.crouch) * (1 - m.bows);
  g[AT.pitch] += upright * 0.55;
  g[AT.hipPitch] += upright * 0.24;

  // Weight on the tips or the tails.
  g[AT.shift] += s.weight * 0.05;
  g[AT.pitch] += s.weight * 6 * RAD;

  // How much of a handful this is: speed, soft snow, a ski letting go, sand giving way, tips digging in.
  const rough = s.surface === 2 ? 0.6 : 0;
  const loose = Math.max(s.looseL, s.looseR);
  const slab = ramp(s.slab, 0, 0.4);
  const tired = ramp(s.windTime, 1.1, 1.7);
  const k = 0.45 + 0.6 * ramp(speed, 1, 14) + 0.5 * ramp(speed, 14, 26) + rough + 0.9 * loose + 0.9 * slab + 1.2 * s.dig + 0.8 * tired;
  // "Arms are never still. They swing, reach and balance, and the two of them do different things" (p.12). On
  // sand most of all (Video 3). On a fast run-in on snow they are calmer (Video 1 at 5 s).
  const busy = 1 + rolling * mix(0.7, 5.2, m.sand) * (1 - 0.45 * s.crouch) * (1 - 0.5 * s.setting);
  alive(g, m, k * (1 - 0.35 * s.setting), 1, busy);
  // Now one hand leads, now the other.
  const ahead = clamp(2.2 * wave(m.clock, 1.9, 3.1, 1.2), -1, 1) * rolling * mix(4, 15, m.sand) * RAD * (1 - 0.7 * low);
  add(g, AT.swing, ahead, -ahead);
  if (loose > 0.05) {
    // That ski chatters before it goes (p.46).
    const b = m.clock * 47;
    g[AT.toe[0]] += 3.2 * RAD * s.looseL * Math.sin(b);
    g[AT.toe[1]] += 3.2 * RAD * s.looseR * Math.sin(b * 1.13 + 1);
    g[AT.sink] += 0.006 * loose * Math.sin(b * 0.93);
  }
  if (s.dig > 0.05) {
    // Tips going under: sit back, arms up and round.
    g[AT.shift] -= 0.07 * s.dig;
    g[AT.pitch] -= 16 * RAD * s.dig;
    add(g, AT.swing, 60 * RAD * s.dig, 30 * RAD * s.dig);
    add(g, AT.out, 24 * RAD * s.dig, 34 * RAD * s.dig);
  }
}

/** Up on the tips or the tails (sim/press.js), and round on them. */
function onOneEnd(g, s, m) {
  const tails = Math.max(0, -s.pressing);
  const tips = Math.max(0, s.pressing);
  if (tails + tips < 0.01 || s.sand) return;
  const i = s.windDir > 0 ? 1 : 0; // the chest is turned away from where the skis will go
  mixIn(g, PRESSED[i], tails);
  mixIn(g, ON_NOSE[i], tips);
  // The skis rise a little, and a tenth of a second later one hand jumps up. The other one stays quiet.
  const save = Math.max(0, Math.sin(m.clock * 6.9 - 0.7)) * (tails + 0.5 * tips) * (s.butter === 0 && s.wind === 0 ? 1 : 0);
  g[AT.swing[1 - i]] += 50 * RAD * save;
  g[AT.out[1 - i]] += 20 * RAD * save;
  const turning = s.butter !== 0 ? 1 : Math.min(1, Math.abs(s.pivot));
  if (turning > 0) {
    // Shoulders first, arms out, and the skis come round after them.
    const d = s.butter !== 0 ? Math.sign(s.butter) : Math.sign(s.pivot);
    const t = s.butter !== 0 ? s.buttered : 0.3;
    const j = d > 0 ? 0 : 1;
    mixUpper(g, OPENED[j], 0.7 * turning * (1 - ramp(t, 0.1, 0.3)));
    g[AT.yaw] += d * mix(-10, 48, ramp(t, 0, 0.22)) * RAD * turning;
    add(g, AT.out, 34 * RAD * turning, 34 * RAD * turning);
    add(g, AT.bend, -40 * RAD * turning * tails, -40 * RAD * turning * tails);
    g[AT.look] += d * 30 * RAD * turning;
  }
}

/** Shoulders turned the opposite way first, for as long as the bumper is held. */
export function windingUp(g, s, m) {
  const w = s.wind;
  if (w <= 0.001) return;
  const k = Math.min(1, w * 1.15);
  const dir = s.windDir > 0 ? 0 : 1;
  const set = Math.max(m.set, 0.6 * m.tall);
  mixUpper(g, WOUND[dir], k * (2 - k) * 0.95 * (1 - m.loose) * (1 - set));
  mixUpper(g, SET[dir], set * (1 - m.loose));
  mixUpper(g, OPENED[dir], Math.max(m.tall, 0) * ramp(s.lipIn, 0.46, 0.27) * (1 - m.loose));
  mixLegs(g, SET[dir], m.set);
  if (m.toe > 0) add(g, AT.toe, (dir === 0 ? -20 : -12) * RAD * m.toe, (dir === 0 ? -12 : -20) * RAD * m.toe);
  // Past 1.2 seconds it starts to shake.
  const late = ramp(s.windTime, 1.1, 2);
  if (late > 0) g[AT.yaw] += 3 * RAD * late * Math.sin(m.clock * 31);
}

/**
 * One push without poles is a step as on skates, one leg and then the other. Its ski turns out and stands on the inner edge,
 * the leg pushes away to the side and back, the body glides on over the other one, and the arms swing against it.
 */
function skating(g, m) {
  const t = m.push;
  if (t > 0.7) return;
  const p = m.pushes % 2; // the leg that pushes
  const o = 1 - p;
  const way = p === 0 ? 1 : -1; // the body goes away from it, + to the right
  const k = ramp(t, -0.02, 0.1) * (1 - ramp(t, 0.44, 0.7));
  const away = ramp(t, 0.05, 0.32) * (1 - ramp(t, 0.4, 0.68));
  const lifted = ramp(t, 0.28, 0.4) * (1 - ramp(t, 0.5, 0.68));
  const through = ramp(t, 0.02, 0.34);
  g[AT.side] -= way * 0.09 * k;
  g[AT.sink] += 0.10 * ramp(t, -0.02, 0.12) * (1 - ramp(t, 0.16, 0.5));
  g[AT.shift] += 0.06 * k;
  g[AT.hipPitch] += 10 * RAD * k;
  g[AT.pitch] += 15 * RAD * k;
  g[AT.roll] += way * 9 * RAD * k;
  g[AT.hipRoll] += way * 5 * RAD * k;
  g[AT.yaw] += way * 17 * RAD * k * through;
  g[AT.look] -= way * 14 * RAD * k * through;
  g[AT.toe[p]] += 27 * RAD * k;
  g[AT.edge[p]] -= 17 * RAD * k * (1 - lifted);
  g[AT.footX[p]] += 0.05 * k + 0.17 * away;
  g[AT.footZ[p]] -= 0.27 * away;
  g[AT.footY[p]] += 0.085 * lifted;
  g[AT.knee[p]] += 8 * RAD * k;
  g[AT.toe[o]] += 7 * RAD * k;
  g[AT.footZ[o]] += 0.07 * k;
  for (let i = 0; i < 2; i++) {
    const swing = (i === p ? mix(-8, 42, through) : mix(14, -50, through)) * RAD;
    const bend = (i === p ? 54 : 24) * RAD;
    g[AT.swing[i]] += (swing - g[AT.swing[i]]) * k;
    g[AT.bend[i]] += (bend - g[AT.bend[i]]) * k;
    g[AT.out[i]] += (24 * RAD - g[AT.out[i]]) * k * 0.7;
  }
}

/** One push: both poles in, the trunk crunches down on them, the hands swing through past the hips. */
function pushing(g, s, m) {
  if (!m.poles) {
    skating(g, m);
    return;
  }
  const t = m.push;
  if (t > 0.62) return;
  const in_ = ramp(t, -0.02, 0.1);
  const through = ramp(t, 0.12, 0.37);
  const done = ramp(t, 0.38, 0.62); // home in time for the next one
  const k = in_ * (1 - done);
  // Hands start high and ahead and end behind the hips.
  const swing = mix(74, -46, through) * RAD;
  const bend = mix(66, 14, through) * RAD;
  for (let i = 0; i < 2; i++) {
    g[AT.swing[i]] += (swing - g[AT.swing[i]]) * k;
    g[AT.bend[i]] += (bend - g[AT.bend[i]]) * k;
    g[AT.out[i]] += (21 * RAD - g[AT.out[i]]) * k;
    g[AT.wrist[i]] += (mix(-34, 48, through) * RAD - g[AT.wrist[i]]) * k;
  }
  const crunch = ramp(t, 0.03, 0.16) * (1 - ramp(t, 0.32, 0.6));
  g[AT.pitch] += 26 * RAD * crunch;
  g[AT.hipPitch] += 13 * RAD * crunch;
  g[AT.sink] += 0.07 * crunch;
  g[AT.shift] += 0.03 * crunch;
}

/** Nobody stands like a statue: breathing, shifting from foot to foot, looking around, getting restless. */
function standing(g, s, m, k) {
  if (k <= 0) return;
  const t = m.clock;
  const breath = Math.sin(t * 1.62);
  g[AT.pitch] -= 1.6 * RAD * breath * k;
  add(g, AT.out, 2 * RAD * breath * k, 2 * RAD * breath * k);
  add(g, AT.swing, 1.5 * RAD * breath * k, 1.5 * RAD * breath * k);
  g[AT.sink] -= 0.005 * breath * k;
  // From one leg to the other, not in time with anything.
  const foot = clamp(2.1 * wave(t, 0.43, 0.71, 0.3), -1, 1);
  g[AT.side] -= 0.075 * foot * k;
  g[AT.hipRoll] += 8 * RAD * foot * k;
  g[AT.roll] -= 4 * RAD * foot * k;
  add(g, AT.knee, 9 * RAD * Math.max(0, foot) * k, 9 * RAD * Math.max(0, -foot) * k);
  // A look around every few seconds: turn, hold, come back.
  const look = clamp(3.4 * Math.sin(t * 0.61) * Math.sin(t * 0.23 + 1), -1, 1) * k * m.calm;
  g[AT.look] += 70 * RAD * look;
  g[AT.yaw] += 17 * RAD * look;
  g[AT.hipYaw] += 5 * RAD * look;
  add(g, AT.swing, -9 * RAD * look, 9 * RAD * look);
  // And now and then the skis slide back and forth, or the knees drop and get shaken out.
  const shuffle = ramp(Math.sin(t * 0.37 + 2.4), 0.45, 0.8) * k * m.calm;
  if (shuffle > 0) {
    const slide = 0.13 * Math.sin(t * 5.2) * shuffle;
    add(g, AT.footZ, slide, -slide);
    add(g, AT.swing, -2 * slide, 2 * slide);
    g[AT.yaw] += 0.5 * slide;
  }
  const bounce = ramp(Math.sin(t * 0.29 - 0.6), 0.72, 0.92) * k * m.calm;
  if (bounce > 0) {
    const b = Math.sin(t * 7.4);
    g[AT.sink] += (0.05 + 0.045 * b) * bounce;
    g[AT.pitch] += (6 + 4 * b) * RAD * bounce;
    add(g, AT.bend, 7 * RAD * b * bounce, 7 * RAD * b * bounce);
  }
}

/**
 * Touchdown: sit into it, let the arms drop through, stay low for a moment, come back up. A clean
 * one is quiet. A crooked one is a fight: arms going round, a wobble that dies out, one ski in the air.
 */
function landing(g, s, m) {
  const t = m.landed;
  if (t > 2) return;
  const hit = m.hit;
  if (m.uneven > 0) {
    g[AT.footY[m.second]] += LATE_SKI * m.limp * m.uneven * (1 - ramp(t, 0.02, 0.13));
    g[AT.skew] += m.short * (1 - ramp(t, 0, 0.1));
  }
  const hold = 0.1 + 0.34 * hit;
  const k = Math.min(1, 0.3 + 0.85 * hit) * (1 - ramp(t, hold, hold + 0.45));
  // Coming out of a turn the feet drift apart as you go down, and take half a second to find each other again.
  const drift = (0.03 + 0.12 * m.uneven) * Math.min(1, hit * 1.5) * ramp(t, 0.02, 0.2) * (1 - ramp(t, 0.35, 0.75));
  add(g, AT.footX, drift, drift);
  const way = m.uneven > 0 ? 1 - m.second : m.overDir > 0 ? 0 : 1;
  const back = s.switched ? ramp(hit, 0.15, 0.45) : 0;
  // A straight air or a flip goes down on the heels. Out of a spin you touch down tall, and then the chest gives more
  // than the knees do: folded over within a fifth of a second, up again after half a second.
  const over = Math.max(m.corked, 0.9 * m.uneven) * Math.min(1, 0.4 + hit) * (1 - back);
  m.bows = 0;
  if (over > 0) {
    const calm = (1 - s.crouch) * (1 - s.wind); // unless the next thing is coming already
    m.bows = over * ramp(t, -0.03, 0.11) * (1 - ramp(t, 0.45, 0.85)) * (1 - 0.7 * s.crouch);
    mixUpper(g, ROUND[way], over * (1 - ramp(t, 0, 0.12)));
    g[AT.sink] -= 0.09 * m.bows;
    // The snow stops the skis, and the chest goes on round for another third of a second. The eyes don't.
    const on = (way === 0 ? 1 : -1) * (m.lead ? 1 : 0.45) * over * ramp(t, 0.04, 0.28) * (1 - ramp(t, 0.5, 0.95)) * (1 - 0.7 * s.wind);
    g[AT.yaw] += 40 * RAD * on;
    g[AT.hipYaw] += 7 * RAD * on;
    g[AT.look] -= 26 * RAD * on;
    mixUpper(g, CORK_LOW[way], m.bows);
    mixUpper(g, RISEN[way], m.corked * over * calm * ramp(t, 0.6, 0.85) * (1 - ramp(t, 1.05, 1.35)));
  }
  mixIn(g, m.lead ? LANDED_M : P.LANDED, k * (1 - 0.8 * s.crouch) * (1 - over) * (1 - back));
  if (back > 0) {
    const bow = back * ramp(t, 0.01, 0.1) * (1 - ramp(t, 0.42, 0.85)) * (1 - 0.8 * s.crouch);
    mixIn(g, BACKED[way], bow);
    g[AT.sink] = mix(g[AT.sink], s.leg - 0.7, bow * (1 - ramp(hit, 0.85, 1.15))); // a really hard one folds the knees as well
    // Out of a spin the chest goes on round for another half second, and the second hand sweeps past in front of the boots.
    const on = back * m.uneven * (1 - s.crouch) * (1 - s.wind);
    g[AT.yaw] += m.turned * 34 * RAD * on * ramp(t, 0.03, 0.3) * (1 - ramp(t, 0.55, 0.9));
    const late = way === 0 ? 0 : 1;
    const sweep = on * ramp(t, 0.18, 0.38) * (1 - ramp(t, 0.5, 0.75));
    g[AT.swing[late]] += (34 * RAD - g[AT.swing[late]]) * sweep;
    g[AT.out[late]] += (6 * RAD - g[AT.out[late]]) * sweep;
  }
  if (k > 0 && hit > 0.75) g[AT.sink] += 0.06 * (hit - 0.75) * k;
  const f = 1 - ramp(t, 0.2, 1.15);
  if (f <= 0) return;
  // Whatever was crooked is caught with the arms: the high side reaches out.
  const tips = m.offPitch * f; // + over the tips
  const to = m.offSway * f; // + falling to the right
  g[AT.roll] -= to * 0.9;
  g[AT.hipRoll] += to * 0.4;
  add(g, AT.out, 2.6 * Math.max(0, to) + 0.8 * Math.abs(tips), 2.6 * Math.max(0, -to) + 0.8 * Math.abs(tips));
  add(g, AT.swing, -2.2 * tips + 1.4 * Math.max(0, to), -2.6 * tips + 1.4 * Math.max(0, -to));
  g[AT.pitch] -= tips * 0.9;
  g[AT.shift] -= tips * 0.14;
  if (m.bad < 0.02) return;
  const fight = m.bad * f;
  const w = t * 15.7; // two and a half times a second
  g[AT.roll] += 13 * RAD * fight * Math.sin(w);
  g[AT.hipRoll] -= 8 * RAD * fight * Math.sin(w + 0.5);
  g[AT.yaw] += 9 * RAD * fight * Math.sin(w * 0.7);
  add(g, AT.swing, 70 * RAD * fight * Math.sin(w * 0.62), 70 * RAD * fight * Math.sin(w * 0.62 + 2.4));
  add(g, AT.out, 34 * RAD * fight, 34 * RAD * fight);
  const up = 0.17 * fight * Math.max(0, Math.sin(w * 0.5 + 0.4));
  g[AT.footY[to > 0 ? 0 : 1]] += up;
  g[AT.tip[to > 0 ? 0 : 1]] += up * 0.8;
}
const LANDED_M = P.mirror(P.LANDED);
const LATE_SKI = 0.17; // meters
const PLANK = 54 * RAD; // how far over the legs lie in a butter
const SHORT = 14 * RAD; // how far from straight the skis come down after a good spin. They skid the rest. In the clips it is 20 to 30, but you read your angle off them

/** Legs and arms after a pop: up and ahead, all at once, then gone again. Shoulders the same way. */
export function letGo(g, m, share) {
  if (m.pop < 0.5) mixIn(g, m.lead ? THROWN_M : P.THROWN, m.popSize * share * (1 - ramp(m.pop, 0.17, 0.48)));
  if (m.whip < 0.5) {
    const dir = m.whipDir > 0 ? 0 : 1;
    mixUpper(g, OPENED[dir], m.whipSize * (1 - ramp(m.whip, 0.16, 0.5)));
    mixUpper(g, FLUNG[dir], m.whipSize * m.whipSize * ramp(m.whip, 0.02, 0.16) * (1 - ramp(m.whip, 0.24, 0.42)));
  }
}

// --------------------------------------------------------------------------------------- in the air

/** Over one hand on the snow: topple, stand on it, push off it, drop out of it. */
const TOPPLE = both(P.TOPPLE);
const OVER = both(P.OVER);
const BALL = both(P.BALL);
const DROP = both(P.DROP);
function overHand(g, s, m) {
  const t = s.airTime;
  const side = s.hand < 0 ? 0 : 1;
  copyIn(g, TOPPLE[side]);
  mixIn(g, OVER[side], ramp(t, 0.1, 0.32));
  mixIn(g, BALL[side], ramp(t, 0.44, 0.58));
  mixIn(g, DROP[side], ramp(t, 0.64, 0.8));
  sticks(g, s, ramp(t, 0.5, 0.62)); // on Both Feet they are yours again by now
  m.fold = 0;
  alive(g, m, 0.6, 0);
}

export function inAir(g, s, m) {
  if (s.hand !== 0) {
    overHand(g, s, m);
    return;
  }
  const t = s.airTime;
  const left = s.landIn;
  const all = m.air;
  const flipping = ramp(Math.abs(m.flip), 0.9, 2.4);
  const spinning = ramp(Math.abs(m.spin), 0.9, 2.6);
  const turning = Math.max(flipping, spinning);

  // A straight air, by itself, with nobody touching anything: long for the first quarter, knees
  // up, hold it, and from two thirds on the legs go down to meet the snow (Video 4, 19.0 to 21.3 s).
  const big = ramp(all, 0.4, 1.25);
  const up = ramp(t, 0.19 * all, 0.19 * all + 0.14 + 0.09 * all);
  const down = ramp(t, 0.64 * all, 0.95 * all);
  // Whatever the feet are asked to do goes before the pretty things they do by themselves (p.43).
  const { feet } = s;
  const asked = Math.min(1, 1.4 * Math.max(Math.abs(feet.lx), Math.abs(feet.ly), Math.abs(feet.rx), Math.abs(feet.ry)));
  // Two seconds and more, and nobody sits that long: long legs and round arms for more than half of it, then the knees come
  // up, open halfway, come up once more, and the last third of a second is as tall as you get.
  const far = ramp(all, 1.9, 2.7) * (1 - turning);
  const u = t / Math.max(0.3, all);
  const seat = ramp(u, 0.5, 0.66) * (1 - ramp(u, 0.86, 0.93)) * (1 - 0.65 * ramp(u, 0.73, 0.79) * (1 - ramp(u, 0.79, 0.85)));
  const float = mix(up * (1 - down), seat, far) * big * (1 - 0.8 * asked);
  m.fold = float * (1 - 0.75 * flipping) * (1 - 0.35 * spinning);
  copyIn(g, P.LONG);
  if (m.lead) mixIn(g, LONG_M, 1);
  mixIn(g, FLOATS[m.lead], float);
  mixIn(g, WINGS[m.lead], float * m.wide);
  mixIn(g, P.REACH, down * (1 - far));
  g[AT.skew] *= m.shifty * (1 - 0.8 * asked); // a little of it stays, so no two shifties are the same
  if (turning > 0.1 && t < 0.1 * all) m.windows = 0; // arms only roll in a straight air
  circles(g, s, m, up * (1 - down) * (1 - turning), big);

  // Turning over or round: long when open.
  mixIn(g, m.flip > 0 ? P.ARCHED : P.PITCHED, flipping * (1 - 0.25 * spinning));
  const dir = m.spin > 0 ? 0 : 1;
  mixIn(g, WIDE[dir], spinning * (1 - 0.45 * flipping));
  // Going over and round at once: bow over the skis, then the chest goes round first and one leg stays long.
  const corking = ramp(m.tumble, 1.6, 3) * ramp(Math.abs(m.spin), 0.7, 2) * ramp(all, 0.6, 1.1);
  mixIn(g, BOWED[dir], Math.max(corking, m.dive) * ramp(t, 0.04, 0.18));
  mixIn(g, SPLIT_LEGS[dir], corking * ramp(t, 0.34, 0.52));
  // The long leg and the folded one change places, over and over.
  mixLegs(g, SPLIT_LEGS[1 - dir], corking * ramp(t, 0.34, 0.52) * ramp(Math.sin((t - 0.45) * 8.4), 0.1, -0.5));
  m.folds = Math.max(Math.max(corking, m.dive, 0.55 * spinning * (1 - flipping) * ramp(all, 0.8, 1.3)) * ramp(t, -0.06, 0.19) * (1 - ramp(t, 0.36, 0.56)), corking * mix(0.5, 1, s.tuck) * ramp(left, 0.8, 0.6) * (1 - ramp(left, 0.34, 0.1)));

  // Small: a ball in a flip, arms in for a spin.
  const tuck = s.tuck;
  if (tuck > 0) {
    const ball = tuck * (1 - 0.65 * spinning * (1 - Math.max(0.6 * flipping, corking)));
    mixIn(g, P.TUCKED, ball);
    const small = tuck * corking * ramp(t, 0.4, 0.7);
    mixIn(g, CROSSED[dir], small);
    mixIn(g, X[dir], small * ramp(t, 1, 1.25));
    // Never a frozen ball: between the dips the hips open for a moment.
    mixIn(g, HEELS[dir], small * ramp(m.up, 0.1, 0.7) * ramp(t, 0.5, 0.8));
    mixIn(g, TIGHT[dir], tuck * spinning * (1 - 0.6 * flipping) * (1 - corking));
  }

  // One shoulder dropped: one arm up, the other down across the body.
  if (s.shoulder !== 0) mixUpper(g, DROPPED[s.shoulder > 0 ? 0 : 1], Math.min(1, Math.abs(s.shoulder) / 0.42));

  // In a big spin the skis are hardly ever side by side. In a plain straight air they are, all the way (Video 4). Your
  // own feet go before that, and so do grabs.
  const spun = spinning * mix(0.45, 1, ramp(Math.abs(m.spin), 3, 6)) * (1 - corking) * ramp(t, 0.16, 0.4) * ramp(left, 0.26, 0.55) * ramp(all, 0.8, 1.4);
  // And they never stand still: slowly the legs change places.
  const beat = Math.cos(Math.max(0, t - 0.5) * 3.3);
  scissor(g, (Math.max(0.95 * spun, 0.5 * flipping * (1 - corking) * up * (1 - down)) + 0.1 * float * (1 - turning)) * (1 - asked) * Math.abs(beat), beat > 0 ? m.lead : 1 - m.lead);

  letGo(g, m, (1 - 0.4 * turning) * (1 - corking * ramp(t, 0.14, 0.3)));
  mixUpper(g, DIVED[m.whipDir > 0 ? 0 : 1], m.dive * (1 - ramp(t, 0.06, 0.24)));
  // The jump tips the whole body back at the lip and forward on the way down. The chest stays more
  // upright than that.
  const upright = clamp(m.back, -0.7, 0.7) * (1 - turning) * (1 - 0.6 * tuck);
  g[AT.pitch] += upright * 0.55;
  g[AT.hipPitch] += upright * 0.28;
  // Popped too soon: thrown back, tips in the air. Too late: the tips sink before the body is long.
  const start = 1 - ramp(t, 0.15, 0.7);
  if (start > 0) {
    g[AT.pitch] -= 17 * RAD * m.early * start;
    add(g, AT.tip, (15 * m.early - 14 * m.late) * RAD * start, (12 * m.early - 14 * m.late) * RAD * start);
    add(g, AT.footZ, 0.1 * m.early * start, 0.08 * m.early * start);
  }
  // Out of a cork you come round folded over, long legs first. In the last quarter of a second the chest comes up.
  const open = corking * (1 - ramp(tuck, 0.3, 0.7)) * ramp(all, 0.9, 1.4);
  m.corked = open * ramp(left, 0.62, 0.34);
  mixIn(g, PIKED[dir], m.corked);
  mixIn(g, ROUND[dir], open * ramp(left, 0.34, 0.14));
  g[AT.pitch] -= 10 * RAD * m.finds * turning; // the head has found the snow, and the chest opens with it
  // Feet first, arms out, eyes on the snow.
  mixIn(g, P.REACH, (1 - m.corked) * ramp(left, 0.36, 0.1) * (1 - 0.85 * ramp(tuck, 0.3, 0.8)) * ramp(all, 0.3, 0.7));
  // Out of a flip, or after a very long way down, both arms are up in a V when the skis touch.
  mixUpper(g, P.HIGH, Math.max(far, flipping * (1 - spinning) * ramp(all, 1.4, 2)) * (1 - asked) * ramp(left, 0.42, 0.16) * (1 - ramp(tuck, 0.3, 0.8)));
  // Out of a spin one arm is still high, sometimes the one you spin to and sometimes the other.
  mixUpper(g, (m.lead ? HOME : ROUND)[dir], spinning * (1 - corking) * big * ramp(left, 0.42, 0.28) * (1 - ramp(tuck, 0.5, 0.8)));
  // Nobody hangs there with long legs. You sit in the air, and only in the last tenth of a second they go for the snow.
  m.waits = Math.max(spinning, corking) * ramp(left, 0.52, 0.36) * ramp(left, 0.04, 0.15) * ramp(all, 0.9, 1.4);
  // Out of a spin one ski comes down first. The other is still a hand's width up.
  m.uneven = Math.max(spinning, corking);
  // Never on one that will be judged crooked: then you have to see how crooked it really is (p.2).
  m.short = -Math.sign(m.spin) * SHORT * m.uneven * ramp(all, 0.8, 1.3) * (1 - ramp(m.miss, 5 * RAD, 11 * RAD));
  g[AT.skew] += m.short * ramp(left, 0.3, 0.1);
  m.second = dir === 0 ? 1 : 0;
  g[AT.footY[m.second]] += LATE_SKI * m.limp * m.uneven * ramp(left, 0.4, 0.12) * ramp(all, 0.5, 0.9);
  alive(g, m, 0.9 + 0.5 * float, 1);
  sticks(g, s, ramp(all, 0.42, 0.75)); // in a little hop there is neither the time nor the leg for it
}
/** One foot ahead with its tip up, the other behind with its tip down, tips apart and tails crossed: an X from below. */
function scissor(g, k, first) {
  if (k <= 0) return;
  const other = 1 - first;
  g[AT.footZ[first]] += 0.16 * k;
  g[AT.footZ[other]] -= 0.16 * k;
  g[AT.footY[first]] -= 0.07 * k;
  g[AT.footY[other]] += 0.07 * k;
  g[AT.tip[first]] += 14 * RAD * k;
  g[AT.tip[other]] -= 14 * RAD * k;
  add(g, AT.toe, 22 * RAD * k, 22 * RAD * k);
}

const LONG_M = P.mirror(P.LONG);
const THROWN_M = P.mirror(P.THROWN);

/** Hands draw small circles to find the balance or, now and then, roll the windows down. */
function circles(g, s, m, k, big) {
  const t = s.airTime;
  m.round[0] = m.round[1] = 0;
  if (m.windows > 0 && big > 0.6) {
    // Whole turns over the top and round, one arm a beat behind the other, like the hop off the dune
    // in Video 3. Added on top of the springs, so it ends exactly where it started.
    const from = 0.12 * m.air;
    const to = 0.8 * m.air;
    const turns = Math.max(1, Math.round((to - from) / 0.62));
    for (let i = 0; i < 2; i++) {
      const u = clamp((t - from - 0.16 * i) / (to - from), 0, 1);
      m.round[i] = -2 * Math.PI * turns * (0.75 * u + 0.25 * u * u * (3 - 2 * u));
      const w = ramp(u, 0, 0.12) * ramp(u, 1, 0.88);
      g[AT.out[i]] += (40 * RAD - g[AT.out[i]]) * w;
      g[AT.bend[i]] += (24 * RAD - g[AT.bend[i]]) * w;
      g[AT.swing[i]] += (70 * RAD - g[AT.swing[i]]) * w;
    }
  }
  if (k <= 0) return;
  add(g, AT.swing, 13 * RAD * k * Math.sin(5.1 * t), 13 * RAD * k * Math.sin(5.7 * t + 2.2));
  add(g, AT.out, 9 * RAD * k * Math.cos(5.1 * t), 9 * RAD * k * Math.cos(5.7 * t + 2.2));
}

/** In the air each stick is a foot: x to the right, y ahead (p.43). */
function sticks(g, s, k) {
  const { feet } = s;
  foot(g, 0, -1, feet.lx * k, feet.ly * k, feet.rx * k);
  foot(g, 1, 1, feet.rx * k, feet.ry * k, feet.lx * k);
  // Both to one side with time to spare: a whole shifty, skis right across under a quiet chest, and home before the touch.
  if (feet.lx * feet.rx > 0) g[AT.skew] -= (feet.lx + feet.rx) * 21 * RAD * k * ramp(s.landIn, 0.3, 0.55);
}

function foot(g, i, side, x, y, other) {
  if (x === 0 && y === 0) return;
  const out = x * side; // + outward
  g[AT.footX[i]] += out * 0.32;
  g[AT.footZ[i]] += y * (y > 0 ? 0.42 : 0.3);
  // A foot kicked ahead lifts its tip, a foot kicked back lifts its heel.
  g[AT.tip[i]] += y > 0 ? y * 40 * RAD : y * 44 * RAD;
  g[AT.footY[i]] += y > 0 ? y * 0.1 : -y * 0.2;
  // Out to the side the ski turns out and rolls. Across the middle it points across.
  g[AT.toe[i]] += out * (out > 0 ? 17 : 26) * RAD;
  g[AT.edge[i]] += out * 20 * RAD;
  // Crossed: one passes over the other.
  if (out < 0 && other * side > 0) g[AT.footY[i]] += side < 0 ? 0.09 : -0.02;
  if (x * other > 0) g[AT.skew] -= x * 9 * RAD; // both to one side: the skis turn with them
}

// ---------------------------------------------------------------------------------------- gone wrong

/** Falling: cover the head first, then everything is loose until it stops. */
export function fallen(g, s, m) {
  const t = s.downTime;
  const fast = ramp(s.speed, 1, 7);
  copyIn(g, P.COVERED);
  mixIn(g, P.LOOSE, ramp(t, 0.22, 0.6) * 0.75 * fast);
  const k = 2.2 + 3 * fast;
  alive(g, m, k, 1);
  m.fold = 0.3;
}
