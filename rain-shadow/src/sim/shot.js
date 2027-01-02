// A shot is everything drawing needs to know about one moment. The game keeps the last two and
// draws the skier between them, so 240 steps a second look smooth at any frame rate (p.22).

import { KICK } from './handplant.js';
import { AIR, GROUND, RAIL } from './legs.js';
import { railKind } from './rail.js';
import { copy, mix, qcopy, qslerp, quat, vec } from './vec.js';
import { height } from './world.js';

const VECS = ['p', 'v', 'base', 'n', 'f', 'r'];
const NUMS = [
  'time', 'speed', 'leg', 'press', 'swing', 'lean', 'pitch', 'sway', 'weight', 'crouch', 'tuck',
  'edgeL', 'edgeR', 'loadL', 'loadR', 'slipL', 'slipR', 'looseL', 'looseR',
  'plow', 'spread', 'hard', 'dig', 'dragL', 'dragR',
  'wind', 'windDir', 'windTime', 'setting', 'airTime', 'landIn', 'downTime', 'veil', 'pivot', 'slab', 'shaky', 'tired',
  'buttered', 'ahead', 'gust', 'pressing', 'pressed', 'slashed',
];
const LATEST = ['mode', 'switched', 'sand', 'tick', 'lipIn', 'stroke', 'off', 'butter', 'halves', 'going', 'cuts'];
const FEET = ['lx', 'ly', 'rx', 'ry'];
// On a rail: how far the skis are turned from the way you slide (left positive, in radians), balance (-1 about to fall off
// the left side, 1 off the right), seconds on it, and meters along it.
// railTap is 1 while only the tips are down on something short, and -1 for the tails. railWheel is 1 while the skis keep
// turning to the left because the bumper is held, and -1 to the right.
const RAILS = ['railTurn', 'railTip', 'railTime', 'railAt', 'railTap', 'railWheel'];
const SLIDE = ['turn', 'tip', 'time', 'at', 'tap', 'wheel'];

export function makeShot() {
  const s = { q: quat(), feet: { lx: 0, ly: 0, rx: 0, ry: 0 }, shoulder: 0, grabL: null, grabR: null, holdL: 0, holdR: 0, slideL: 0, slideR: 0 };
  for (const k of VECS) s[k] = vec();
  for (const k of NUMS) s[k] = 0;
  s.mode = 0;
  s.switched = false;
  s.sand = false;
  s.tick = 0;
  s.lipIn = Infinity;
  s.stroke = -9;
  s.off = 0;
  s.butter = 0;
  s.plant = s.hand = s.kick = s.leans = s.tips = s.halves = 0; // tips: in the air out of a butter, 1 off the tips and -1 off the tails
  s.vault = s.flat = false; // flat: a hop off the snow, no jump
  s.finds = false; // in the air: opening up now would land it, or the hands have let go and the body is on its way there
  s.proud = 0; // how big the last landing was: 0 nothing special, 1 more than two turns, clean
  s.wonAt = -9; // when a big combination was banked
  s.going = 0;
  s.cuts = 0;
  s.surface = 0;
  for (const k of RAILS) s[k] = 0;
  s.railKind = 0; // 0 none, 1 round, 2 flat, 3 box, 4 log, 5 wire, 6 edge, 7 a tube as thick as a body
  s.railMade = ''; // 'steel', 'plastic', 'wood'
  s.rail = null; // the rail itself (land/rails.js), while you slide on it and already on your way down to it
  s.railSide = 1; // the way the skis lie across it, or will if nothing else says so: 1 turned to the left
  return s;
}

