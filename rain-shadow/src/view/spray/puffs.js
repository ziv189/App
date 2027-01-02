// Clouds of snow. Each puff is a little film of 36 moments, flown in Blender and lit there from six sides (art/powder.py).
// Here the six are mixed by where the sun and the sky really are, for every puff. Snow dust sends most light on nearly the
// way it came. So a cloud hides little and glows toward the sun: gold at its thin edges, violet where the snow is thick.

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cameraPosition, cameraWorldMatrix, clamp, cos, exp, float, floor, int, ivec2, log, max, min, mix, mod, positionGeometry, saturate,
  sin, smoothstep, step, texture, textureLoad, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';
import * as W from '../../sim/world.js';
import { numbers, picture } from '../real/files.js';
import { wind } from '../real/wind.js';
import { counted, makeRing, round } from './bits.js';
import { adds, beforeSkier, besideSkier, clearOf, FREE, glows, onward, roomFor, skyFrom, snowLight, snowSeen, SUNGLOW, SUNLIT, sunAt, TOWARD, WHITE } from './light.js';

const WIDE = 20; // numbers that describe one puff
const PARTS = ['born', 'thrown', 'shape', 'below', 'drift'];
const SIDE = 6; // moments in a row
const MOMENTS = SIDE * SIDE;
const NOTES = 12; // numbers about each moment: right, up, half its width, how far the puff reaches about, and to eight sides
const SHUTTER = 1 / 50; // seconds a frame is open

/**
 * How many there can be at once, and how much smaller than in the film. `turns` is how far one may be turned in the picture,
 * `along` is for what flies to the right in its film, and `dense` for what throws shade on the snow.
 */
export const FILMS = {
  burst: { size: 110, scale: 1, turns: 6.2, dense: true },
  sheet: { size: 130, scale: 1, turns: 0.35, along: true, dense: true },
  drift: { size: 110, scale: 0.4, turns: 6.2 },
  curtain: { size: 90, scale: 0.6, turns: 0.25 },
};

/** Where a puff is, from nothing but its age, and which two moments of its film it shows. */
function flown(air, notes) {
  const born = attribute('born', 'vec4'); // where, and when
  const thrown = attribute('thrown', 'vec4'); // how fast, and how long it lasts
  const shape = attribute('shape', 'vec4'); // size, turn (below zero it is mirrored), how thick, how much sun the rest of its cloud lets through
  const ground = attribute('below', 'vec4'); // height below it, two slopes, and a number of its own
  const drift = attribute('drift', 'vec4'); // the wind when it was born: x, how fast it sinks, z. And how soon the air stops it, below zero for sand
  const age = air.clock.sub(born.w).toVar();
  const part = saturate(age.div(max(thrown.w, 0.001))).toVar();
  const alive = step(0, age).mul(step(age, thrown.w));
  const drag = drift.w.abs();
  const end = vec3(drift.x, drift.y.negate(), drift.z).toVar(); // what the air makes of its speed in the end
  const left = exp(drag.mul(age).negate()).toVar();
  const own = ground.w;
  const curl = sin(born.yzx.mul(1.7).add(own.mul(vec3(2.1, 1.3, 1.7)).mul(6)).add(age.mul(vec3(1.3, 0.9, 1.1))));
  const at = born.xyz
    .add(thrown.xyz.sub(end).mul(left.oneMinus()).div(drag))
    .add(end.mul(age))
    .add(curl.mul(age).mul(0.12))
    .toVar();
  const under = (x, z) => ground.x.add(ground.y.mul(x.sub(born.x))).add(ground.z.mul(z.sub(born.z)));
  const now = part.mul(MOMENTS - 1.001).toVar();
  const first = floor(now).toVar();
  const note = (n, i) => textureLoad(notes, ivec2(int(i), int(n))).x;
  const reach = mix(note(first, 3), note(first.add(1), 3), now.sub(first)).mul(shape.x).toVar();
  return { at, age, part, alive, speed: mix(end, thrown.xyz, left), shape, under, above: (p) => p.y.sub(under(p.x, p.z)), slope: ground.yz, sand: step(drift.w, 0), first, more: now.sub(first), note, reach };
}

