// Grains: hard little bits that fly in arcs, flash when they turn a flat side to the sun, hop once, and lie there for a
// moment before they belong to the ground (p.18). Where one is follows from its age, hop and all.

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraWorldMatrix, dot, exp, float, max, min, mix, positionGeometry, saturate,
  screenSize, select, sin, smoothstep, sqrt, step, varyingProperty, vec2, vec3,
} from 'three/tsl';
import * as W from '../../sim/world.js';
import { clamp } from '../../sim/vec.js';
import { wind } from '../real/wind.js';
import { makeRing, square } from './bits.js';
import { beforeSkier, besideSkier, clearOf, lobe, roomFor, skyFrom, snowSeen, SUNGLOW, SUNLIT, sunAt, TOWARD } from './light.js';

const MANY = 9000;
const WIDE = 20; // numbers that describe one grain
const PARTS = ['born', 'thrown', 'shape', 'below', 'fate'];
const PULL = 9.81;
const SHUTTER = 1 / 50; // seconds a frame is open: everything that moves smears like on film
const HOP = 0.34; // share of its speed into the ground that it comes off again with
const KEEP = 0.45; // and of its speed along the ground

export function makeGrains(scene, air, tint) {
  const ring = makeRing(MANY, WIDE);
  ring.show(scene, square(PARTS, ring.buffer), look(air, tint), 11, 'grains');

  return {
    ring,
    /**
     * A new grain at p with speed v, `ago` seconds old already. It comes down on the ground around `g`, wherever that really
     * is by then. With `long` it is silk instead: a bundle of grains too fine to see one by one, drawn as a soft streak of so
     * many seconds, and gone before it gets anywhere.
     */
    add(p, v, size, long, solid, open, ago, drag, sand, g, random) {
      const now = air.clock.value;
      const sx = -g.nx / g.ny; // how the ground slopes
      const sz = -g.nz / g.ny;
      // How long until it is down again, if the ground here went on for ever?
      const pull = PULL * g.ny;
      const up = v.x * g.nx + v.y * g.ny + v.z * g.nz;
      const high = Math.max(0, (p.y - g.y - sx * (p.x - g.x) - sz * (p.z - g.z)) * g.ny);
      const into = Math.sqrt(Math.max(0.01, up * up + 2 * pull * high));
      let down = Math.max(0.06, (up + into) / pull);
      const far = (1 - Math.exp(-drag * down)) / drag;
      // The real ground where it ends up, which past a lip is much further down.
      const x = v.x * far;
      const z = v.z * far;
      const floor = W.height(p.x + x, p.z + z);
      const flat = g.y + sx * (p.x + x - g.x) + sz * (p.z + z - g.z); // where it would have been
      down += clamp((flat - floor) / into, -down * 0.7, 1.5);
      const life = long > 0 ? Math.min(down, 0.16 + 0.3 * random()) : down + 0.25 + 0.9 * random();
      const o = ring.take(now, life);
      if (o < 0) return;
      const { data } = ring;
      wind.at(p.x, p.z, blows);
      data[o] = p.x;
      data[o + 1] = p.y;
      data[o + 2] = p.z;
      data[o + 3] = now - ago;
      data[o + 4] = v.x;
      data[o + 5] = v.y;
      data[o + 6] = v.z;
      data[o + 7] = life;
      data[o + 8] = size;
      data[o + 9] = long;
      data[o + 10] = solid;
      data[o + 11] = open;
      data[o + 12] = floor - sx * x - sz * z;
      data[o + 13] = sx;
      data[o + 14] = sz;
      data[o + 15] = random();
      data[o + 16] = down;
      data[o + 17] = blows.x * 0.3;
      data[o + 18] = blows.z * 0.3;
      data[o + 19] = sand ? -drag : drag;
    },
  };
}
const blows = { x: 0, y: 0, z: 0 };

