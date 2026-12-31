// Snow and sand in the air (p.12, p.13, p.18, p.49): "Spray comes in three sizes: dust that hangs,
// grains that arc, lumps that tumble."
//
// First what throws it: skis, a glove, a landing, a fall. Then the three sizes themselves. Dust and
// grains are soft round dots. Each is written to the graphics chip once, at birth, and the chip works
// out where it has flown to from its age. So a thousand of them cost the game nothing, and none can
// flicker. Lumps bounce and roll on the real ground, so those few are moved here.

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraWorldMatrix, cross, dot, exp, float, max, mix,
  positionGeometry, saturate, screenSize, sin, smoothstep, sqrt, step, uniform, varyingProperty, vec2, vec3,
} from 'three/tsl';
import { POP_PERFECT } from '../sim/numbers.js';
import { makeRandom } from '../sim/random.js';
import * as V from '../sim/vec.js';
import * as W from '../sim/world.js';

// 4000 bits in all, never more.
const DUST = 780;
const GRAINS = 2980;
const LUMPS = 240;

const WEDGE = 0.38; // how far the tips point in, in a full snowplow (sim/snow.js)
const FOOT = 0.15; // half the distance between the skis
const SKI = 0.88; // half the length of a ski
const SHUTTER = 1 / 50; // seconds a frame is open: everything that moves smears like on film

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
  const bits = makeBits(scene, random);
  const lumps = makeLumps(scene, random);
  const ground = { ...W.makeSample(), x: 0, z: 0 }; // under the skier, read once a frame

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

  /** One ski on the ground. How much it cuts loose, and where that goes. */
  function ski(s, side, dt) {
    const { v, f, r, n, base, sand } = s;
    const toe = -side * s.plow * WEDGE;
    sum(way, f, Math.cos(toe), r, Math.sin(toe));
    sum(beside, r, Math.cos(toe), f, -Math.sin(toe));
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
    if (s.pivot !== 0) cut *= 0.25; // skis swung round flat hardly cut
    if (cut < 0.02) return;

    // It goes to the outside of the turn. Going straight, each ski pushes some to its own side.
    const away = slide < 0.4 && edge < 0.2 ? side : Math.sign(across);
    const sideways = slide / (slide + fast + 0.5); // 0 running straight, 1 a hard stop
    const heel = -0.4 * (1 - sideways) * Math.sign(ahead);
    sum(jet.from, base, 1, r, side * FOOT, way, heel, n, 0.03);
    sum(jet.go, beside, away * wide, n, up, way, ahead * 0.5);
    if (sand) nozzle(0.12 + 0.05 * (slide + fast), 0.75, 0.6, 0.7 + 0.5 * sideways);
    else nozzle(0.2 + 0.06 * fast + 0.16 * slide, 0, 0.4 * (1 - sideways), 1);
    along(way, SKI * (0.55 + 0.45 * sideways), v, dt);
    blow(cut * (sand ? 400 : 250) * dt, cut * (sand ? 45 : 62) * dt, Math.max(0, cut - 0.8) * (sand ? 3 : 7) * dt);
  }

  /** A glove combing the snow: a small fan behind a thin line (view/tracks.js draws the line). */
  function hand(s, side, drag, dt) {
    const much = drag * V.ramp(s.speed, 1, 7);
    if (much < 0.02) return;
    sum(jet.from, s.base, 1, s.r, side * (0.95 - 0.2 * Math.abs(s.lean)), s.n, 0.03);
    sum(jet.go, s.v, 0.4, s.n, 0.5 + 0.09 * s.speed, s.r, side * 0.08 * s.speed);
    nozzle(0.12 * s.speed, 0, 0, 0.6);
    along(s.r, 0.04, s.v, dt);
    blow(much * 170 * dt, much * 26 * dt, much * 2 * dt);
  }

  /** Just off the ground, what was lying on the skis streams off their tails and stays hanging there. */
  function shed(s, dt) {
    const left = 1 - s.airTime / (s.sand ? 0.6 : 0.35);
    if (left <= 0) return;
    const much = left * (s.sand ? 1 : 0.4) * V.ramp(s.speed, 2, 7);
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

  /** How far his middle is off it. */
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

  /** Between the bumps he ploughs along on his back. */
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

  // ------------------------------------------------------------------------------- every frame

  // Things that happened since the last frame. They wait here until the skier's new place is known.
  const due = { pop: 0, land: 0, thump: 0, slab: 0 };

  function tell(type, a, b) {
    if (type === 'pop') {
      // Perfect is a plume, near enough is a puff, and too late is nothing at all. A hop with no lip
      // under it comes as exactly 0.1 (`judgedPop` in sim/skier.js), and gets its puff too.
      const off = Math.abs(b) || 0;
      const late = 0.5 * (1 - V.ramp(off, POP_PERFECT, 0.15));
      due.pop = a * (off <= POP_PERFECT ? 1 : b < 0 || b === 0.1 ? 0.55 : late);
    } else if (type === 'land') due.land = Math.max(due.land, a, 0.02);
    else if (type === 'fall' || type === 'thump') due.thump = Math.max(due.thump, a, 1.5);
    else if (type === 'slab') due.slab = 0.5; // half a second's worth when it breaks loose, and when it breaks up
  }

  function update(s, dt) {
    bits.begin(s, dt);
    const me = s.mode === 2 ? s.p : s.base;
    W.sample(me.x, me.z, ground);
    ground.x = me.x;
    ground.z = me.z;
    if (s.mode === 0 && !(s.going > 0)) { // held still on the marker, he is not skiing yet
      ski(s, -1, dt);
      ski(s, 1, dt);
      hand(s, -1, s.dragL, dt);
      hand(s, 1, s.dragR, dt);
      if (s.slab > 0 || due.slab > 0) boil(s, dt + due.slab);
    } else if (s.mode === 1) shed(s, dt);
    else if (s.mode === 2) plough(s, dt);
    if (due.pop > 0.02) popped(s, due.pop);
    if (due.land > 0) landed(s, due.land);
    if (due.thump > 0) thump(s, due.thump);
    due.pop = due.land = due.thump = due.slab = 0;
    lumps.move(dt);
    bits.send();
  }

  function clear() {
    bits.clear();
    lumps.clear();
  }

  function setMood(name) {
    bits.setAir(AIR[name]);
    lumps.color.value.setHex(AIR[name].lump);
  }
  setMood('snow');

  return { update, tell, clear, setMood };
}

