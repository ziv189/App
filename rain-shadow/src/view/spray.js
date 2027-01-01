// Snow and sand in the air (p.12, p.13, p.18, p.49): "Spray comes in three sizes: dust that hangs,
// grains that arc, lumps that tumble."
//
// This is what throws it: skis, a glove, a landing, a fall. The three sizes themselves are in spray/.

import { HAND } from '../sim/handplant.js';
import { POP_PERFECT } from '../sim/numbers.js';
import { makeRandom } from '../sim/random.js';
import * as V from '../sim/vec.js';
import * as W from '../sim/world.js';
import { makeBits } from './spray/bits.js';
import { makeLumps } from './spray/lumps.js';

const SKI = 0.88; // half the length of a ski

/** What there is nothing to throw from: a roof, a wall, a road, the big bag. */
const BARE = { hard: true, bag: true };

// How each side of the mountain flies. Dry sand is heavy, so grains keep going and drop fast, but the
// finest of it stays up and goes where the wind goes.
const AIR = {
  snow: {
    dust: 0xeff5fb, grain: 0xf0f5fc, lump: 0xc6cdd5, ground: 0xb4bac1, solid: 0.95, shade: 0.52, life: 1.5,
    dustDrag: 3.4, dustFall: 0.4, grainDrag: 1.5, wind: [-0.5, 0, 0.15],
  },
  sand: {
    dust: 0xb1a699, grain: 0x82776c, lump: 0x665d54, ground: 0x7d746b, solid: 0.55, shade: 0.18, life: 2.3,
    dustDrag: 3.2, dustFall: 0.15, grainDrag: 0.5, wind: [-1.4, 0.1, 0.4],
  },
};

const AHEAD = V.vec(0, 0, -1);
const NOTHING = V.vec();

/** out = up to four arrows added together, each as long as the number after it says. */
function sum(out, a, i, b = NOTHING, j = 0, c = NOTHING, k = 0, d = NOTHING, l = 0) {
  out.x = a.x * i + b.x * j + c.x * k + d.x * l;
  out.y = a.y * i + b.y * j + c.y * k + d.y * l;
  out.z = a.z * i + b.z * j + c.z * k + d.z * l;
}

