// What makes a black skier a body and not a hole in the picture. Black cloth swallows nearly all light that falls straight on
// it, but not the light that only brushes it: along its outline fine hairs and the coating catch the low sun in a thin warm
// line, and what faces up is a little blue from the sky. The film turns everything very dark into plain black, so both are
// somewhat stronger here than a light meter would find.

import { Fn, cameraPosition, fwidth, min, mix, normalWorld, normalize, positionWorld, pow, saturate, smoothstep, vec3 } from 'three/tsl';
import { lobe, skyFrom, TOWARD } from '../spray/light.js';
import { SUN, sunAt } from './light.js';

const WARM = vec3(1, 0.5, 0.25).div(SUN[0]); // the sun and the yellow haze around it

const eye = normalize(cameraPosition.sub(positionWorld));
/** 0 where it faces you, 1 where it turns away from you. */
const turned = saturate(normalWorld.dot(eye)).oneMinus();

/** The light of the sky that comes back. Only the tops of folds are light, so folds can be read. `open` is how much sky a spot sees. */
const above = /*@__PURE__*/ Fn(([open]) => {
  const n = normalWorld;
  const top = saturate(n.y.mul(0.62).add(0.38)).toVar();
  const t = turned.toVar();
  return skyFrom(normalize(n.add(vec3(0, 0.35, 0)))).mul(vec3(1.1, 1, 0.82)).mul(top.mul(top).add(0.06)).mul(t.mul(t).mul(1.6).add(0.55)).mul(mix(0.3, 1, open));
});

/** Less of what is narrower than a pixel, or an edge that turns toward the sun would be a row of bright dots. */
const calm = fwidth(turned).mul(2.5).add(1);

/** The thin line. Light goes on through hairs nearly the way it came, so it is brightest for whoever looks toward the sun. */
const line = /*@__PURE__*/ Fn(([thin]) => pow(turned, thin)
  .mul(smoothstep(-0.12, 0.02, normalWorld.dot(eye))) // slivers in a fold that look away from you
  .mul(smoothstep(-0.75, 0, normalWorld.y)) // the sun is low, but never below you
  .mul(smoothstep(-0.35, 0.3, normalWorld.dot(TOWARD))).mul(lobe(eye.dot(TOWARD).negate(), 0.5).mul(4.6).add(0.12)));

/**
 * Gives a material both. `sky` is how much of the sky comes back, `sun` how strong the line is, and `thin` how thin. `shiny` is the most
 * that it mirrors of the sun. Where
 * the skier's own shadow falls, like in a fold of the jacket, there is no line.
 */
export function edged(material, open, { sky, sun, thin, shiny }) {
  material.emissiveNode = above(open).mul(sky);
  const setup = material.setupLightingModel;
  material.setupLightingModel = function (builder) {
    const model = setup.call(this, builder);
    const direct = model.direct;
    model.direct = function (light, b) {
      const { directSpecular } = light.reflectedLight;
      const before = directSpecular.toVar();
      direct.call(this, light, b);
      const mirrored = min(directSpecular.sub(before).div(calm), vec3(shiny));
      const here = light.lightColor.r.mul(0.8).add(sunAt(positionWorld, 0).mul(open).mul(SUN[0] * 0.2)); // the map of shadows is rough at an edge
      directSpecular.assign(before.add(mirrored).add(WARM.mul(here).mul(line(thin)).mul(sun).mul(mix(0.25, 1, open)).div(calm)));
    };
    return model;
  };
}