// ------------------------------------------------------------------------------- dust and grains

const WIDE = 16; // numbers that describe one bit
const SOFT = { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true };

function makeBits(scene, random) {
  const clock = uniform(0);
  const look = {
    clock,
    dust: uniform(new THREE.Color()),
    grain: uniform(new THREE.Color()),
    ground: uniform(new THREE.Color()),
    shade: uniform(0),
    drag: uniform(new THREE.Vector2(1, 1)), // of dust, of grains
    dustEnd: uniform(new THREE.Vector3()), // the speed the air brings each of them to in the end
    grainEnd: uniform(new THREE.Vector3()),
    skier: uniform(new THREE.Vector3()),
    camera: uniform(new THREE.Vector3()), // how fast the camera goes, which is about as fast as the skier
  };

  const data = new Float32Array((DUST + GRAINS) * WIDE);
  const buffer = new THREE.InstancedInterleavedBuffer(data, WIDE, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  const corners = []; // eight, because the corners of a square are a sixth more to draw, and nothing is in them
  for (let a = 0.3927; a < 6.28; a += 0.7854) corners.push(Math.cos(a) * 1.083, Math.sin(a) * 1.083, 0);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  ['born', 'thrown', 'shape', 'floor'].forEach((name, i) => {
    geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4));
  });
  const light = lightOf(scene);
  const show = (shape, material, order, name) => {
    shape.instanceCount = 1; // never 0, so the first real spray finds its material ready
    const mesh = new THREE.Mesh(shape, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = order;
    scene.add(mesh);
  };
  show(geometry, dotLook(look, light), 10, 'spray');
  const shade = new THREE.InstancedBufferGeometry().setIndex(geometry.index); // the same dust, seen by the sun
  for (const name in geometry.attributes) shade.setAttribute(name, geometry.attributes[name]);
  show(shade, shadeLook(look, light), 5, 'spray shade');

  // Two rings in one buffer, because dust outlives grains. `fresh` counts what three has yet to send.
  const part = () => ({ start: 0, count: 0 });
  const ring = (from, size) => ({ from, size, next: 0, fresh: 0, a: part(), b: part() });
  const rings = [ring(0, DUST), ring(DUST, GRAINS)];
  const last = { time: 0 }; // when the last bit in the air will be gone

  const bits = {
    air: AIR.snow,

    /**
     * A new bit at p with speed v, `ago` seconds old already. It lands on the ground around `g`.
     * If every place is taken nothing happens: one that is flying is never cut short.
     */
    add(kind, p, v, size, more, solid, ago, g) {
      const r = rings[kind];
      const o = (r.from + r.next) * WIDE;
      if (data[o + 3] + data[o + 7] > clock.value) return;
      const { air } = bits;
      const sx = -g.nx / g.ny; // how the ground slopes
      const sz = -g.nz / g.ny;
      let life = air.life * (0.6 + 0.7 * random());
      let far = 1 / air.dustDrag; // seconds of its first speed that it gets in the end
      let into = 1;
      if (kind === 1) {
        // How long until it is down again, if the ground here went on for ever?
        const pull = 9.81 * g.ny;
        const up = v.x * g.nx + v.y * g.ny + v.z * g.nz;
        const high = Math.max(0, (p.y - g.y - sx * (p.x - g.x) - sz * (p.z - g.z)) * g.ny);
        into = Math.sqrt(Math.max(0.01, up * up + 2 * pull * high));
        life = Math.max(0.06, (up + into) / pull);
        far = (1 - Math.exp(-air.grainDrag * life)) / air.grainDrag;
      }
      // The real ground where it ends up, which past a lip is much further down.
      const x = v.x * far;
      const z = v.z * far;
      const floor = W.height(p.x + x, p.z + z);
      const flat = g.y + sx * (p.x + x - g.x) + sz * (p.z + z - g.z); // where it would have been
      if (kind === 1) life += V.clamp((flat - floor) / into, -life * 0.7, 1.5);
      data[o] = p.x;
      data[o + 1] = p.y;
      data[o + 2] = p.z;
      data[o + 3] = clock.value - ago;
      data[o + 4] = v.x;
      data[o + 5] = v.y;
      data[o + 6] = v.z;
      data[o + 7] = life;
      data[o + 8] = size;
      data[o + 9] = more;
      data[o + 10] = solid;
      data[o + 11] = kind;
      data[o + 12] = floor - sx * x - sz * z;
      data[o + 13] = sx;
      data[o + 14] = sz;
      data[o + 15] = random();
      r.next = (r.next + 1) % r.size;
      r.fresh++;
      last.time = Math.max(last.time, clock.value + life);
    },

    begin(s, dt) {
      clock.value += dt;
      if (buffer.updateRanges.length === 0) rings[0].fresh = rings[1].fresh = 0; // three empties it when all is sent
      look.camera.value.copy(s.v);
      look.skier.value.copy(s.p);
    },

    send() {
      const list = buffer.updateRanges;
      list.length = 0;
      for (let i = 0; i < 2; i++) {
        const r = rings[i];
        if (r.fresh === 0) continue;
        const start = r.next - Math.min(r.fresh, r.size); // below 0 it began before the end of the ring
        r.a.start = (r.from + Math.max(0, start)) * WIDE;
        r.a.count = (r.next - Math.max(0, start)) * WIDE;
        r.b.start = (r.from + r.size + start) * WIDE;
        r.b.count = -start * WIDE;
        if (r.a.count > 0) list.push(r.a);
        if (start < 0) list.push(r.b);
        buffer.needsUpdate = true;
      }
      const flying = clock.value < last.time;
      geometry.instanceCount = flying ? DUST + GRAINS : 1;
      shade.instanceCount = flying ? DUST : 1;
    },

    clear() {
      data.fill(0);
      clock.value = last.time = 0;
      for (const r of rings) {
        r.next = 0;
        r.fresh = r.size; // send all the zeros too, or old bits would wake up when the clock gets to them again
      }
      bits.send();
    },

    setAir(air) {
      bits.air = air;
      const [x, y, z] = air.wind;
      look.dust.value.setHex(air.dust);
      look.grain.value.setHex(air.grain);
      look.ground.value.setHex(air.ground);
      look.shade.value = air.shade;
      look.drag.value.set(air.dustDrag, air.grainDrag);
      look.dustEnd.value.set(x, y - air.dustFall, z);
      look.grainEnd.value.set(x * 0.3, -9.81 / air.grainDrag, z * 0.3);
    },
  };
  return bits;
}

