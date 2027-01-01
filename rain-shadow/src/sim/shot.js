// A shot is everything drawing needs to know about one moment. The game keeps the last two and
// draws the skier between them, so 240 steps a second look smooth at any frame rate (p.22).

import { KICK } from './handplant.js';
import { AIR, GROUND } from './legs.js';
import { copy, mix, qcopy, qslerp, quat, vec } from './vec.js';
import { height } from './world.js';

const VECS = ['p', 'v', 'base', 'n', 'f', 'r'];
const NUMS = [
  'time', 'speed', 'leg', 'press', 'swing', 'lean', 'pitch', 'sway', 'weight', 'crouch', 'tuck',
  'edgeL', 'edgeR', 'loadL', 'loadR', 'slipL', 'slipR', 'looseL', 'looseR',
  'plow', 'spread', 'hard', 'dig', 'dragL', 'dragR',
  'wind', 'windDir', 'windTime', 'setting', 'airTime', 'landIn', 'downTime', 'veil', 'pivot', 'slab', 'shaky', 'tired',
  'buttered', 'ahead',
];
const LATEST = ['mode', 'switched', 'sand', 'tick', 'lipIn', 'stroke', 'off', 'butter', 'going', 'cuts'];
const FEET = ['lx', 'ly', 'rx', 'ry'];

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
  s.plant = s.hand = s.kick = s.leans = 0;
  s.vault = false;
  s.going = 0;
  s.cuts = 0;
  s.surface = 0;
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
  shot.grabL = skier.grab[0].what;
  shot.holdL = skier.grab[0].hold;
  shot.slideL = skier.grab[0].slide;
  shot.grabR = skier.grab[1].what;
  shot.holdR = skier.grab[1].hold;
  shot.slideR = skier.grab[1].slide;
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
  out.grabL = b.grabL;
  out.grabR = b.grabR;
  return out;
}
