// What dust, grains and the shade under them look like, written for the graphics chip.

import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraWorldMatrix, color, dot, exp, float, max, mix,
  positionGeometry, saturate, screenSize, sin, smoothstep, sqrt, step, uniform, varyingProperty, vec2, vec3,
} from 'three/tsl';

const SHUTTER = 1 / 50; // seconds a frame is open: everything that moves smears like on film
const SOFT = { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true };

/** The scene's own sun and sky, so spray always matches the ground it came off. */
export function lightOf(scene) {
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
  const sand = step(shape.z, -0.0001).toVar();
  const pick = (get) => mix(get(look.airs.snow), get(look.airs.sand), sand);
  const age = look.clock.sub(born.w).toVar();
  const part = saturate(age.div(max(thrown.w, 0.001))).toVar();
  const alive = step(0, age).mul(step(age, thrown.w));

  // Thrown hard, slowed by the air, and in the end carried by it. Dust also curls a little.
  const drag = mix(pick((a) => float(a.dustDrag)), pick((a) => float(a.grainDrag)), grain).toVar();
  // The speed the air brings each of them to in the end.
  const dustEnd = pick(({ wind: [x, y, z], dustFall }) => vec3(x, y - dustFall, z));
  const grainEnd = pick(({ wind: [x, , z], grainDrag }) => vec3(x * 0.3, -9.81 / grainDrag, z * 0.3));
  const end = mix(dustEnd, grainEnd, grain).toVar();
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
  const solid = abs(shape.z).mul(mix(thin, smoothstep(1, 0.7, part), grain)).mul(alive);
  const above = (p) => p.y.sub(floor.x).sub(floor.y.mul(p.x.sub(born.x))).sub(floor.z.mul(p.z.sub(born.z)));
  const speed = mix(end, thrown.xyz, left);
  return { at, speed, size, solid, grain, trail: shape.y.mul(grain), above, slope: floor.yz, own: floor.w, sand };
}

/**
 * How much of a bit you may see, 0 to 1. It is gone before it could fill the lens, and nearly so between
 * the camera and the skier, because "you can always see yourself" (p.24). A big puff counts from its edge.
 */
function allowed(look, { at, size, trail }) {
  const from = at.sub(cameraPosition).toVar();
  const far = from.dot(cameraWorldMatrix.element(2).xyz).negate().toVar();
  const near = trail.greaterThan(0).select(2, 1); // silk goes earlier, close up it looks like petals
  const room = smoothstep(near.mul(0.3), near.mul(1.1), far).mul(smoothstep(0.95, 0.4, size.div(max(far, 0.01))));
  const view = look.skier.sub(cameraPosition).toVar();
  const share = from.dot(view).div(view.dot(view)).toVar();
  const beside = from.sub(view.mul(share)).length().sub(size.mul(0.6));
  return room.mul(mix(0.1, 1, max(smoothstep(0.2, 0.8, beside), smoothstep(0.93, 1, share))));
}

/** One soft dot, flat to the camera. */
export function dotLook(look, light) {
  const vAt = varyingProperty('vec2', 'vAt'); // place in the dot, -1 to 1
  const vSolid = varyingProperty('float', 'vSolid');
  const vHigh = varyingProperty('float', 'vHigh'); // meters above the ground
  const vSoft = varyingProperty('float', 'vSoft'); // over how many meters it melts into the ground
  const vSun = varyingProperty('vec3', 'vSun'); // where the sun is, seen from the dot
  const vKind = varyingProperty('vec3', 'vKind'); // dust or grain, its own number, and snow or sand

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
    vKind.assign(vec3(bit.grain, bit.own, bit.sand));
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
  const round = smoothstep(0.08, 0.35, vSoft).mul(loose).mul(0.6); // small puffs merge, big ones have a dark side
  const lit = mix(float(0.82), saturate(facing.mul(0.5).add(0.5)).pow(1.4), round);
  const low = mix(0.62, 1, smoothstep(0, 1.2, vHigh)); // the bottom of a cloud stands in its own shade
  const own = vKind.y.mul(0.16).add(0.88); // no two puffs quite the same
  const { snow, sand } = look.airs;
  const paint = mix(mix(color(snow.dust), color(snow.grain), vKind.x), mix(color(sand.dust), color(sand.grain), vKind.x), vKind.z);
  m.colorNode = paint.mul(light.sky.add(light.sun.mul(lit))).mul(low).mul(own);
  return m;
}

/** The shade under a cloud. It is what makes a wall of snow stand on the ground (Video 2). */
export function shadeLook(look, light) {
  const vAt = varyingProperty('vec2', 'vAt');
  const vDark = varyingProperty('float', 'vDark');
  const vSand = varyingProperty('float', 'vSand');
  const { snow, sand } = look.airs;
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
    const dark = bit.solid.mul(allowed(look, bit)).mul(size.div(wide)).mul(mix(float(snow.shade), float(sand.shade), bit.sand)).toVar();
    vAt.assign(positionGeometry.xy);
    vDark.assign(dark);
    vSand.assign(bit.sand);
    return mix(cameraPosition, foot.sub(vec3(0, above(foot).sub(0.02), 0)), step(0.008, dark));
  })();
  m.colorNode = mix(color(snow.ground), color(sand.ground), vSand).mul(light.sky);
  m.opacityNode = vDark.mul(saturate(dot(vAt, vAt).oneMinus()).pow(1.5));
  return m;
}