/** The scene's own sun and sky, so spray always matches the ground it came off. */
function lightOf(scene) {
  const sun = scene.children.find((o) => o.isDirectionalLight) ?? new THREE.DirectionalLight(0xffffff, 2.5);
  const sky = scene.children.find((o) => o.isHemisphereLight) ?? new THREE.HemisphereLight(0xffffff, 0xaaaaaa, 1.2);
  const way = new THREE.Vector3(0, 1, 0);
  return {
    sun: uniform(sun.color).mul(uniform(1).onRenderUpdate(() => sun.intensity / Math.PI)),
    sky: mix(uniform(sky.groundColor), uniform(sky.color), 0.6)
      .mul(uniform(1).onRenderUpdate(() => sky.intensity / Math.PI)),
    toSun: uniform(way).onRenderUpdate(() => way.copy(sun.position).sub(sun.target.position).normalize()),
  };
}

/** Where a bit has got to, from nothing but its age. Both looks below start with this. */
function flown(look) {
  const born = attribute('born', 'vec4'); // where, and when
  const thrown = attribute('thrown', 'vec4'); // how fast, and how long it lasts
  const shape = attribute('shape', 'vec4'); // radius, growth (dust) or trail (grains), how solid, 0 dust or 1 grain
  const floor = attribute('floor', 'vec4'); // the ground below: height, two slopes. And a number of its own
  const grain = shape.w;
  const age = look.clock.sub(born.w).toVar();
  const part = saturate(age.div(max(thrown.w, 0.001))).toVar();
  const alive = step(0, age).mul(step(age, thrown.w));

  // Thrown hard, slowed by the air, and in the end carried by it. Dust also curls a little.
  const drag = mix(look.drag.x, look.drag.y, grain).toVar();
  const end = mix(look.dustEnd, look.grainEnd, grain).toVar();
  const left = exp(drag.mul(age).negate()).toVar(); // of the speed it was thrown with
  const curl = sin(born.yzx.mul(2.1).add(floor.w.mul(vec3(2.1, 1.3, 1.7))).add(age.mul(vec3(1.7, 1.1, 1.4))));
  const at = born.xyz
    .add(thrown.xyz.sub(end).mul(left.oneMinus()).div(drag))
    .add(end.mul(age))
    .add(curl.mul(grain.oneMinus()).mul(age).mul(0.2))
    .toVar();
  const size = shape.x.add(shape.y.mul(grain.oneMinus()).mul(left.oneMinus().add(age.mul(0.25)))).toVar();

  // Dust thins out as it spreads. Grains stay what they are until they are down.
  const thin = part.oneMinus().pow(1.4).mul(smoothstep(0, 0.05, age)).mul(shape.x.div(max(size, 0.001)).pow(0.4));
  const solid = shape.z.mul(mix(thin, smoothstep(1, 0.7, part), grain)).mul(alive);
  const above = (p) => p.y.sub(floor.x).sub(floor.y.mul(p.x.sub(born.x))).sub(floor.z.mul(p.z.sub(born.z)));
  const speed = mix(end, thrown.xyz, left);
  return { at, speed, size, solid, grain, trail: shape.y.mul(grain), above, slope: floor.yz, own: floor.w };
}

