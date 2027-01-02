// The light of the four towers at the Bake-Off. They stand around the finish and The Cherry and all look down at it, so
// together they are one wide warm light from above: no lamp of its own for every tower, or everything in the whole game would
// have to ask all of them. It falls on everything that is lit, the snow, the stands and the skier alike.

import * as THREE from 'three/webgpu';
import { Fn, length, positionWorld, smoothstep, uniform, vec2, vec3 } from 'three/tsl';
import { ARCH } from '../../sim/land/regions/park-contests.js';
import { gx, gz } from '../../sim/land/map.js';
import { height } from '../../sim/world.js';

const MIDDLE = [gx(ARCH.x + 42), gz(ARCH.z - 3)];
const REACH = [122, 62]; // meters along the run and across it until nothing is left
const POOLS = [[-30, -9], [-30, 11], [46, -12]]; // where two of them meet it is brighter: under the arch and at The Cherry
const WARM = [1, 0.72, 0.42];
const HIGH = 24; // meters over the finish the lamps hang. Above them it is dark

/** 0 by day, 1 when they are on. */
export const floods = uniform(1);

export function makeFloods(scene) {
  const floor = height(...MIDDLE);
  const light = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  light.name = 'the light of the towers';
  light.colorNode = Fn(() => {
    const p = positionWorld.xz.sub(vec2(...MIDDLE)).toVar();
    const edge = smoothstep(1, 0.42, length(p.div(vec2(...REACH))));
    let pools = 0.5;
    for (const [x, z] of POOLS) pools = smoothstep(46, 6, length(p.sub(vec2(x, z)))).mul(0.42).add(pools);
    const below = smoothstep(floor + HIGH + 34, floor + HIGH + 8, positionWorld.y); // the kicker lies higher than the finish
    return vec3(...WARM).mul(edge).mul(pools).mul(below).mul(floods).mul(Math.PI * 0.55);
  })();
  scene.add(light);
  return light;
}