export function makeSpray(scene) {
  const random = makeRandom(1892);
  const bits = makeBits(scene, random, AIR);
  const lumps = makeLumps(scene, random);
  const ground = { ...W.makeSample(), x: 0, z: 0 }; // under the skier, read once a frame
  let bare = false; // nothing loose under the skis right now, or under the last thing they were on

  // --------------------------------------------------------------------------------- the jet

  // What is being thrown right now: out of which line, which way, how hard and how evenly.
  const jet = {
    from: V.vec(), // the middle of the line
    line: V.vec(), // half of it
    moves: V.vec(), // how fast the line itself has been moving, for `dt` seconds
    dt: 0,
    go: V.vec(), // the throw
    wild: 0, // m/s that every bit goes its own way
    even: 0, // 1 throws every bit equally hard, which makes a sheet
    silk: 0, // share of the grains that are long soft streaks, which run together into that sheet
    big: 1, // size of the dust
  };

  /** The rest of the jet, after `from` and `go`. Out of one spot and all at once, unless `along` comes next. */
  function nozzle(wild, even, silk, big) {
    jet.wild = wild;
    jet.even = even;
    jet.silk = silk;
    jet.big = big;
    jet.dt = 0;
    V.set(jet.line, 0, 0, 0);
  }

  /** Out of a line this long to both sides, that moved with speed v for the last dt seconds. */
  function along(way, half, v, dt) {
    sum(jet.line, way, half);
    V.copy(jet.moves, v);
    jet.dt = dt;
  }

  /** Throw this many. Part of a bit is settled by chance, so a trickle still trickles. */
  function blow(grains, dust, stones) {
    for (let n = Math.floor(grains + random()); n > 0; n--) {
      const s = random();
      if (random() < jet.silk) out(1, 0.012 + 0.06 * s * s, 0.04 + 0.08 * random(), 0.6 - 0.4 * s);
      else out(1, 0.0035 + 0.008 * s * s * s, 0, 0.9);
    }
    for (let n = Math.floor(dust + random()); n > 0; n--) {
      out(0, (0.07 + 0.09 * random()) * jet.big, (0.14 + 0.26 * random()) * jet.big, bits.air.solid);
    }
    for (let n = Math.floor(stones + random()); n > 0; n--) out(2, 0.01 + 0.026 * random() * random(), 0, 0);
  }

  const at = V.vec();
  const go = V.vec();

  /** One bit: 0 dust, 1 a grain, 2 a lump. */
  function out(kind, size, more, solid) {
    const { wild, even } = jet;
    const ago = random() * jet.dt;
    sum(at, jet.from, 1, jet.line, random() * 2 - 1, jet.moves, -ago);
    sum(go, jet.go, (even + (1 - even) * (0.15 + 1.15 * random())) * (kind === 1 ? 1 : kind === 0 ? 0.9 : 0.6));
    go.x += (random() - random()) * wild;
    go.y += (random() - random()) * wild;
    go.z += (random() - random()) * wild;
    if (kind === 2) lumps.add(at, go, size);
    else bits.add(kind, at, go, size, more, solid, ago, ground);
  }

  // ------------------------------------------------------------------------------- the throwers

  const way = V.vec(); // where a ski points
  const beside = V.vec(); // and what is to the right of it

  /** One ski on the ground, where it is drawn. How much it cuts loose, and where that goes. */
  function ski(s, side, dt, foot) {
    const { v, n, sand } = s;
    if (foot.at.y - W.height(foot.at.x, foot.at.z) > (foot.tail > 0.12 ? 0.3 : 0.12)) return; // that one is in the air
    V.copy(way, foot.ski.a);
    V.normalize(V.cross(beside, way, n));
    const ahead = V.dot(v, way);
    const across = V.dot(v, beside);
    const slide = Math.abs(across);
    const fast = Math.abs(ahead);
    const edge = Math.min(1, Math.abs(side < 0 ? s.edgeL : s.edgeR));
    const load = ((side < 0 ? s.loadL : s.loadR) * s.press) / 9.81;

    // `cut` is roughly how much is on its way up: 1 for a good carve, 6 for a hard stop.
    let cut, wide, up;
    if (sand) {
      // Steep dry sand runs along with you even when you go straight.
      const over = Math.min(1, Math.abs(s.lean) / 0.55);
      cut = load * (slide * (0.4 + 0.5 * over) + fast * (s.surface === 3 ? 0.07 : 0.03));
      wide = slide * 0.7 + fast * (0.12 * over + 0.05);
      up = slide * 0.5 + (fast + slide) * over * 0.3 + fast * 0.05 + 0.3;
    } else {
      const deep = s.surface === 2 ? 0.2 : 0;
      cut = load * (slide * (0.3 + 0.7 * edge) + fast * (0.1 * edge * Math.sqrt(edge) + deep));
      wide = slide * 0.8 + fast * (0.2 * edge + deep);
      up = slide * 0.52 + fast * (0.13 * edge + deep) + 0.4;
    }
    if (s.pivot !== 0 || s.kick !== 0) cut *= 0.25; // skis swung round flat hardly cut, and neither do skis about to leave
    if (cut < 0.02) return;

    // It goes to the outside of the turn. Going straight, each ski pushes some to its own side.
    const away = slide < 0.4 && edge < 0.2 ? side : Math.sign(across);
    const sideways = slide / (slide + fast + 0.5); // 0 running straight, 1 a hard stop
    const heel = -0.4 * (1 - sideways) * Math.sign(ahead);
    sum(jet.from, foot.at, 1, way, heel, n, 0.03);
    sum(jet.go, beside, away * wide, n, up, way, ahead * 0.5);
    if (sand) nozzle(0.12 + 0.05 * (slide + fast), 0.75, 0.6, 0.7 + 0.5 * sideways);
    else nozzle(0.2 + 0.06 * fast + 0.16 * slide, 0, 0.4 * (1 - sideways), 1);
    along(way, SKI * (0.55 + 0.45 * sideways), v, dt);
    blow(cut * (sand ? 400 : 250) * dt, cut * (sand ? 45 : 62) * dt, Math.max(0, cut - 0.8) * (sand ? 3 : 7) * dt);
  }

  /** A glove combing the snow: a small fan behind a thin line (view/tracks.js draws the line). */
  function hand(s, side, drag, fist, dt) {
    const much = drag * V.ramp(s.speed, 1, 7);
    if (much < 0.02) return;
    // Sitting right back, both hands dig in, "and snow flies over the camera" (p.55).
    const both = Math.min(s.dragL, s.dragR);
    if (fist.y - W.height(fist.x, fist.z) > 0.2) return; // on its way down, or up again
    V.copy(jet.from, fist);
    sum(jet.go, s.v, 0.4 - 0.06 * both, s.n, 0.5 + 0.09 * s.speed + both * (1.6 + 0.25 * s.speed), s.r, side * 0.08 * s.speed * (1 - 0.7 * both));
    nozzle(0.12 * s.speed, 0, 0, 0.6 + 0.4 * both);
    along(s.r, 0.04, s.v, dt);
    const more = much * (1 + 2.2 * both) * dt;
    blow(more * 170, more * 26, more * 2);
  }

  /** All of you on one glove: a puff where it goes in, and a low tail of snow behind it. Nothing hides the skier. */
  function onOneHand(s, fist, dt) {
    V.copy(jet.from, fist);
    sum(jet.go, s.v, 0.35, s.n, 0.3 + 0.05 * s.speed);
    nozzle(0.08 * s.speed, 0, 0, 0.5);
    along(s.r, 0.05, s.v, dt);
    const much = s.airTime < 0.08 ? 1 : 0.35;
    blow(150 * much * dt, 40 * much * dt, 5 * much * dt);
  }

  /** Off the end of a rail the tails knock off the bit of snow that lies there. */
  function comesOff(s, popped) {
    V.copy(way, s.v);
    V.normalize(way);
    V.normalize(V.set(beside, -way.z, 0, way.x));
    for (let i = 0; i < 4; i++) {
      const o = (i / 3) * 2 - 1;
      sum(jet.from, s.base, 1, beside, 0.1 * o, way, -0.12 * random());
      sum(jet.go, s.v, 0.3, s.n, 0.7 + 1.1 * popped, beside, o * (0.5 + 0.5 * popped));
      nozzle(0.5, 0, 0.1, 0.5);
      blow(5 + 5 * popped, 1 + 1.5 * popped, 0.6);
    }
  }

  /** Just off the ground, what was lying on the skis streams off their tails and stays hanging there. */
  function trail(s, dt) {
    const left = 1 - s.airTime / (s.sand ? 0.6 : 0.35);
    if (left <= 0) return;
    const much = left * (s.sand ? 1 : 0.4) * V.ramp(s.speed, 2, 7) * (s.hand !== 0 ? 0.25 : 1);
    V.qrotate(way, s.q, AHEAD);
    sum(jet.from, s.base, 1, way, -0.6);
    sum(jet.go, s.v, 0.85);
    nozzle(0.5, 0.6, 0.3, 0.6);
    along(way, 0.3, s.v, dt);
    blow(much * 260 * dt, much * 40 * dt, much * 4 * dt);
  }

  /** The puff you leave at the lip. Snow puffs up; sand jumps up in fingers and hangs (Video 3). */
  function popped(s, much) {
    const { sand } = s;
    const fingers = sand ? 7 : 4;
    for (let i = 0; i < fingers; i++) {
      const o = (i / (fingers - 1)) * 2 - 1; // -1 left to 1 right
      sum(jet.from, s.base, 1, s.v, -s.airTime - 0.04 * random(), s.r, o * 0.2);
      sum(jet.go, s.v, 0.22, s.n, sand ? 2 + 2.4 * random() : 3.4, s.r, o * (sand ? 1.2 : 1.6));
      if (sand) nozzle(0.45, 0.25, 0.5, 1);
      else nozzle(1.1, 0, 0, 1);
      blow((much * 480) / fingers, (much * (sand ? 84 : 50)) / fingers, (much * (sand ? 4 : 9)) / fingers);
    }
  }

  /** Two fans, one to each side, as hard as the drop (p.46). */
  function landed(s, drop) {
    const { sand } = s;
    const hit = V.clamp(Math.sqrt(19.6 * drop), 1.2, 8); // how fast you came down
    const k = V.ramp(drop, 0.05, 2.4);
    for (let i = 0; i < 16; i++) {
      const side = i & 1 ? 1 : -1;
      const turn = (random() - 0.5) * 2.2; // each spurt finds its own way out
      sum(way, s.r, Math.cos(turn) * side, s.f, Math.sin(turn));
      sum(jet.from, s.base, 1, s.r, side * 0.2);
      sum(jet.go, way, hit * 0.62, s.n, hit * (sand ? 0.45 : 0.54), s.v, 0.42);
      nozzle(0.25 * hit, sand ? 0.4 : 0, sand ? 0.5 : 0.2, sand ? 1.1 : 0.8);
      along(s.f, 0.8, s.v, 0);
      const more = 1 + side * V.clamp(s.sway * 3, -0.6, 0.6); // come down crooked and one side gets more
      blow((8 + 36 * k) * more, (2 + 8 * k) * more, 1.5 * k * more);
    }
  }

  const under = V.vec(); // the ground right below a fallen skier

  /** How far the skier's middle is off it. */
  function gap(s) {
    V.set(under, s.p.x, ground.y + 0.05, s.p.z);
    return (s.p.y - ground.y) * ground.ny;
  }

  /** A body hitting the ground: a cloud, and lumps in every direction. */
  function thump(s, speed) {
    if (gap(s) > 1.4) return; // bailed high up, nothing to throw yet
    const k = V.ramp(speed, 1, 9);
    for (let i = 0; i < 6; i++) {
      sum(way, s.r, Math.cos(i * 1.047), s.f, Math.sin(i * 1.047));
      sum(jet.from, under, 1, way, 0.3);
      sum(jet.go, way, speed * 0.4, s.n, speed * 0.45 + 0.6, s.v, 0.45);
      nozzle(0.25 * speed + 0.3, 0, 0, 1.2);
      blow(14 + 60 * k, 3 + 11 * k, 1 + 4 * k);
    }
  }

  /** Between the bumps a fallen skier ploughs along on their back. */
  function plough(s, dt) {
    const much = (1 - V.ramp(gap(s), 0.35, 0.75)) * s.speed;
    if (much < 0.3) return;
    V.copy(jet.from, under);
    sum(jet.go, s.v, 0.6, s.n, 0.5 + 0.28 * s.speed);
    nozzle(0.3 * s.speed, 0, 0, 1.2);
    along(s.r, 0.4, s.v, dt);
    blow(much * 70 * dt, much * 16 * dt, much * 3 * dt);
  }

  /** The loose sheet of a slab ride or a crumbling brink boils as it slides (p.50, p.51). */
  function boil(s, much) {
    const steep = Math.hypot(ground.nx, ground.nz);
    if (steep < 0.1) return;
    V.set(way, (ground.nx * ground.ny) / steep, -steep, (ground.nz * ground.ny) / steep); // straight down the face
    V.cross(beside, way, s.n);
    const fast = 1 + s.speed;
    for (let i = 0; i < 4; i++) {
      sum(jet.from, s.base, 1, beside, random() * 4.2 - 2.1, way, random() * 6 - 3.4, s.n, 0.03);
      sum(jet.go, way, fast, s.n, 0.5 + 0.12 * fast);
      nozzle(0.3 + 0.1 * fast, 0.3, 0.6, 0.8);
      along(beside, 0.5, s.v, 0);
      blow(much * 90, much * 9, much * 5);
    }
  }

  /** A spruce lets go of its snow: it comes down in a veil, mostly after you have gone. */
  function veil(x, y, z) {
    for (let i = 0; i < 5; i++) {
      V.set(jet.from, x + (random() - 0.5) * 1.7, y - i * 0.45, z + (random() - 0.5) * 1.7);
      V.set(jet.go, 0, -1.2, 0);
      nozzle(0.7, 0.5, 0.2, 1.3);
      blow(16, 9, 1.2);
    }
  }

  /** The edge of a roof or a cornice comes down behind you (p.37: "Your own snow is coming down behind you"). */
  function shed(s, wide) {
    V.set(way, s.v.x, 0, s.v.z);
    if (V.length(way) < 0.1) V.copy(way, s.f);
    V.normalize(way);
    V.set(beside, -way.z, 0, way.x);
    for (let i = 0; i < 9; i++) {
      const o = (i / 8) * 2 - 1;
      sum(jet.from, s.base, 1, beside, o * wide, way, -0.3 - 0.5 * random());
      sum(jet.go, way, 0.6 + 1.5 * random(), s.n, 0.3);
      nozzle(0.5, 0.2, 0.1, 1.1);
      blow(18, 5, 5);
    }
  }

  /** Snow on its way over the pass, or salt on its way down the Flat, low over the ground, whenever a gust comes through. */
  function blowing(s, dt) {
    const many = s.gust * 130 * dt;
    for (let n = Math.floor(many + random()); n > 0; n--) {
      const { wind } = W;
      const on = (random() - 0.75) * 26;
      const aside = (random() - 0.5) * 18;
      const x = s.p.x + wind.x * on - wind.z * aside;
      const z = s.p.z + wind.z * on + wind.x * aside;
      const fast = 9 + 13 * s.gust;
      const drifts = 1.5 * (random() - 0.5);
      V.set(jet.from, x, W.height(x, z) + 0.15 + 1.1 * random() * random(), z);
      V.set(jet.go, wind.x * fast - wind.z * drifts, 0.4, wind.z * fast + wind.x * drifts);
      nozzle(1.2, 0.8, 0.7, 1.5);
      blow(1.6, 0.8, 0);
    }
  }

  /** "Loose snow you knock off follows you down the hill" (p.48): on steep untracked snow it runs along beside you. */
  function sluff(s, dt) {
    const steep = V.ramp(Math.hypot(ground.nx, ground.nz), 0.5, 0.72);
    if (steep <= 0 || s.speed < 4 || !(s.surface === 2 || s.surface === 6)) return;
    const cut = Math.min(1, Math.abs(s.slipL) + Math.abs(s.slipR) + Math.abs(s.edgeL) * 1.5);
    boil(s, dt * steep * (0.12 + 0.5 * cut));
  }

  // ------------------------------------------------------------------------------- every frame

  // Things that happened since the last frame. They wait here until the skier's new place is known.
  const due = { pop: 0, land: 0, thump: 0, slab: 0, arm: 0, shed: 0, off: -1 };

  function tell(type, a, b, c) {
    if (type === 'pop') {
      // Perfect is a plume, near enough is a puff, and too late is nothing at all. A hop with no lip
      // under it comes as exactly 0.1 (`judgedPop` in sim/lip.js), and gets its puff too.
      const off = Math.abs(b) || 0;
      const late = 0.5 * (1 - V.ramp(off, POP_PERFECT, 0.15));
      due.pop = a * (off <= POP_PERFECT ? 1 : b < 0 || b === 0.1 ? 0.55 : late);
    } else if (type === 'land') due.land = Math.max(due.land, a, 0.02);
    else if (type === 'fall' || type === 'thump') due.thump = Math.max(due.thump, a, 1.5);
    else if (type === 'plant') due.arm = 0.5; // an arm going into the crest throws sand like two skis
    else if (type === 'brush') veil(a, b, c);
    else if (type === 'shed') due.shed = 3.2;
    else if (type === 'offrail') due.off = a;
    else if (type === 'slab') due.slab = 0.5; // half a second's worth when it breaks loose, and when it breaks up
  }

  function update(s, dt, { feet, arms }) {
    bits.begin(s, dt);
    bits.air = s.sand ? AIR.sand : AIR.snow;
    lumps.color.value.setHex(bits.air.lump);
    const me = s.mode === 2 ? s.p : s.base;
    W.sample(me.x, me.z, ground);
    ground.x = me.x;
    ground.z = me.z;
    if (s.mode !== 1) bare = s.mode === 3 || BARE[ground.surface.kind] === true;
    if (bare) {
      // Nothing to throw on steel, tin or concrete. What comes down with you (`shed`) and what hangs at the end of a rail still flies.
      due.pop = due.thump = due.slab = due.arm = 0;
      if (s.mode !== 1) due.land = 0;
    } else if (s.mode === 0 && !(s.going > 0)) { // held still on the marker, nobody is skiing yet
      ski(s, -1, dt, feet[0]);
      ski(s, 1, dt, feet[1]);
      hand(s, -1, s.dragL, arms[0].fist, dt);
      hand(s, 1, s.dragR, arms[1].fist, dt);
      if (s.slab > 0 || due.slab > 0) boil(s, dt + due.slab);
      else if (!s.sand) sluff(s, dt);
    } else if (s.mode === 1) {
      trail(s, dt);
      if (s.hand !== 0 && s.airTime < HAND) onOneHand(s, arms[s.hand < 0 ? 0 : 1].fist, dt);
    }
    else if (s.mode === 2) plough(s, dt);
    if (due.pop > 0.02) popped(s, due.pop);
    if (due.land > 0) landed(s, due.land);
    if (due.arm > 0 && s.hand === 0) landed(s, due.arm);
    if (due.thump > 0) thump(s, due.thump);
    if (due.shed > 0) shed(s, due.shed);
    if (due.off >= 0) comesOff(s, due.off);
    if (s.gust > 0.12) blowing(s, dt);
    due.pop = due.land = due.thump = due.slab = due.arm = due.shed = 0;
    due.off = -1;
    lumps.move(dt);
    bits.send();
  }

  function clear() {
    bits.clear();
    lumps.clear();
  }

  return { update, tell, clear };
}