/**
 * How much of a bit you may see, 0 to 1. It is gone before it could fill the lens, and thinner between
 * the camera and the skier, because "you can always see yourself" (p.24).
 */
function allowed(look, { at, size, trail }) {
  const from = at.sub(cameraPosition).toVar();
  const far = from.dot(cameraWorldMatrix.element(2).xyz).negate().toVar();
  const near = trail.greaterThan(0).select(2, 1); // silk goes earlier, close up it looks like petals
  const room = smoothstep(near.mul(0.3), near.mul(1.1), far).mul(smoothstep(0.95, 0.4, size.div(max(far, 0.01))));
  const view = look.skier.sub(cameraPosition).toVar();
  const share = from.dot(view).div(view.dot(view)).toVar();
  const beside = from.sub(view.mul(share)).length();
  return room.mul(mix(0.3, 1, max(smoothstep(0.25, 0.85, beside), step(0.95, share))));
}

/** One soft dot, flat to the camera. */
function dotLook(look, light) {
  const vAt = varyingProperty('vec2', 'vAt'); // place in the dot, -1 to 1
  const vSolid = varyingProperty('float', 'vSolid');
  const vHigh = varyingProperty('float', 'vHigh'); // metres above the ground
  const vSoft = varyingProperty('float', 'vSoft'); // over how many metres it melts into the ground
  const vSun = varyingProperty('vec3', 'vSun'); // where the sun is, seen from the dot
  const vKind = varyingProperty('vec2', 'vKind'); // dust or grain, and its own number

  const m = new THREE.MeshBasicNodeMaterial(SOFT);
  const right = cameraWorldMatrix.element(0).xyz;
  const up = cameraWorldMatrix.element(1).xyz;
  const back = cameraWorldMatrix.element(2).xyz;

  m.positionNode = Fn(() => {
    const bit = flown(look);
    const { at, size } = bit;
    const far = at.sub(cameraPosition).dot(back).negate().toVar();
    const pixel = far.mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y));
    const wide = max(size, pixel.mul(0.7)).toVar(); // never thinner than a pixel, only fainter

    // Smeared along the way it goes past the camera, silk further than the rest.
    const flow = bit.speed.sub(look.camera).toVar();
    const seen = vec2(flow.dot(right), flow.dot(up)).toVar();
    const speed = seen.length().toVar();
    const along = speed.greaterThan(0.01).select(seen.div(max(speed, 0.01)), vec2(1, 0)).toVar();
    const across = vec2(along.y.negate(), along.x).toVar();
    const long = wide.add(speed.mul(bit.trail.add(SHUTTER)).mul(0.5)).toVar();
    const o = along.mul(positionGeometry.x.mul(long)).add(across.mul(positionGeometry.y.mul(wide))).toVar();
    const here = at.add(right.mul(o.x)).add(up.mul(o.y)).toVar();

    const solid = bit.solid.mul(allowed(look, bit)).mul(size.div(wide)).mul(sqrt(wide.div(long))).toVar();

    vAt.assign(positionGeometry.xy);
    vSolid.assign(solid);
    vHigh.assign(bit.above(here));
    vSoft.assign(size.mul(0.9).add(0.01));
    vKind.assign(vec2(bit.grain, bit.own));
    const sun = vec2(right.dot(light.toSun), up.dot(light.toSun));
    vSun.assign(vec3(sun.dot(along), sun.dot(across), back.dot(light.toSun)));
    return mix(cameraPosition, here, step(0.008, solid)); // what nobody can see shrinks to a point
  })();

  // A ball of dust, out of round, lit like a ball: bright on the side of the sun.
  const loose = vKind.x.oneMinus();
  const coarse = sin(vAt.yx.mul(3.3).add(vKind.y.mul(40))).mul(0.2);
  const fine = sin(vAt.yx.mul(6.7).add(vKind.y.mul(90))).mul(0.1);
  const bent = vAt.add(coarse.add(fine).mul(loose)).toVar();
  const ball = saturate(dot(bent, bent).oneMinus()).toVar();
  const rim = saturate(dot(vAt, vAt).oneMinus().mul(3));
  const crisp = smoothstep(0.03, 0.016, vSoft); // only the finest grains have an edge
  m.opacityNode = vSolid.mul(mix(ball.pow(1.6), sqrt(ball), crisp)).mul(rim).mul(saturate(vHigh.div(vSoft)));
  const facing = vec3(bent, sqrt(ball)).dot(vSun);
  const round = smoothstep(0.08, 0.35, vSoft).mul(loose).mul(0.6); // small puffs run together, big ones have a side
  const lit = mix(float(0.82), saturate(facing.mul(0.5).add(0.5)).pow(1.4), round);
  const low = mix(0.62, 1, smoothstep(0, 1.2, vHigh)); // the bottom of a cloud stands in its own shade
  const own = vKind.y.mul(0.16).add(0.88); // no two puffs quite the same
  m.colorNode = mix(look.dust, look.grain, vKind.x).mul(light.sky.add(light.sun.mul(lit))).mul(low).mul(own);
  return m;
}