/** Copy the skier as they are right now. */
export function takeShot(shot, skier) {
  for (let i = 0; i < VECS.length; i++) copy(shot[VECS[i]], skier[VECS[i]]);
  const { footing } = skier;
  if (footing.x !== 0 || footing.z !== 0) {
    shot.base.x += footing.x;
    shot.base.z += footing.z;
    shot.base.y = Math.max(shot.base.y + footing.y, height(shot.base.x, shot.base.z));
  }
  for (let i = 0; i < NUMS.length; i++) shot[NUMS[i]] = skier[NUMS[i]];
  for (let i = 0; i < LATEST.length; i++) shot[LATEST[i]] = skier[LATEST[i]];
  for (let i = 0; i < 4; i++) shot.feet[FEET[i]] = skier.feet[FEET[i]];
  qcopy(shot.q, skier.q);
  shot.surface = skier.surface.id;
  shot.shoulder = skier.flight.shoulder;
  shot.plant = skier.mode === AIR ? skier.flight.plant : 0;
  shot.hand = skier.mode === AIR ? skier.flight.hand : 0;
  shot.kick = skier.kick * Math.min(1, (skier.time - skier.kickedAt) / KICK);
  shot.leans = skier.mode === GROUND && skier.time - skier.said.at < 0.2 ? skier.said.size : 0;
  shot.vault = skier.mode === AIR && skier.flight.vault;
  shot.flat = skier.mode === AIR && skier.flight.flat;
  shot.finds = skier.mode === AIR && skier.flight.thrown && (skier.flight.ready || skier.flight.finding);
  const { last } = skier;
  shot.proud = (last.grade === 'stomped' || last.grade === 'clean') && last.degrees >= 850 ? 1 : 0;
  shot.wonAt = skier.wonAt;
  shot.tips = skier.mode === AIR && skier.flight.butter !== 0 ? skier.flight.tips : 0;
  shot.grabL = skier.grab[0].what;
  shot.holdL = skier.grab[0].hold;
  shot.slideL = skier.grab[0].slide;
  shot.grabR = skier.grab[1].what;
  shot.holdR = skier.grab[1].hold;
  shot.slideR = skier.grab[1].slide;
  const { slide } = skier;
  const on = skier.mode === RAIL;
  for (let i = 0; i < RAILS.length; i++) shot[RAILS[i]] = on ? slide[SLIDE[i]] : 0;
  shot.railKind = on ? railKind(slide.rail) : 0;
  shot.railMade = on ? slide.rail.made : '';
  shot.rail = on ? slide.rail : skier.mode === AIR ? skier.flight.rail : null;
  const { leanX } = skier.hands;
  shot.railSide = !on && Math.abs(leanX) > 0.25 ? -Math.sign(leanX) : slide.side1;
  return shot;
}

/** out = a part of the way (k) to b. A trip back to the marker is a cut, never a blend. */
export function blendShots(out, a, b, k) {
  if (a.cuts !== b.cuts) k = 1;
  for (let i = 0; i < VECS.length; i++) {
    const o = out[VECS[i]];
    const u = a[VECS[i]];
    const w = b[VECS[i]];
    o.x = mix(u.x, w.x, k);
    o.y = mix(u.y, w.y, k);
    o.z = mix(u.z, w.z, k);
  }
  for (let i = 0; i < NUMS.length; i++) out[NUMS[i]] = mix(a[NUMS[i]], b[NUMS[i]], k);
  for (let i = 0; i < LATEST.length; i++) out[LATEST[i]] = b[LATEST[i]];
  for (let i = 0; i < 4; i++) out.feet[FEET[i]] = mix(a.feet[FEET[i]], b.feet[FEET[i]], k);
  qslerp(out.q, a.q, b.q, k);
  out.shoulder = mix(a.shoulder, b.shoulder, k);
  out.holdL = mix(a.holdL, b.holdL, k);
  out.holdR = mix(a.holdR, b.holdR, k);
  out.slideL = b.slideL;
  out.slideR = b.slideR;
  out.surface = b.surface;
  out.plant = b.plant;
  out.hand = b.hand;
  out.kick = b.kick;
  out.leans = b.leans;
  out.vault = b.vault;
  out.flat = b.flat;
  out.tips = b.tips;
  out.finds = b.finds;
  out.proud = b.proud;
  out.wonAt = b.wonAt;
  out.grabL = b.grabL;
  out.grabR = b.grabR;
  // Getting on and off is a cut in these, and so is a turn that passes straight backward.
  const same = a.railKind !== 0 && b.railKind !== 0 && Math.abs(a.railTurn - b.railTurn) < 3 ? k : 1;
  for (let i = 0; i < RAILS.length; i++) out[RAILS[i]] = mix(a[RAILS[i]], b[RAILS[i]], same);
  out.railKind = b.railKind;
  out.railMade = b.railMade;
  out.rail = b.rail;
  out.railSide = b.railSide;
  return out;
}
