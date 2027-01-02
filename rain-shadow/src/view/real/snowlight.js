// How snow answers light. It is a heap of clear crystals, not a white wall: light goes in, wanders from one crystal to the
// next and comes out again somewhere beside it. So small shapes are softer than on paint, deep holes turn blue, because ice
// swallows a little red on the way, and toward a low sun the whole surface shines, because crystals mostly pass light on
// in the direction it was going. And now and then one of them lies just right and flashes.

import * as THREE from 'three/webgpu';
import {
  BRDF_GGX, BRDF_Lambert, Fn, cameraViewMatrix, diffuseColor, dot, exp, float, floor, fract, hash, int, length, max, min, mix, normalView, normalize,
  positionLocal, positionViewDirection, pow, roughness, smoothstep, specularColor, uint, vec2, vec3,
} from 'three/tsl';

const SOFT = 0.4; // how much of the light wanders around the small shapes
const SHINE = 0.75; // how strongly snow shines toward the sun
const ALONG = 0.7; // how straight a crystal passes light on: 0 to all sides, 1 straight on
const SPARKS = [[0.007, 4], [0.021, 5.5], [0.07, 9]]; // the three sizes: meters from one crystal to the next, and how bright
const TILT = 0.55; // how much crystals lean to all sides

/** Flashes of single crystals. `h` is the way halfway between eye and sun, in the world. `wide` is a pixel in meters. */
const sparks = /*@__PURE__*/ Fn(([at, h, wide]) => {
  const sum = float(0).toVar();
  for (const [size, bright] of SPARKS) {
    const p = at.div(size).toVar();
    const cell = floor(p).toVar();
    const seed = uint(int(cell.x).add(40000)).mul(1597).add(uint(int(cell.y).add(40000)).mul(51749)).toVar();
    const a = hash(seed).toVar();
    const b = hash(seed.add(7)).toVar();
    const lean = vec3(a.sub(0.5), 1, b.sub(0.5)).mul(vec3(TILT * 2, 1, TILT * 2));
    const meets = smoothstep(0.9965, 0.9998, dot(normalize(lean), h));
    // A crystal is much smaller than a pixel, so the spot is a pixel wide, and weaker the more snow shares that pixel.
    const dot_ = max(wide.div(size).mul(0.75), 0.07).toVar();
    const spot = smoothstep(dot_, dot_.mul(0.4), length(fract(p).sub(vec2(hash(seed.add(13)), hash(seed.add(29))).mul(0.6).add(0.2))));
    sum.addAssign(meets.mul(spot).mul(bright).mul(smoothstep(0.62, 0.2, dot_)));
  }
  return sum;
});

export class SnowLight extends THREE.PhysicalLightingModel {
  /** `s` comes from snow.js: what the light has to know about the surface. */
  constructor(s) {
    super();
    this.s = s;
  }

  direct({ lightDirection, lightColor, reflectedLight }) {
    const { s } = this;
    const V = positionViewDirection;
    const light = lightColor.mul(s.sun).toVar();
    const facing = max(dot(normalView, lightDirection), 0).mul(s.dry ? s.dry.oneMinus() : 1).toVar(); // sand has a light of its own
    const calm = max(dot(s.calm, lightDirection), 0).toVar();
    const seen = max(dot(normalView, V), 0).toVar();
    const soft = mix(facing, calm, s.is.mul(SOFT)).toVar();
    reflectedLight.directDiffuse.addAssign(light.mul(soft).mul(BRDF_Lambert({ diffuseColor: diffuseColor.rgb })));
    if (s.dry) reflectedLight.directDiffuse.addAssign(light.mul(s.glow).mul(s.dry).mul(BRDF_Lambert({ diffuseColor: diffuseColor.rgb })));

    // Light that met only one crystal on its way: nearly straight on, toward whoever looks at the sun.
    const c = dot(V.negate(), lightDirection);
    const phase = float(1 - ALONG * ALONG).div(pow(max(float(1 + ALONG * ALONG).sub(c.mul(2 * ALONG)), 0.01), 1.5)).div(4 * Math.PI);
    const shine = facing.div(facing.add(seen).add(0.08)).mul(phase).mul(s.is).mul(SHINE);
    // The smooth skin of pressed snow.
    const skin = min(BRDF_GGX({ lightDirection, f0: specularColor, f90: float(1), roughness }), vec3(1.6)).mul(facing);
    const half = normalize(lightDirection.add(V));
    const flash = sparks(positionLocal.xz, cameraViewMatrix.transpose().transformDirection(half), s.wide).mul(s.is).mul(smoothstep(0.0, 0.06, facing));
    reflectedLight.directSpecular.addAssign(light.mul(skin.add(shine).add(flash)));
  }

  indirectDiffuse(builder) {
    const { irradiance, reflectedLight } = builder.context;
    const { s } = this;
    // The less sky a place sees, the further its light has come through the snow, and the bluer it is.
    const open = pow(vec3(max(s.sky, 0.02)), mix(vec3(1), vec3(1.35, 1.05, 0.75), s.is));
    const through = exp(s.deep.mul(vec3(-4.4, -2.1, -0.9)));
    reflectedLight.indirectDiffuse.addAssign(irradiance.mul(open).mul(through).mul(BRDF_Lambert({ diffuseColor: diffuseColor.rgb })));
  }

  ambientOcclusion(builder) {
    builder.context.reflectedLight.indirectSpecular.mulAssign(this.s.sky.mul(this.s.sky));
  }
}
