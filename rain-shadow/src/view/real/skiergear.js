// Everything on the skier that isn't cloth, as on the owner's sheet: helmet, goggles, knitted mask, chain, gloves, boots,
// bindings and two skis, and poles for whoever wants them. One mesh on the bones of the pose and one material. It is made by
// art/skier_gear_make.py: a net (skier_hard.json) and two pictures (skier_shape.webp, skier_paint.webp).

import * as THREE from 'three/webgpu';
import {
  Fn, attribute, cameraPosition, dot, int, luminance, min, mix, normalMap, normalWorld, normalize, positionWorld, pow, saturate, smoothstep, sqrt, step, texture, uniform, uv, varying, vec2, vec3,
} from 'three/tsl';
import { BONE, BONES } from '../body/skeleton.js';
import { TOWARD, skyFrom } from '../spray/light.js';
import { json, picture } from './files.js';
import { list } from './loose.js';
import { loadSheet } from './skier.js';
import { HANDS } from './skierbends.js';
import { grains } from './skiergrain.js';
import { onFilm } from './skierlight.js';
import { SNOW, covered } from './skierlook.js';

const HEAD = BONE.head * 16;
const ahead = uniform(new THREE.Vector3(0, 0, -1)); // where the head points
const aside = uniform(new THREE.Vector3(1, 0, 0)); // and where its right ear is

/** Fetched once, behind the opening photo. */
export async function loadGear() {
  const [net, shape, paint] = await Promise.all([json('skier_hard'), loadSheet('skier_shape', 2, 2), picture('skier_paint', { repeat: false })]);
  return { net, shape: shape[0], paint };
}

/**
 * Where on its picture you see into the mirror. The mountains are far away, so they move over the glass when you walk round
 * the skier, but only a little: a goggle is bent so much that it always holds half the sky.
 */
const shifted = (at, glass) => {
  const look = normalize(positionWorld.sub(cameraPosition));
  const off = look.sub(normalWorld.mul(dot(look, normalWorld))).toVar(); // how you look past the glass
  return at.add(vec2(dot(off, aside), off.y.mul(0.5)).mul(-0.012).mul(glass));
};

/** Behind the camera of the game there is a film, see skierlight.js. In the white studio of tools/sheet.mjs there is none. */
const filmed = (builder) => Boolean(builder.fogNode ?? builder.scene?.fogNode);
const usual = /*@__PURE__*/ luminance(skyFrom(vec3(0, 1, 0))); // how bright the sky is everywhere

/**
 * What these things do with light beyond the usual. Lacquer: a broad soft light where the brightest part of the sky shines in
 * it, in its own color (`tint`, `much`). Polished silver does the same. `shiny`: the most that any spot mirrors of the sun, or there would be bright dots.
 * `mirror`: what you see in the goggles. `color`, `open`: for the thin warm line along the edge when you look toward the sun.
 */
function shining(material, { much, tint, shiny, mirror, color, open }) {
  const setup = material.setupLightingModel;
  material.setupLightingModel = function (builder) {
    const model = setup.call(this, builder);
    const { direct, indirect, finish } = model;
    model.direct = function (light, b) {
      const { directSpecular } = light.reflectedLight;
      const before = directSpecular.toVar();
      direct.call(this, light, b);
      directSpecular.assign(before.add(min(directSpecular.sub(before), vec3(shiny))));
    };
    model.indirect = function (b) {
      indirect.call(this, b);
      const { radiance, reflectedLight } = b.context;
      reflectedLight.indirectSpecular.addAssign(smoothstep(usual.mul(1.42), usual.mul(2.1), luminance(radiance)).mul(tint).mul(much).mul(usual).mul(1.8));
    };
    model.finish = function (b) {
      finish.call(this, b);
      const { outgoingLight } = b.context;
      outgoingLight.addAssign(mirror);
      if (!filmed(b)) return;
      // Skis lie flat in the shade of the evening, and there the film swallows a deep blue. It gets a little more light.
      const blue = saturate(color.b.sub(color.r).div(color.b.add(0.02)));
      outgoingLight.mulAssign(blue.mul(saturate(normalWorld.y)).mul(0.75).add(1));
      const eye = normalize(cameraPosition.sub(positionWorld)).toVar();
      const aside = saturate(normalWorld.dot(eye)).oneMinus();
      const line = pow(aside, 3.2).mul(smoothstep(-0.6, 0.1, normalWorld.y)).mul(smoothstep(-0.35, 0.3, normalWorld.dot(TOWARD))).mul(smoothstep(0.1, 0.9, eye.dot(TOWARD).negate()));
      outgoingLight.addAssign(vec3(1, 0.66, 0.44).mul(line).mul(open).mul(0.5).mul(mix(color, vec3(1), 0.35)));
    };
    return model;
  };
}

