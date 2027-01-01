// Snow that sticks to the skier: to the legs in deep powder, to everything that touched the ground in a fall, and off again
// over half a minute. Four numbers from 0 to 1: legs, arms with gloves, front and back.

import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';

const AWAY = 10; // seconds until about a third is left, so after half a minute it is gone
const FALLEN = 2;
const NEAR = 30; // meters: a cut no longer than this is somebody getting up
/** How easily snow comes flying, by the number of the surface (sim/numbers.js): groomed, salted, powder, hard, slab. */
const SOFT = { 0: 0.45, 1: 0.35, 2: 1, 5: 0.25, 6: 0.7 };

const more = (now, to, rate, dt) => (to > now ? now + (to - now) * (1 - Math.exp(-rate * dt)) : now);

export function makeSnow() {
  const on = uniform(new THREE.Vector4(0, 0, 0, 0)); // left alone, three.js would start the last one at 1
  let cuts = -1;
  let x = 0; // where the skier was
  let z = 0;
  return {
    on,
    /** `shot` is the skier at this moment, see sim/shot.js. */
    update(shot, dt) {
      const s = on.value;
      // Back at the marker you are clean. But whoever gets up where they fell still has all of it on. Sand doesn't stick.
      const far = Math.hypot(shot.p.x - x, shot.p.z - z) > NEAR;
      if ((shot.cuts !== cuts && far) || shot.sand) s.set(0, 0, 0, 0);
      cuts = shot.cuts;
      ({ x, z } = shot.p);
      if (shot.sand) return;
      const fast = Math.min(1, shot.speed / 12);
      const left = Math.exp((-dt / AWAY) * (1 + fast * 0.5)); // wind and shaking help
      s.multiplyScalar(left);
      if (shot.mode === FALLEN) {
        const roll = 2.2 * Math.min(1, 0.25 + shot.speed / 6);
        s.set(more(s.x, 0.75, roll, dt), more(s.y, 0.8, roll, dt), more(s.z, 0.62, roll, dt), more(s.w, 0.5, roll, dt));
      } else if (shot.mode === 0) {
        // In deep snow it comes up to the knees by itself, on a groomed run only when the skis go sideways.
        const soft = SOFT[shot.surface] ?? 0;
        const aside = Math.min(1, Math.max(Math.abs(shot.slipL), Math.abs(shot.slipR)) / 4);
        const thrown = fast * soft * (shot.surface === 2 ? 0.5 + 0.5 * aside : aside);
        s.x = more(s.x, 0.8 * thrown, 0.6, dt);
        s.z = more(s.z, 0.45 * Math.max(0, thrown - 0.4), 0.4, dt);
        const hand = Math.max(shot.dragL, shot.dragR); // a glove that trails in the snow
        s.y = more(s.y, 0.45 * Math.min(1, hand), 1.5, dt);
      }
    },
  };
}
