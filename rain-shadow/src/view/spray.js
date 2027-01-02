// Snow and sand in the air (p.12, p.13, p.18, p.49): "Spray comes in three sizes: dust that hangs,
// grains that arc, lumps that tumble."
//
// This is what throws it: skis, a glove, a landing, a fall. The three sizes themselves are in spray/.

import { HAND } from '../sim/handplant.js';
import { POP_PERFECT, SURFACES } from '../sim/numbers.js';
import { makeRandom } from '../sim/random.js';
import * as V from '../sim/vec.js';
import * as W from '../sim/world.js';
import { makeAir } from './spray/bits.js';
import { makeGrains } from './spray/grains.js';
import { readSky } from './spray/light.js';
import { makeLumps } from './spray/lumps.js';
import { FILMS, makePuffs } from './spray/puffs.js';
import { makeShelter } from './spray/shelter.js';

const SKI = 0.88; // half the length of a ski

/** What there is nothing to throw from: a roof, a wall, a road, the big bag. */
const BARE = { hard: true, bag: true };

// How each side of the mountain flies. Dry sand is heavy, so grains keep going and drop fast, but the finest of it stays up
// and goes where the wind goes. `drag` is how soon the air stops it, `falls` how fast dust sinks (m/s), `thick` how much of
// what is behind it a cloud hides.
const AIR = {
  snow: { life: 1.5, drag: 3.4, falls: 0.35, thick: 1, grainDrag: 1.5, clod: [0.86, 0.89, 0.93] },
  sand: { life: 2.3, drag: 3.2, falls: 0.15, thick: 0.6, grainDrag: 0.5, clod: [0.13, 0.109, 0.089] },
};
// What it sends back of the light that falls on it: red, green, blue.
const DUST = { snow: [0.95, 0.965, 0.985], sand: [0.44, 0.38, 0.32] };
const GRAIN = { snow: [0.95, 0.965, 0.985], sand: [0.22, 0.184, 0.15] };

