// The skier you look at the whole time: a very wide blue hockey jersey over a white hoodie, jeans twice as wide as the legs in
// them, a silver chain, a white helmet, and a balaclava, so no face. "The skier looks like a mannequin. Cover the face, keep the
// clothes loose and the arms busy." (p.75) The same clothes everywhere, on snow and on sand.
//
// How it moves is in body/pose.js. What it looks like was made in Blender (art/skier.py): the clothes are in
// real/skiercloth.js, everything hard is one mesh on the same bones. This file puts the two on the screen.

import * as THREE from 'three/webgpu';
import { makeEcho } from './flow/echo.js';
import { makePose } from './body/pose.js';
import { BONES } from './body/skeleton.js';
import { loadSheet, loadSkier } from './real/skier.js';
import { HANDS, bends, fists } from './real/skierbends.js';
import { makeCloth } from './real/skiercloth.js';
import { loadGear, makeGear } from './real/skiergear.js';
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
  const all = new Float64Array((BONES.length + HANDS) * 16); // the bones of the pose, and those of the gloves
  let cloth = null;
  let gear = null;
  let echo = null; // you, as you were a moment ago: only in flow
  let poles = false;

  return {
    group,
    pose,
    snow,
    all,
    get cloth() { return cloth; },
    get echo() { return echo; },

    /** What was made in Blender. Fetched once, behind the opening photo. */
    async load() {
      const [made, folds, sewn, worn, weave, hard] = await Promise.all([
        loadSkier(), loadSheet('skier_folds', 4, 3), loadSheet('skier_sewn', 2, 2), loadSheet('skier_worn', 2, 2), loadSheet('skier_weave', 4, 1), loadGear(),
      ]);
      gear = makeGear(hard, { snow: snow.on });
      gear.poles(poles);
      group.add(gear.mesh);
      cloth = makeCloth(made.cloth, pose.bones);
      const look = clothLook(cloth, { folds, sewn: sewn[0], worn: worn[0], weave: weave[0] }, snow.on);
      const clothes = new THREE.Mesh(cloth.geometry, look.material);
      clothes.name = 'clothes';
      clothes.castShadow = clothes.receiveShadow = true;
      clothes.frustumCulled = false;
      group.add(clothes);
      echo = makeEcho(scene, renderer, { cloth: cloth.geometry, gear: gear.mesh.geometry, hang: made.cloth.place, places: cloth.places, sewn: sewn[0], worn: worn[0], paint: hard.paint, bones: all.length / 16 });
    },

    /** Skiers like this one have no poles. Whoever misses them gets them back. */
    setPoles(on) {
      poles = pose.m.poles = on;
      gear?.poles(on);
    },

    update(shot, dt) {
      pose.update(shot, dt);
      group.position.set(pose.origin.x, pose.origin.y - sink(shot, dt), pose.origin.z);
      const from = pose.bones;
      if (cloth) {
        all.set(from);
        fists(from, all, from.length, pose.hands.holding, poles, dt);
        gear.update(all);
        bends(from, cloth.limbs, cloth.trunk);
        snow.update(shot, dt);
        cloth.update(shot, dt);
        renderer.compute(cloth.steps);
      }
    },
  };
}