/** The shade under a cloud. It is what makes a wall of snow stand on the ground (Video 2). */
function shadeLook(look, light) {
  const vAt = varyingProperty('vec2', 'vAt');
  const vDark = varyingProperty('float', 'vDark');
  const m = new THREE.MeshBasicNodeMaterial(SOFT);
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -8;
  m.positionNode = Fn(() => {
    // Down the sun's ray to the ground. The higher the puff, the wider and fainter.
    const bit = flown(look);
    const { at, size, above, slope } = bit;
    const high = max(above(at), 0).toVar();
    const steep = light.toSun.y.sub(slope.dot(light.toSun.xz));
    const wide = size.mul(1.3).add(high.mul(0.15)).toVar();
    const o = vec3(positionGeometry.x, 0, positionGeometry.y).mul(wide);
    const foot = at.sub(light.toSun.mul(high.div(max(steep, 0.2)))).add(o).toVar();
    const dark = bit.solid.mul(allowed(look, bit)).mul(size.div(wide)).mul(look.shade).toVar();
    vAt.assign(positionGeometry.xy);
    vDark.assign(dark);
    return mix(cameraPosition, foot.sub(vec3(0, above(foot).sub(0.02), 0)), step(0.008, dark));
  })();
  m.colorNode = look.ground.mul(light.sky);
  m.opacityNode = vDark.mul(saturate(dot(vAt, vAt).oneMinus()).pow(1.5));
  return m;
}

