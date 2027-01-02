// The light on the character. Everything else in the picture is red and blue with evening. In that light a blue jersey would be
// violet and nearly black, and white would be pink. Films put a lamp beside the camera and keep the face of their hero in
// its own colors, and so do we: the light of the scene arrives from where it comes from, as strong and with all its
// shadows, but most of its color is taken out. Some of it stays, or the character wouldn't belong there.
//
// Then there is the film itself. Its table (art/grade.py) turns deep blue into violet and swallows dark colors. What the
// screen should show is known here, so it is worked out what light the film needs for that: `unfilm`.
//
// Without a film, in the white studio of tools/sheet.mjs, none of this happens.

import * as THREE from 'three/webgpu';
import { Fn, cameraPosition, diffuseColor, dot, exp2, float, fwidth, log2, max, mix, normalView, normalWorld, normalize, positionWorld, pow, saturate, smoothstep, vec3, vec4 } from 'three/tsl';
import { EXPOSURE } from './light.js';
import { TOWARD } from '../spray/light.js';

const SUNNY = 0.13; // so much of the color of the evening stays in the light: of the red sun
const SHADY = 0.26; // and of the blue sky
const MUCH = 1.25; // paper in the sun is nearly white on the screen, and light gray in the shade
const LAMP = vec3(1.0, 1.0, 1.03).mul(0.13); // from beside the camera
const brightness = vec3(0.2126, 0.7152, 0.0722);

/** Light without most of its color, but as bright. */
export const calmed = (c, tint = SHADY) => mix(vec3(dot(c, brightness)), c, tint).mul(MUCH);

/**
 * From what the screen should show, as linear light, to the light the film has to get for it. Found by trying out the colors of the
 * character on art/grade.py: they come out within 2% of what is asked for.
 */
export const unfilm = /*@__PURE__*/ Fn(([shown]) => {
  const u = log2(max(shown, 1e-4).add(0.0023)).toVar();
  const g = exp2(u.mul(u.mul(u.mul(u.mul(0.0044).add(0.103)).add(0.8063)).add(3.1238)).add(1.0757)).toVar();
  return max(vec3(
    g.x.add(g.y.mul(0.0461)).sub(g.z.mul(0.0144)),
    g.y.add(g.x.mul(0.0641)).sub(g.z.mul(0.0246)),
    g.z.add(g.x.mul(0.3798)).sub(g.y.mul(0.5387)),
  ), 0).div(EXPOSURE);
});

/** Is there a film behind the camera? The studio has none, and no air either. */
const filmed = (builder) => Boolean(builder.fogNode ?? builder.scene?.fogNode);

const eye = /*@__PURE__*/ normalize(cameraPosition.sub(positionWorld));
/** The lamp of the character: soft, from a little above the camera. */
const lamp = () => LAMP.mul(saturate(dot(normalWorld, normalize(eye.add(vec3(0, 0.7, 0)))).mul(0.7).add(0.3)));

/**
 * Cloth. It swallows light and sends it back to all sides, without any mirror, and fine hairs on it catch what comes from
 * the side. `open`: how much sky a spot sees. `hairy`: how many hairs. `vivid`: how much stronger its color is in the evening, where
 * pale blue beside all the pink would look gray. `deep`: how much darker it gets where it turns away, as all loose knit does.
 * `even`: a color that is held on to in the evening, and how much (w). In the shade all light comes from the sky, and the folds of
 * the jeans would look like craters.
 */
class Cloth extends THREE.LightingModel {
  constructor(open, { hairy = float(1), vivid = float(0), deep = float(0), even = vec4(0) }) {
    super();
    Object.assign(this, { open, hairy, vivid, deep, even });
  }

  start(builder) {
    this.film = filmed(builder);
    this.light = vec3(0).toVar('clothLight'); // what a white sheet of paper would send back
    super.start(builder);
  }

  direct({ lightDirection, lightColor }) {
    const on = saturate(normalView.dot(lightDirection).add(0.14).div(1.14));
    this.light.addAssign((this.film ? calmed(lightColor, SUNNY) : lightColor).mul(on).mul(mix(0.55, 1, this.open)).div(Math.PI));
  }

  indirect({ context: { irradiance } }) {
    const c = this.film ? calmed(irradiance).div(Math.PI).add(lamp()) : irradiance.div(Math.PI);
    this.light.addAssign(c.mul(mix(this.film ? this.even.w.mul(0.8).add(0.42) : 0.42, 1, this.open)));
  }

  finish({ context: { outgoingLight } }) {
    // What lies in the sun is held back a little, or white would be a hole in the picture.
    if (this.film) diffuseColor.rgb.assign(mix(diffuseColor.rgb, this.even.rgb, this.even.w));
    if (this.film) this.light.assign(this.light.div(dot(this.light, brightness).mul(0.24).add(0.88)));
    // Light comes from above more than from below, a little more so than a light meter would find: that is what shows a fold.
    this.light.mulAssign(normalWorld.y.mul(0.24).add(1));
    const aside = saturate(normalWorld.dot(eye)).oneMinus().toVar();
    const c = diffuseColor.rgb.add(mix(diffuseColor.rgb, vec3(0.6), 0.10).mul(aside.mul(aside).mul(aside)).mul(this.hairy)).mul(this.light).mul(aside.mul(aside).mul(this.deep).oneMinus()).toVar();
    if (this.film) {
      // Against the sun there is a thin warm line along the edge.
      const facing = normalWorld.dot(eye).toVar();
      const line = pow(aside, 3.2).mul(smoothstep(-0.10, 0.05, facing)).div(fwidth(facing).mul(3).add(1)).mul(smoothstep(-0.6, 0.1, normalWorld.y)).mul(smoothstep(-0.35, 0.3, normalWorld.dot(TOWARD))).mul(smoothstep(0.1, 0.9, eye.dot(TOWARD).negate()));
      c.addAssign(vec3(1, 0.66, 0.44).mul(line).mul(this.open).mul(0.5).mul(mix(diffuseColor.rgb, vec3(1), 0.35)));
      outgoingLight.assign(unfilm(max(mix(vec3(dot(c, brightness)), c, this.vivid.add(1)), 0).min(1.05)));
    } else outgoingLight.assign(c);
  }
}

/** `open` and the rest see above. */
export function asCloth(material, open, more = {}) {
  material.setupLightingModel = () => new Cloth(open, more);
  return material;
}

/** The same lamp, the same calm light and the same film for something that shines: helmet, gloves, boots, skis. Call it last. */
export function onFilm(material) {
  const setup = material.setupLightingModel;
  material.setupLightingModel = function (builder) {
    const model = setup.call(this, builder);
    if (!filmed(builder)) return model;
    const { direct, indirect, finish } = model;
    model.direct = function (light, b) {
      direct.call(this, { ...light, lightColor: calmed(light.lightColor, SUNNY) }, b);
    };
    model.indirect = function (b) {
      const { irradiance, radiance } = b.context;
      irradiance.assign(calmed(irradiance).add(lamp().mul(Math.PI)));
      radiance.assign(calmed(radiance));
      indirect.call(this, b);
    };
    model.finish = function (b) {
      finish.call(this, b);
      const { outgoingLight } = b.context;
      outgoingLight.assign(unfilm(outgoingLight.min(1.4)));
    };
    return model;
  };
  return material;
}
