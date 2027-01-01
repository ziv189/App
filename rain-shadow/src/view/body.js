// The skier you look at the whole time: a normal body in loose clothes (p.24), black on snow and
// white on sand. "The skier looks like a mannequin. Cover the face, keep the clothes loose and the
// arms busy." (p.75)
//
// How it moves is in body/pose.js. What it looks like was made in Blender (art/skier.py): the clothes are in
// real/skiercloth.js, everything hard is one mesh on the same bones. This file puts the two on the screen.

import * as THREE from 'three/webgpu';
import { makePose } from './body/pose.js';
import { BONES } from './body/skeleton.js';
import { picture } from './real/files.js';
import { loadSheet, loadSkier } from './real/skier.js';
import { bends, fists } from './real/skierbends.js';
import { makeCloth } from './real/skiercloth.js';
import { makeGear } from './real/skiergear.js';
import { clothLook } from './real/skierlook.js';
import { makeSnow } from './real/skiersnow.js';
import { makeSink } from './real/snowdepth.js';

/** `renderer` is needed for what the graphics chip works out before it draws. */
export function makeBody(scene, renderer) {
  const group = new THREE.Group();
  scene.add(group);

  const pose = makePose();
  const sink = makeSink(); // how deep the skis lie in loose snow
  const snow = makeSnow();
  const all = new Float64Array((BONES.length + 2) * 16); // the bones of the pose, and two for the fists
  let cloth = null;
  let gear = null;
  let look = null;
  let outfit = 0; // black, 0, to white, 1

  /** Both outfits are always there, so changing clothes never makes the graphics chip prepare anything new (p.22). */
  function dress() {
    look.white.value = gear.outfit.value = outfit;
    cloth.hood(outfit > 0.5);
  }

  return {
    group,
    pose,
    snow,
    get cloth() { return cloth; },

    /** What was made in Blender. Fetched once, behind the opening photo. */
    async load() {
      const [made, folds, sewn, sheets, black, white] = await Promise.all([
        loadSkier(), loadSheet('skier_folds', 4, 3), loadSheet('skier_sewn', 2, 2), loadSheet('skier_gear', 2, 3), picture('skier_black', { repeat: false }), picture('skier_white', { repeat: false }),
      ]);
      gear = makeGear(made.gear, { black, white, sheets, snow: snow.on });
      group.add(gear.mesh);
      cloth = makeCloth(made.cloth, pose.bones);
      look = clothLook(cloth, folds, sewn[0], snow.on);
      dress();
      const clothes = new THREE.Mesh(cloth.geometry, look.material);
      clothes.name = 'clothes';
      clothes.castShadow = clothes.receiveShadow = true;
      clothes.frustumCulled = false;
      group.add(clothes);
    },

    /** Black, 0, to white, 1. In between one changes into the other. */
    setOutfit(k) {
      outfit = k;
      if (look) dress();
    },

    update(shot, dt) {
      pose.update(shot, dt);
      group.position.set(pose.origin.x, pose.origin.y - sink(shot, dt), pose.origin.z);
      const from = pose.bones;
      if (cloth) {
        all.set(from);
        fists(from, all, from.length);
        gear.update(all);
        bends(from, cloth.limbs, cloth.trunk);
        snow.update(shot, dt);
        cloth.update(shot, dt);
        renderer.compute(cloth.steps);
      }
    },
  };
}