export function makePuffs(scene, air, name, tint) {
  const film = FILMS[name];
  const ring = makeRing(film.size, WIDE);
  const empty = () => texture(new THREE.DataTexture(new Uint8Array(4), 1, 1));
  const a = empty();
  const b = empty();
  const notes = new THREE.DataTexture(new Float32Array(NOTES * MOMENTS), NOTES, MOMENTS, THREE.RedFormat, THREE.FloatType);
  notes.needsUpdate = true;
  ring.show(scene, counted(PARTS, ring.buffer), look(film, air, a, b, notes, tint), 10, `puffs ${name}`);
  if (film.dense) ring.show(scene, round(PARTS, ring.buffer), shade(air, notes), 5, `shade of ${name}`);

  return {
    ring,
    notes: notes.image.data,

    async load() {
      const how = { seen: false, repeat: false, sharp: 1 };
      const [one, two, { list }] = await Promise.all([picture(`puff_${name}_a`, how), picture(`puff_${name}_b`, how), numbers(`puff_${name}`)]);
      a.value = one;
      b.value = two;
      list.forEach((v, i) => (notes.image.data[i] = THREE.DataUtils.fromHalfFloat(v)));
      notes.needsUpdate = true;
    },

    /**
     * A new puff at p with speed v, `ago` seconds old already, `size` times as big as its film. `thick` is how much snow is
     * in it, `open` how much of the sun gets to it through the rest of its cloud, 0 to 1. `g` is the ground around here.
     */
    add(p, v, size, life, thick, open, ago, drag, falls, sand, g, random) {
      const now = air.clock.value;
      const o = ring.take(now, life);
      if (o < 0) return;
      const { data } = ring;
      const sx = -g.nx / g.ny; // how the ground slopes
      const sz = -g.nz / g.ny;
      wind.at(p.x, p.z, blows);
      const far = 1 / drag; // seconds of its first speed that it gets in the end
      const x = v.x * far + blows.x * life * 0.5;
      const z = v.z * far + blows.z * life * 0.5;
      data[o] = p.x;
      data[o + 1] = p.y;
      data[o + 2] = p.z;
      data[o + 3] = now - ago;
      data[o + 4] = v.x;
      data[o + 5] = v.y;
      data[o + 6] = v.z;
      data[o + 7] = life;
      data[o + 8] = size * film.scale;
      data[o + 9] = (0.02 + random() * film.turns) * (random() < 0.5 ? -1 : 1);
      data[o + 10] = thick;
      data[o + 11] = open;
      data[o + 12] = W.height(p.x + x, p.z + z) - sx * x - sz * z; // the real ground where it ends up, which past a lip is much further down
      data[o + 13] = sx;
      data[o + 14] = sz;
      data[o + 15] = random();
      data[o + 16] = blows.x;
      data[o + 17] = falls;
      data[o + 18] = blows.z;
      data[o + 19] = sand ? -drag : drag;
    },
  };
}
const blows = { x: 0, y: 0, z: 0 };

/**
 * The shade of a cloud on the snow. It is what makes a wall of snow stand on the ground. The sun is so low that it lies far
 * behind the cloud and is much longer than it. There, only the blue of the sky is left. So it takes away the red and leaves
 * every rib and track in the snow as it is.
 */
function shade(air, notes) {
  const vAt = varyingProperty('vec2', 'vAt');
  const vLeft = varyingProperty('vec3', 'vLeft');
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
  Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -10 });
  m.positionNode = Fn(() => {
    const puff = flown(air, notes);
    const { at, slope, shape, part, under } = puff;
    const size = puff.reach;
    const high = max(puff.above(at), 0).toVar();
    const steep = max(TOWARD.y.sub(slope.dot(TOWARD.xz)), 0.07).toVar(); // how high the sun stands over this slope
    const foot = at.xz.sub(TOWARD.xz.mul(high.div(steep).min(14))).toVar();
    const away = TOWARD.xz.normalize().toVar();
    const long = float(1).div(steep).clamp(1.2, 7).toVar();
    const flat = foot.add(away.mul(positionGeometry.x.mul(size).mul(long))).add(vec2(away.y.negate(), away.x).mul(positionGeometry.y.mul(size).mul(1.25))).toVar();
    const sun = sunAt(vec3(foot.x, under(foot.x, foot.y), foot.y));
    const gone = smoothstep(1, 0.4, part).mul(smoothstep(0, 0.1, puff.age)).mul(smoothstep(6, 2, high)).div(long.mul(0.25).add(0.75));
    const dark = gone.mul(sun).mul(shape.z).mul(puff.alive).mul(puff.sand.oneMinus()).mul(0.17).min(0.2).toVar();
    const sky = skyFrom(vec3(0, 1, 0)).toVar();
    vAt.assign(positionGeometry.xy);
    vLeft.assign(sky.div(sky.add(SUNLIT.mul(steep.min(0.6)))).sub(1).mul(dark));
    return mix(cameraPosition, vec3(flat.x, under(flat.x, flat.y).add(0.03), flat.y), step(0.015, dark));
  })();
  m.colorNode = vLeft.mul(saturate(vAt.dot(vAt).oneMinus()).pow(1.5)).add(1);
  return m;
}