function look(air, tint) {
  const vAt = varyingProperty('vec2', 'vAt'); // place in the dot, -1 to 1
  const vSolid = varyingProperty('float', 'vSolid');
  const vLight = varyingProperty('vec3', 'vLight');
  const vEdge = varyingProperty('float', 'vEdge'); // 1 has an edge, 0 is soft
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
  // A grain has its own blur, from its own way through the picture. So it tells the film not to smear it together with the
  // ground behind it: below zero in the fourth number means that this pixel stays as it is (real/film.js).
  Object.assign(m, {
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.ReverseSubtractEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });

  m.positionNode = Fn(() => {
    const born = attribute('born', 'vec4');
    const thrown = attribute('thrown', 'vec4');
    const shape = attribute('shape', 'vec4'); // radius, seconds of trail, how solid, how much sun
    const ground = attribute('below', 'vec4'); // height, two slopes, and a number of its own
    const fate = attribute('fate', 'vec4'); // when it is down, wind x and z, how the air slows it (below zero for sand)
    const own = ground.w;
    const age = air.clock.sub(born.w).toVar();
    const alive = step(0, age).mul(step(age, thrown.w));
    const drag = fate.w.abs();
    const end = vec3(fate.y, float(-PULL).div(drag), fate.z).toVar(); // the speed the air brings it to in the end
    const flying = min(age, fate.x).toVar();
    const left = exp(drag.mul(flying).negate()).toVar();
    const at = born.xyz.add(thrown.xyz.sub(end).mul(left.oneMinus()).div(drag)).add(end.mul(flying)).toVar();
    const speed = mix(end, thrown.xyz, left).toVar();

    // Down. What is left of its speed takes it up once more, and then it stays.
    const n = vec3(ground.y.negate(), 1, ground.z.negate()).normalize().toVar();
    const into = min(speed.dot(n), 0).toVar();
    const off = speed.sub(n.mul(into)).mul(KEEP).sub(n.mul(into).mul(HOP)).toVar();
    const again = into.mul(-2 * HOP).div(n.y.mul(PULL)).min(0.5).toVar();
    const since = max(age.sub(fate.x), 0).toVar();
    const t = min(since, again).toVar();
    at.addAssign(off.mul(t)).addAssign(vec3(0, -0.5 * PULL, 0).mul(t.mul(t)));
    const landed = step(0.0001, since).toVar();
    const lies = step(again, since).mul(landed).toVar();
    speed.assign(select(landed.greaterThan(0.5), off.add(vec3(0, -PULL, 0).mul(t)), speed).mul(lies.oneMinus()));
    const above = (p) => p.y.sub(ground.x).sub(ground.y.mul(p.x.sub(born.x))).sub(ground.z.mul(p.z.sub(born.z)));
    const high = above(at).toVar();
    at.y.subAssign(min(high.sub(shape.x.mul(0.5)), 0)); // never under the snow

    const eye = cameraPosition;
    const right = cameraWorldMatrix.element(0).xyz;
    const up = cameraWorldMatrix.element(1).xyz;
    const ahead = cameraWorldMatrix.element(2).xyz.negate();
    const far = at.sub(eye).dot(ahead).toVar();
    const pixel = far.mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y));
    const size = shape.x;
    const wide = max(size, pixel.mul(0.7)).toVar(); // never thinner than a pixel, only fainter

    // Smeared along the way it goes past the camera.
    const flow = speed.sub(air.camera).toVar();
    const seen = vec2(flow.dot(right), flow.dot(up)).toVar();
    const fast = seen.length().toVar();
    const along = select(fast.greaterThan(0.01), seen.div(max(fast, 0.01)), vec2(1, 0)).toVar();
    const across = vec2(along.y.negate(), along.x);
    const long = wide.add(fast.mul(shape.y.add(SHUTTER)).mul(0.5)).toVar();
    const o = along.mul(positionGeometry.x.mul(long)).add(across.mul(positionGeometry.y.mul(wide))).toVar();
    const here = at.add(right.mul(o.x)).add(up.mul(o.y));

    const silk = step(0.0001, shape.y);
    const gone = mix(smoothstep(thrown.w, max(thrown.w.sub(0.3), fate.x.mul(0.7)), age), age.div(max(thrown.w, 0.01)).oneMinus(), silk).toVar();
    const solid = shape.z.mul(gone).mul(alive).mul(roomFor(far, size, 1.5)).mul(clearOf(besideSkier(air, { at, here: at, eye, right, up, ahead }), beforeSkier(air, { at, eye, ahead }))).mul(size.div(wide)).mul(sqrt(wide.div(long))).toVar();

    // Ice has flat sides. Whenever one of them is turned just right, the sun is in it for an instant.
    const turning = own.mul(97).add(flying.add(t).mul(own.mul(37).fract().mul(34).add(9)));
    const flash = smoothstep(0.965, 1, sin(turning)).mul(step(fate.w, 0).oneMinus()).mul(silk.oneMinus());
    const way = at.sub(eye).normalize().toVar();
    const paint = mix(vec3(...tint.snow), vec3(...tint.sand), step(fate.w, 0));
    const sun = SUNLIT.mul(shape.w).mul(sunAt(at)).toVar();
    const through = lobe(way.dot(TOWARD), 0.6).mul(Math.PI).toVar();
    // Toward the sun it glows like the clouds do, and it is never a dark speck in front of the snow it came from.
    const sandy = step(fate.w, 0);
    const lit = sun.mul(through.mul(0.35).add(0.35)).add(SUNGLOW.mul(shape.w).mul(sunAt(at)).mul(lobe(way.dot(TOWARD), 0.6)).mul(1.1).mul(sandy.oneMinus()))
      .add(skyFrom(vec3(0, 1, 0)).add(skyFrom(way.negate())).mul(0.5));
    const least = snowSeen(vec2(ground.y, ground.z), sunAt(at), way).mul(2.2).mul(sandy.oneMinus());
    vLight.assign(paint.mul(max(lit, least).add(mix(vec3(1, 0.62, 0.36), SUNLIT, sandy).mul(shape.w).mul(sunAt(at)).mul(flash).mul(through.mul(2).add(1.5)))));
    vAt.assign(positionGeometry.xy);
    vSolid.assign(solid);
    vEdge.assign(smoothstep(0.02, 0.008, size).mul(silk.oneMinus()));
    return mix(eye, here, step(0.008, solid)); // what nobody can see shrinks to a point
  })();
  const ball = saturate(dot(vAt, vAt).oneMinus()).toVar();
  m.colorNode = vLight;
  m.opacityNode = vSolid.mul(mix(ball.pow(1.5), sqrt(ball), vEdge));
  return m;
}