export function makeGear({ net: g, shape, paint }, { snow }) {
  const geometry = new THREE.BufferGeometry();
  const q = list(g.place, Uint16Array);
  const place = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) place[i] = (q[i] * g.size) / 65535 + g.low[i % 3];
  const often = Float32Array.from(list(g.often, Uint16Array), (v) => v / 512);
  geometry.setAttribute('position', new THREE.BufferAttribute(place, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(list(g.normal, Int8Array), 4, true));
  geometry.setAttribute('uv', new THREE.BufferAttribute(list(g.uv, Uint16Array), 2, true));
  geometry.setAttribute('often', new THREE.BufferAttribute(often, 2)); // where a spot lies on its small pattern
  geometry.setAttribute('grain', new THREE.BufferAttribute(list(g.grain, Uint8Array), 4, true)); // which pattern, how strong, and whether it sees the whole sky
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(list(g.hold, Uint8Array), 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(list(g.share, Uint8Array), 4, true));
  geometry.setIndex(new THREE.BufferAttribute(list(g.index, Uint16Array), 1));
  geometry.setDrawRange(0, g.bare * 3);

  const material = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide });
  const at = uv();
  const [x0, y0, x1, y1] = g.glass;
  const glass = step(x0, at.x).mul(step(at.x, x1)).mul(step(y0, at.y)).mul(step(at.y, y1)).toVar('glass');
  const a = texture(shape, at).toVar('gearShape'); // tilt, rough, metal
  const b = texture(paint, shifted(at, glass)).toVar('gearPaint'); // color, and how much sky it sees
  const kind = varying(attribute('grain', 'vec4'), 'gearGrain');
  const small = texture(grains(), varying(attribute('often', 'vec2'), 'gearOften')).depth(int(kind.x.mul(255).add(0.5))).toVar('gearSmall');
  const strong = kind.y.mul(2.55).toVar('gearStrong');
  const open = mix(b.w, 1, step(0.002, kind.z)).toVar('gearOpen');
  const lump = (often) => texture(grains(), at.mul(often)).depth(int(0)).w;
  const lumps = lump(9).mul(0.45).add(lump(vec2(3.1, 2.7)).mul(0.45));
  const snowy = covered(lumps, snow.x.max(snow.y).mul(0.9)).mul(a.w.mul(0.8).oneMinus()).mul(glass.oneMinus()).toVar('gearSnow');
  const look = b.rgb.mul(mix(1, small.z, strong)).toVar('gearColor');
  material.colorNode = mix(mix(look, vec3(0.002, 0.005, 0.02), glass), SNOW, snowy);
  material.normalNode = Fn(() => {
    const t = a.xy.mul(2).sub(1).add(small.xy.mul(2).sub(1).mul(strong)).mul(0.98).toVar();
    return normalMap(vec3(t, sqrt(saturate(dot(t, t).oneMinus()).max(0.02))).mul(0.5).add(0.5));
  })();
  material.roughnessNode = mix(a.z, 0.95, snowy).max(0.05);
  material.metalnessNode = a.w.mul(snowy.oneMinus()).mul(glass.oneMinus());
  material.aoNode = open;
  // Everything mirrors a little of the sky, and that little is enough to make a deep blue gray. So it mirrors only where you look
  // along it, and where the sky is really bright (see polished).
  const turned = normalWorld.dot(normalize(cameraPosition.sub(positionWorld))).abs().oneMinus().toVar('gearTurned');
  material.specularIntensityNode = mix(0.10, 0.6, turned.mul(turned).mul(turned).mul(smoothstep(0.5, 0.15, a.z)));
  shining(material, {
    much: mix(smoothstep(0.20, 0.13, a.z).mul(saturate(luminance(look).mul(3)).oneMinus()), 1, a.w).mul(snowy.oneMinus()).mul(glass.oneMinus()),
    tint: mix(look.mul(0.8).add(0.1), look.mul(0.5), a.w), // silver shines much brighter there
    shiny: a.w.mul(1.1).add(0.28),
    // A bright range of mountains. It always shines a little more than the evening around it.
    mirror: b.rgb.mul(usual.mul(0.5).add(0.74)).mul(glass),
    color: look,
    open,
  });
  onFilm(material);

  // The pose hands over finished matrices, so the bones here are only the shelf three.js reads from.
  const bones = Array.from({ length: BONES.length + HANDS }, () => new THREE.Bone());
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'gear';
  mesh.bindMode = THREE.DetachedBindMode;
  mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false; // you are always in the picture

  return {
    mesh,
    /** The poles are the last triangles of the mesh, so without them it just ends earlier. */
    poles(on) { geometry.setDrawRange(0, on ? Infinity : g.bare * 3); },
    update(m) {
      ahead.value.set(-m[HEAD + 8], -m[HEAD + 9], -m[HEAD + 10]).normalize();
      aside.value.set(m[HEAD], m[HEAD + 1], m[HEAD + 2]).normalize();
      for (let i = 0; i < bones.length; i++) {
        const to = bones[i].matrixWorld.elements;
        for (let j = 0, o = i * 16; j < 16; j++, o++) to[j] = m[o];
      }
    },
  };
}