function look(film, air, a, b, notes, tint) {
  const vPlace = varyingProperty('vec4', 'vPlace'); // where in the picture of this moment, and in the next one, -1 to 1
  const vCells = varyingProperty('vec4', 'vCells'); // which pictures those are
  const vMore = varyingProperty('vec4', 'vMore'); // how much of the next, how thick, meters above the ground, over how many it melts into it
  const vSides = ['Right', 'Left', 'Above', 'Front', 'Below', 'Behind'].map((n) => varyingProperty('vec3', `v${n}`));
  const vSun = varyingProperty('vec3', 'vSun');
  const vLeast = varyingProperty('vec3', 'vLeast'); // the snow below it. No snow in the air is darker than that
  const vBody = varyingProperty('vec4', 'vBody'); // where the skier is,
  const vBefore = varyingProperty('float', 'vBefore'); // and if this is in front of them
  const vOn = varyingProperty('vec4', 'vOn'); // how much of the sun goes on toward you after it was sent on once, twice, three times, and often

  const m = adds(new THREE.MeshBasicNodeMaterial());
  m.positionNode = Fn(() => {
    const puff = flown(air, notes);
    const { at, part, shape, first, more, note, reach } = puff;
    const eye = cameraPosition;
    const right = cameraWorldMatrix.element(0).xyz;
    const up = cameraWorldMatrix.element(1).xyz;
    const back = cameraWorldMatrix.element(2).xyz;
    const way = at.sub(eye).normalize().toVar();

    // This corner of its shape: where two of its eight sides meet, of whichever moment reaches further. So nothing is painted
    // where there is no snow.
    const k = positionGeometry.x;
    const l = mod(k.add(1), 8);
    const second = first.add(1);
    const h = (side) => max(note(first, side.add(4)), note(second, side.add(4)));
    const h0 = h(k).toVar();
    const h1 = h(l).toVar();
    const t0 = k.mul(Math.PI / 4).toVar();
    const t1 = t0.add(Math.PI / 4).toVar();
    const corner = vec2(h0.mul(sin(t1)).sub(h1.mul(sin(t0))), h1.mul(cos(t0)).sub(h0.mul(cos(t1)))).mul(Math.SQRT2).toVar();
    const inside = (n) => corner.sub(vec2(note(n, 0), note(n, 1))).div(max(note(n, 2), 0.001));
    vPlace.assign(vec4(inside(first), inside(second)));
    const cell = (n) => vec2(mod(n, SIDE), floor(n.div(SIDE)));
    vCells.assign(vec4(cell(first), cell(second)));

    // Its own right and up in the picture. What is thrown lies along its way, smeared a little by the shutter.
    const thrown = attribute('thrown', 'vec4').xyz;
    const flow = puff.speed.sub(air.camera).toVar();
    const seen = vec2(flow.dot(right), flow.dot(up)).toVar();
    const fast = seen.length().toVar();
    const turned = vec2(cos(shape.y), sin(shape.y));
    const lies = (film.along ? vec2(thrown.dot(right), thrown.dot(up)).add(vec2(0, 0.001)).normalize().add(turned.mul(0.3)).normalize() : turned).toVar();
    const ay = vec2(lies.y.negate(), lies.x).toVar();
    const ax = film.along ? lies : lies.mul(shape.y.lessThan(0).select(-1, 1)).toVar(); // left and right may change places, above and below never
    const flat = ax.mul(corner.x).add(ay.mul(corner.y)).mul(shape.x).toVar();
    const streak = fast.greaterThan(0.01).select(seen.div(max(fast, 0.01)), vec2(1, 0)).toVar();
    flat.addAssign(streak.mul(flat.dot(streak)).mul(fast.mul(SHUTTER * 0.5).div(max(reach, 0.01)).min(1.5)));
    const here = at.add(right.mul(flat.x)).add(up.mul(flat.y)).toVar();

    const ahead = back.negate();
    const see = roomFor(at.sub(eye).dot(ahead), reach).toVar();
    vBody.assign(besideSkier(air, { at, here, eye, right, up, ahead }));
    vBefore.assign(beforeSkier(air, { at, eye, ahead }));
    const thin = smoothstep(1, 0.35, part).mul(smoothstep(0, 0.12, part).mul(0.7).add(0.3));
    const thick = shape.z.mul(thin).mul(see).mul(puff.alive).toVar();
    vMore.assign(vec4(more, thick, puff.above(here), reach.mul(0.4).add(0.02)));

    // The light from its own six sides. Less of the sky gets to what is deep inside of a big cloud.
    const X = right.mul(ax.x).add(up.mul(ax.y)).toVar();
    const Y = right.mul(ay.x).add(up.mul(ay.y)).toVar();
    const Z = way.negate();
    const paint = mix(vec3(...tint.snow), vec3(...tint.sand), puff.sand).toVar();
    const reaches = sunAt(at).toVar();
    const sun = SUNLIT.mul(reaches).mul(paint).toVar();
    const ground = mix(snowLight(puff.slope, reaches), skyFrom(vec3(0, -1, 0)), puff.sand).toVar();
    const spread = sun.mul(mix(0.8, 1, shape.w)).mul(mix(1.5, 0.75, puff.sand)).toVar(); // light that wanders finds its way around
    const deep = paint.mul(mix(0.9, 1.05, shape.w)).mul(mix(1, 0.46, puff.sand)).toVar(); // sand swallows light, snow doesn't
    [X, X.negate(), Y, Z, Y.negate(), way].forEach((d, i) => {
      const s = max(d.dot(TOWARD), 0);
      vSides[i].assign(spread.mul(s.mul(s)).add(skyFrom(d, ground).mul(deep)));
    });
    vLeast.assign(snowSeen(puff.slope, reaches, way).mul(mix(1.22, 0.3, puff.sand)));
    vSun.assign(SUNGLOW.mul(mix(1, 0.33, puff.sand)).mul(reaches).mul(shape.w).mul(paint));
    vOn.assign(onward(way.dot(TOWARD)));
    return mix(eye, here, step(0.02, thick)); // what nobody can see shrinks to a point
  })();

  const shown = Fn(() => {
    // One moment reaches further than the next. Beyond its own border a picture has nothing, or that border would be drawn out
    // into straight lines.
    const within = (place) => smoothstep(0.99, 0.85, max(place.x.abs(), place.y.abs()));
    const uv = (place, cells) => clamp(place, -0.985, 0.985).mul(vec2(0.5, -0.5)).add(0.5).add(cells).div(SIDE);
    const uv0 = uv(vPlace.xy, vCells.xy).toVar();
    const uv1 = uv(vPlace.zw, vCells.zw).toVar();
    const in0 = vec4(1, 1, 1, within(vPlace.xy));
    const in1 = vec4(1, 1, 1, within(vPlace.zw));
    const A = mix(a.sample(uv0).mul(in0), a.sample(uv1).mul(in1), vMore.x).toVar();
    const B = mix(b.sample(uv0), b.sample(uv1), vMore.x).toVar();
    // How much snow you look through. Near the ground it melts away, so no edge ever shows where it meets the snow.
    const snow = log(min(A.a, 0.996).oneMinus()).div(-FREE).mul(vMore.y).mul(saturate(vMore.z.div(vMore.w))).mul(clearOf(vBody, vBefore)).toVar();
    const hides = exp(snow.mul(-FREE)).oneMinus().toVar();
    const white = exp(snow.mul(-WHITE)).oneMinus();
    const [right, left, above, front, below, behind] = vSides;
    const light = max(right.mul(A.r).add(left.mul(A.g)).add(above.mul(A.b)).add(front.mul(B.r)).add(below.mul(B.g)).add(behind.mul(B.b)), vLeast);
    // The thickest spots get darker toward violet, but never so quickly that they look like holes.
    return vec4(light.mul(white).add(vSun.mul(glows(snow.div(snow.mul(0.14).add(1)), vOn))), hides);
  })();
  m.colorNode = shown.rgb;
  m.opacityNode = shown.a;
  return m;
}