// How much of what flies is dust, for each kind of ground (sim/numbers.js). A groomed run gives fewer clouds than powder,
// and ice hardly any.
const DUSTY = { groomed: 0.75, salted: 0.55, hardpack: 0.3, ice: 0.12, slab: 0.8, salt: 0.5, saltflat: 0.35 };
const DUSTY_BY_ID = Object.entries(SURFACES).reduce((list, [name, s]) => ((list[s.id] = DUSTY[name] ?? 1), list), []);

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
  readSky(scene.environment);
  const air = makeAir();
  const puffs = {};
  for (const name in FILMS) puffs[name] = makePuffs(scene, air, name, DUST);
  const shelter = makeShelter();
  const grains = makeGrains(scene, air, GRAIN);
  const rings = [...Object.values(puffs).map((p) => p.ring), grains.ring];
  const lumps = makeLumps(scene, random);
  let kind = AIR.snow; // what is thrown from now on
  const ground = { ...W.makeSample(), x: 0, z: 0 }; // under the skier, read once a frame
  let dusty = 1; // what flies is this much dust. The rest is grains and clods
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
    feather: 0, // share of the clouds that are torn into feathers by their own speed
    big: 1, // size of the clouds
    hangs: 0, // share of them that only hang there and drift
    thick: 1, // how much snow is in each
    wait: 0, // seconds until it begins
    lasts: 1, // how long it stays in the air, against what is usual
    curtain: false, // snow that slides off a branch
    heavy: 0, // 1 is so much snow at once that it falls like one thing and the air hardly slows it
  };

  /** The rest of the jet, after `from` and `go`. Out of one spot and all at once, unless `along` comes next. */
  function nozzle(wild, even, feather, big, hangs = 0.15, thick = 0.6) {
    jet.wild = wild;
    jet.even = even;
    jet.feather = feather;
    jet.big = big * (0.75 + 0.25 * dusty);
    jet.hangs = hangs;
    jet.thick = thick * (0.6 + 0.4 * dusty);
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
  function blow(many, clouds, stones) {
    for (let n = Math.floor(many + random()); n > 0; n--) grain();
    for (let n = Math.floor(many * 0.35 * dusty + random()); n > 0; n--) silk();
    for (let n = Math.floor(clouds * dusty + random()); n > 0; n--) puff();
    for (let n = Math.floor(stones + random()); n > 0; n--) lumps.add(at, aim(0.8), 0.008 + 0.03 * random() * random());
  }

  const at = V.vec();
  const go = V.vec();
  let ago = 0;

  /** Where the next bit starts and how fast it goes, into `at` and `go`. */
  function aim(share) {
    const { wild, even } = jet;
    ago = random() * jet.dt - jet.wait * (0.6 + 0.8 * random());
    sum(at, jet.from, 1, jet.line, random() * 2 - 1, jet.moves, -ago);
    sum(go, jet.go, (even + (1 - even) * (0.15 + 1.15 * random())) * share);
    go.x += (random() - random()) * wild;
    go.y += (random() - random()) * wild;
    go.z += (random() - random()) * wild;
    return go;
  }

  /** Finest snow right off the ski: streaks, not grains. */
  function silk() {
    aim(1);
    grains.add(at, go, 0.005 + 0.011 * random(), 0.02 + 0.02 * random(), 0.55 * jet.thick, 1 - 0.6 * random(), ago, V.mix(kind.grainDrag, 0.6, jet.heavy) * 1.6, kind === AIR.sand, ground, random);
  }

  function grain() {
    aim(1);
    const s = random();
    grains.add(at, go, 0.0018 + 0.0052 * s * s * s * s, 0, 1, 1 - 0.6 * random(), ago, V.mix(kind.grainDrag, 0.6, jet.heavy), kind === AIR.sand, ground, random);
  }

  function puff() {
    aim(0.9);
    go.y *= 0.75; // the air takes dust out of the throw before it gets high
    const which = random();
    const film = jet.curtain ? puffs.curtain : which < jet.hangs ? puffs.drift : which < jet.hangs + jet.feather ? puffs.sheet : puffs.burst;
    const lasts = kind.life * jet.lasts * (0.6 + 0.7 * random()) * (film === puffs.drift ? 1.6 : jet.curtain ? 1.35 : 1);
    const size = (0.78 + 0.54 * random()) * jet.big;
    const thick = jet.thick * (0.85 + 0.7 * random());
    const drag = V.mix(kind.drag, 0.9, jet.heavy);
    const falls = V.mix(kind.falls, 3.4, jet.heavy * random());
    const open = shelter.enter(at, go, drag, falls, size * 0.7, thick * 2.2, air.clock.value - ago);
    film.add(at, go, size, lasts, thick * kind.thick, open, ago, drag, falls, kind === AIR.sand, ground, random);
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
      // In powder the whole ski pushes snow, not only its edge. Straight on it parts it, in a turn it ploughs.
      const deep = s.surface === 2 ? 0.1 + 0.18 * Math.min(1, 1.6 * edge + slide / 4) : 0;
      cut = load * (slide * (0.3 + 0.7 * edge) + fast * (0.1 * edge * Math.sqrt(edge) + deep));
      // A ski across your way pushes the snow in front of it, and that flies off its base a little faster than you are.
      wide = slide * 1.3 + fast * (0.2 * edge + deep);
      up = slide * 0.6 + fast * (0.13 * edge + deep) + 0.4;
    }
    if (s.pivot !== 0 || s.kick !== 0) cut *= 0.25; // skis swung round flat hardly cut, and neither do skis about to leave
    if (cut < 0.02) return;

    // It goes to the outside of the turn. Going straight, each ski pushes some to its own side.
    const away = slide < 0.4 && edge < 0.2 ? side : Math.sign(across);
    const sideways = slide / (slide + fast + 0.5); // 0 running straight, 1 a hard stop
    const heel = -0.4 * (1 - sideways) * Math.sign(ahead);
    sum(jet.from, foot.at, 1, way, heel, n, 0.03);
    sum(jet.go, beside, away * wide, n, up, way, ahead * 0.5);
    const rich = V.clamp(0.4 + 0.12 * cut, 0.4, 1.1); // more snow makes bigger and thicker clouds, and only then more of them
    if (sand) nozzle(0.12 + 0.05 * (slide + fast), 0.75, 0.75, 0.7 + 0.5 * sideways, 0.15, rich);
    else nozzle(0.2 + 0.06 * fast + 0.13 * slide, 0.5 * sideways, 0.78, V.clamp(0.6 + 0.11 * cut, 0.6, 1.25), 0.12, rich);
    along(way, SKI * (0.55 + 0.45 * sideways), v, dt);
    jet.heavy = sand ? 0 : 0.6 * sideways * rich; // a whole wall of snow flies like one thing
    blow(cut * 600 * dt, Math.sqrt(cut) * 24 * dt, Math.max(0, cut - 0.8) * (sand ? 3 : 12) * dt);
    jet.heavy = 0;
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
    nozzle(0.12 * s.speed, 0, 0.4, 0.5 + 0.4 * both, 0.1);
    along(s.r, 0.04, s.v, dt);
    const more = much * (1 + 2.2 * both) * dt;
    blow(more * 360, more * 8, more * 2);
  }

  /** All of you on one glove: a puff where it goes in, and a low tail of snow behind it. Nothing hides the skier. */
  function onOneHand(s, fist, dt) {
    V.copy(jet.from, fist);
    sum(jet.go, s.v, 0.35, s.n, 0.3 + 0.05 * s.speed);
    nozzle(0.08 * s.speed, 0, 0.3, 0.45);
    along(s.r, 0.05, s.v, dt);
    const much = s.airTime < 0.08 ? 1 : 0.35;
    blow(320 * much * dt, 12 * much * dt, 5 * much * dt);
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
      nozzle(0.5, 0, 0.2, 0.45);
      blow(12 + 12 * popped, 0.35 + 0.5 * popped, 0.6);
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
    blow(much * 560 * dt, much * 12 * dt, much * 4 * dt);
  }

  /** The puff you leave at the lip. Snow puffs up; sand jumps up in fingers and hangs (Video 3). */
  function popped(s, much) {
    const { sand } = s;
    const fingers = sand ? 7 : 4;
    for (let i = 0; i < fingers; i++) {
      const o = (i / (fingers - 1)) * 2 - 1; // -1 left to 1 right
      sum(jet.from, s.base, 1, s.v, -s.airTime - 0.04 * random(), s.r, o * 0.2);
      sum(jet.go, s.v, 0.22, s.n, sand ? 2 + 2.4 * random() : 3.4, s.r, o * (sand ? 1.2 : 1.6));
      if (sand) nozzle(0.45, 0.25, 0.7, 0.9);
      else nozzle(1.1, 0, 0.5, 0.85);
      blow((much * 1000) / fingers, (much * (sand ? 26 : 16)) / fingers, (much * (sand ? 4 : 9)) / fingers);
    }
  }

  /** Two fans, one to each side, as hard as the drop (p.46). */
  function landed(s, drop) {
    const { sand } = s;
    const hit = V.clamp(Math.sqrt(19.6 * drop), 1.2, 8); // how fast you came down
    const k = V.ramp(drop, 0.05, 2.4);
    dusty = Math.max(dusty, 0.8); // everything that is loose goes up at once
    jet.heavy = 0.45;
    for (let i = 0; i < 16; i++) {
      const side = i & 1 ? 1 : -1;
      const turn = (random() - 0.5) * 2.2; // each spurt finds its own way out
      sum(way, s.r, Math.cos(turn) * side, s.f, Math.sin(turn));
      sum(jet.from, s.base, 1, s.r, side * 0.2);
      sum(jet.go, way, hit * 0.75, s.n, hit * (sand ? 0.45 : 0.68), s.v, sand ? 0.55 : 0.72);
      nozzle(0.2 * hit, sand ? 0.4 : 0.2, 0.75, 0.8 + 0.4 * k, 0.1, 0.5 + 0.5 * k);
      along(s.f, 0.8, s.v, 0);
      const more = 1 + side * V.clamp(s.sway * 3, -0.6, 0.6); // come down crooked and one side gets more
      blow((22 + 90 * k) * more, (0.8 + 2 * k) * more, 1.5 * k * more);
    }
    jet.heavy = 0;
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
      nozzle(0.25 * speed + 0.3, 0, 0.4, 1.1, 0.1, 0.9);
      blow(30 + 130 * k, 0.8 + 3 * k, 1 + 4 * k);
    }
  }

  /** Between the bumps a fallen skier ploughs along on their back. */
  function plough(s, dt) {
    const much = (1 - V.ramp(gap(s), 0.35, 0.75)) * s.speed;
    if (much < 0.3) return;
    V.copy(jet.from, under);
    sum(jet.go, s.v, 0.6, s.n, 0.5 + 0.28 * s.speed);
    nozzle(0.3 * s.speed, 0, 0.3, 1.1, 0.1, 0.8);
    along(s.r, 0.4, s.v, dt);
    blow(much * 160 * dt, much * 4.5 * dt, much * 3 * dt);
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
      nozzle(0.3 + 0.1 * fast, 0.3, 0.6, 0.8, 0.15, 0.8);
      along(beside, 0.5, s.v, 0);
      blow(much * 180, much * 3, much * 5);
    }
  }

  /** How tall the tree is that stands here. */
  function tall(x, z) {
    const list = W.trees(Math.floor(x / W.WOODS), Math.floor(z / W.WOODS));
    for (let k = 0; k < list.length; k += 5) if (Math.abs(list[k] - x) < 0.1 && Math.abs(list[k + 2] - z) < 0.1) return list[k + 3];
    return 8;
  }

  /**
   * A spruce lets go of its snow. One branch drops its load on the next one, and that on the one below: a curtain of snow
   * that falls along the tips of the branches, clods first, and a cloud behind it that the wind takes away. It starts at y
   * and is over after two seconds or so. All of it is thrown now, but most of it is born a little later. `side` is where
   * (an angle from x to z). A tree that was hit lets go nearly everywhere at once.
   */
  function letGo(x, y, z, much = 1, side = 0, hit = false) {
    const was = kind;
    const wasDusty = dusty;
    kind = AIR.snow;
    dusty = 1;
    W.sample(x, z, ground);
    ground.x = x;
    ground.z = z;
    const down = Math.max(0.5, y - ground.y - 0.6);
    const top = tall(x, z) + ground.y;
    for (let i = 0; i < 6; i++) {
      const fallen = ((i + random()) / 6) * down;
      const wide = V.clamp(0.25 + 0.17 * (top - y + fallen), 0.5, 2); // a spruce gets wider toward the ground
      const turn = side + (random() - 0.5) * 1.1;
      V.set(way, -Math.sin(turn), random() - 0.5, Math.cos(turn));
      V.set(jet.from, x + Math.cos(turn) * wide, y - fallen, z + Math.sin(turn) * wide);
      V.set(jet.go, Math.cos(turn) * 0.5, -0.7 - 0.3 * fallen, Math.sin(turn) * 0.5);
      nozzle(0.45, 0.6, 0, 1, 0, 0.9);
      along(way, 0.35 + 0.35 * wide, NOTHING, 0);
      jet.wait = Math.sqrt(fallen / 4.9) * (hit ? 0.45 : 1.15);
      jet.heavy = 0.9;
      blow((90 + 30 * i) * much, 0, 3 * much); // grains and clods
      jet.heavy = 0.4;
      jet.curtain = true;
      blow(0, 3.2 * much, 0);
      jet.curtain = false;
      jet.heavy = 0.05;
      jet.hangs = 1;
      jet.big = 1.4;
      jet.thick = 0.6;
      jet.lasts = 1.9;
      blow(0, 1.8 * much, 0); // and what the air keeps
      jet.lasts = 1;
    }
    jet.wait = jet.heavy = 0;
    kind = was;
    dusty = wasDusty;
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
      nozzle(0.5, 0.2, 0.3, 1.05, 0.15, 0.9);
      blow(45, 1.6, 5);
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
      nozzle(1.2, 0.8, 0.7, 1.4, 0.15, 0.45);
      blow(3, 0.25, 0);
    }
  }

  /** "Loose snow you knock off follows you down the hill" (p.48): on steep untracked snow it runs along beside you. */
  function sluff(s, dt) {
    const steep = V.ramp(Math.hypot(ground.nx, ground.nz), 0.5, 0.72);
    if (steep <= 0 || s.speed < 4 || !(s.surface === 2 || s.surface === 6)) return;
    const cut = Math.min(1, Math.abs(s.slipL) + Math.abs(s.slipR) + Math.abs(s.edgeL) * 1.5);
    boil(s, dt * steep * (0.12 + 0.5 * cut));
  }

  /** A clod hit the ground too hard: a little of it is only dust and grains now. */
  function broke(p, size) {
    V.copy(jet.from, p);
    V.set(jet.go, 0, 0.5, 0);
    nozzle(0.8, 0, 0, 0.2);
    blow(5 + 400 * size, 0.4, 0);
  }

  // ------------------------------------------------------------------------------- every frame

  // Things that happened since the last frame. They wait here until the skier's new place is known.
  const skier = V.vec(); // where you are, for the trees you touch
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
    else if (type === 'brush') letGo(a, b, c, 1, Math.atan2(skier.z - c, skier.x - a), true);
    else if (type === 'shed') due.shed = 3.2;
    else if (type === 'offrail') due.off = a;
    else if (type === 'slab') due.slab = 0.5; // half a second's worth when it breaks loose, and when it breaks up
  }

  function update(s, dt, { feet, arms, at: body }) {
    air.clock.value += dt;
    air.camera.value.copy(s.v);
    V.copy(skier, s.p);
    // Where the body is drawn. In a turn that can be a meter away from where the weight is.
    if (body) {
      air.head.value.copy(body.head);
      air.knees.value.copy(feet[0].at).add(feet[1].at).multiplyScalar(0.5).lerp(body.hips, 0.45);
    }
    for (let i = 0; i < rings.length; i++) rings[i].begin();
    kind = s.sand ? AIR.sand : AIR.snow;
    dusty = DUSTY_BY_ID[s.surface] ?? 1;
    lumps.color.value.setRGB(...kind.clod);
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
    lumps.move(dt, broke);
    for (let i = 0; i < rings.length; i++) rings[i].send(air.clock.value);
  }

  function clear() {
    air.clock.value = 0;
    for (const r of rings) r.clear();
    shelter.clear();
    lumps.clear();
  }

  /** Fetch the films of the clouds. Behind the opening photo, like everything else. */
  const load = () => Promise.all([lumps.load(), ...Object.values(puffs).map((p) => p.load())]);

  return { update, tell, clear, load, letGo };
}