// ----------------------------------------------------------------------------------------- lumps

function makeLumps(scene, random) {
  const color = uniform(new THREE.Color());
  const geometry = new THREE.InstancedBufferGeometry().copy(stone());
  const place = new Float32Array(LUMPS * 8); // x y z size, then an axis and how far it has turned about it
  const motion = new Float32Array(LUMPS * 6); // speed, spin, size, seconds left
  const buffer = new THREE.InstancedInterleavedBuffer(place, 8, 1);
  geometry.setAttribute('place', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
  geometry.setAttribute('spin', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
  geometry.instanceCount = 1;
  const mesh = new THREE.Mesh(geometry, lumpLook(color));
  mesh.name = 'lumps';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  const ring = { next: 0, left: 0 }; // and seconds until the last lump has melted away
  const ground = W.makeSample();

  function add(p, v, size) {
    const m = ring.next * 6;
    if (motion[m + 5] > 0) return;
    const o = ring.next * 8;
    ring.next = (ring.next + 1) % LUMPS;
    const life = 1.6 + random() * 1.6;
    ring.left = Math.max(ring.left, life);
    motion[m] = v.x;
    motion[m + 1] = v.y;
    motion[m + 2] = v.z;
    motion[m + 3] = 4 + random() * 14;
    motion[m + 4] = size;
    motion[m + 5] = life;
    const a = random() * 6.28;
    const up = random() * 2 - 1;
    const flat = Math.sqrt(1 - up * up);
    place[o] = p.x;
    place[o + 1] = p.y;
    place[o + 2] = p.z;
    place[o + 4] = flat * Math.cos(a);
    place[o + 5] = up;
    place[o + 6] = flat * Math.sin(a);
    place[o + 7] = a;
  }

  function move(dt) {
    if (ring.left <= 0) return;
    ring.left -= dt;
    for (let m = 0, o = 0; m < motion.length; m += 6, o += 8) {
      if (motion[m + 5] <= 0) continue;
      motion[m + 5] -= dt;
      motion[m + 1] -= 9.81 * dt;
      place[o] += motion[m] * dt;
      place[o + 1] += motion[m + 1] * dt;
      place[o + 2] += motion[m + 2] * dt;
      place[o + 7] += motion[m + 3] * dt;
      const size = motion[m + 4];
      W.sample(place[o], place[o + 2], ground);
      const deep = size * 0.55 - (place[o + 1] - ground.y) * ground.ny;
      if (deep > 0) {
        // A soft bounce, then it rolls, and gives up where the ground is flat enough.
        place[o + 1] += deep / ground.ny;
        const into = Math.min(0, motion[m] * ground.nx + motion[m + 1] * ground.ny + motion[m + 2] * ground.nz);
        const hard = into < -1.2;
        const back = into * (hard ? 1.28 : 1);
        const slow = Math.exp(-dt * 2.2) * (hard ? 0.75 : 1);
        motion[m] = (motion[m] - ground.nx * back) * slow;
        motion[m + 1] = (motion[m + 1] - ground.ny * back) * slow;
        motion[m + 2] = (motion[m + 2] - ground.nz * back) * slow;
        motion[m + 3] = Math.min(22, Math.hypot(motion[m], motion[m + 1], motion[m + 2]) / size);
      }
      place[o + 3] = size * V.ramp(motion[m + 5], 0, 0.5);
    }
    geometry.instanceCount = ring.left > 0 ? LUMPS : 1;
    buffer.needsUpdate = true;
  }

  function clear() {
    place.fill(0);
    motion.fill(0);
    ring.next = ring.left = 0;
    buffer.needsUpdate = true;
    geometry.instanceCount = 1;
  }

  return { add, move, clear, color };
}

/** A small stone with corners, the same one for every lump. */
function stone() {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.78 + 0.34 * Math.abs(Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k);
  }
  g.deleteAttribute('uv');
  return g;
}

function lumpLook(color) {
  const place = attribute('place', 'vec4');
  const spin = attribute('spin', 'vec4');
  const m = new THREE.MeshLambertNodeMaterial({ flatShading: true });
  m.colorNode = color;
  m.positionNode = Fn(() => {
    const near = smoothstep(0.6, 1.8, cameraPosition.distance(place.xyz)); // never on the lens
    const p = positionGeometry.mul(place.w).mul(near);
    const c = spin.w.cos();
    const axis = spin.xyz;
    const turned = p.mul(c).add(cross(axis, p).mul(spin.w.sin())).add(axis.mul(dot(axis, p)).mul(c.oneMinus()));
    return turned.add(place.xyz);
  })();
  return m;
}
