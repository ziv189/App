// "Snow you throw yourself can hit the lens, and it slides off within a second" (p.14). A few crystals after a landing in
// deep snow, far too close to be sharp: small soft lights that melt, run down a little and are gone. Rare.

import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraWorldMatrix, float, mix, positionGeometry, smoothstep, sin, step, uniform, varyingProperty, vec2, vec3 } from 'three/tsl';
import { lobe, skyFrom, SUNLIT, TOWARD } from '../spray/light.js';
import { reaches } from './light.js';

const MANY = 6;
const AWAY = 0.14; // meters in front of the camera
const POWDER = 2; // the number of untouched snow (sim/numbers.js)

export function makeLens(scene, random) {
  const clock = uniform(0);
  const data = new Float32Array(MANY * 8); // where in the picture (-1 to 1), when, how long. Size, how far it runs, its own number
  const buffer = new THREE.InstancedInterleavedBuffer(data, 8, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('hit', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
  g.setAttribute('kind', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
  g.instanceCount = MANY;
  const mesh = new THREE.Mesh(g, look(clock));
  mesh.name = 'on the lens';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 30;
  mesh.visible = false;
  scene.add(mesh);
  let due = 0;
  let next = 0;
  let over = 0;

  return {
    tell(type, a) {
      if (type === 'land') due = Math.max(due, a);
    },

    update(s, dt) {
      clock.value += dt;
      if (due > 0.5 && s.surface === POWDER && random() < 0.75) {
        for (let n = 1 + Math.floor(random() * Math.min(4, 1 + due)); n > 0; n--) {
          const o = next * 8;
          next = (next + 1) % MANY;
          // Anywhere but on top of the skier, who is in the middle.
          const side = random() < 0.5 ? -1 : 1;
          data[o] = side * (0.3 + 0.65 * random());
          data[o + 1] = random() * 1.7 - 0.8;
          data[o + 2] = clock.value + random() * 0.18;
          data[o + 3] = 0.55 + 0.45 * random();
          data[o + 4] = 0.012 + 0.022 * random() * random();
          data[o + 5] = 0.05 + 0.25 * random();
          data[o + 6] = random();
          over = Math.max(over, data[o + 2] + data[o + 3]);
        }
        buffer.needsUpdate = true;
      }
      due = 0;
      mesh.visible = clock.value < over;
    },

    clear() {
      data.fill(0);
      buffer.needsUpdate = true;
      clock.value = over = due = 0;
    },
  };
}

function look(clock) {
  const vAt = varyingProperty('vec2', 'vAt');
  const vPart = varyingProperty('vec2', 'vPart'); // how much of its time is over, and its own number
  const vSky = varyingProperty('vec3', 'vSky'); // what is above the middle of the picture
  const vSnow = varyingProperty('vec3', 'vSnow'); // and what is below it
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false });
  m.positionNode = Fn(() => {
    const hit = attribute('hit', 'vec4');
    const kind = attribute('kind', 'vec4');
    const part = clock.sub(hit.z).div(hit.w.max(0.01)).toVar();
    const alive = step(0, part).mul(step(part, 1)).mul(step(0.001, hit.w));
    const right = cameraWorldMatrix.element(0).xyz;
    const up = cameraWorldMatrix.element(1).xyz;
    const ahead = cameraWorldMatrix.element(2).xyz.negate();
    const half = vec2(float(1).div(cameraProjectionMatrix.element(0).x), float(1).div(cameraProjectionMatrix.element(1).y)); // of the picture, one meter away
    const melts = part.mul(part);
    const at = vec2(hit.x.mul(half.x), hit.y.mul(half.y).sub(melts.mul(kind.y).mul(half.y)));
    const size = kind.x.mul(part.mul(-0.45).add(1)).mul(half.y).mul(2);
    const o = at.add(positionGeometry.xy.mul(vec2(size, size.mul(melts.mul(0.8).add(1)))));
    const way = ahead.add(right.mul(at.x)).add(up.mul(at.y)).normalize();
    vAt.assign(positionGeometry.xy);
    vPart.assign(vec2(part, kind.z));
    const sun = SUNLIT.mul(reaches(cameraPosition).x).toVar();
    const glow = sun.mul(lobe(way.dot(TOWARD), 0.6)).toVar();
    vSky.assign(skyFrom(way.add(vec3(0, 0.25, 0)).normalize()).mul(1.15).add(glow));
    vSnow.assign(skyFrom(vec3(0, 1, 0)).add(sun.mul(0.16)).add(glow.mul(0.3)));
    return mix(cameraPosition, cameraPosition.add(ahead.add(right.mul(o.x)).add(up.mul(o.y)).mul(AWAY)), alive);
  })();
  // Half molten, and a little out of round. A drop shows the world upside down: the snow above, the sky below. Far too close
  // to be sharp.
  const bent = vAt.add(sin(vAt.yx.mul(4).add(vPart.y.mul(50))).mul(0.16)).toVar();
  const r = bent.length().toVar();
  m.colorNode = mix(vSky, vSnow, smoothstep(-0.55, 0.6, vAt.y)).mul(smoothstep(1, 0.7, r).mul(0.2).add(0.8));
  m.opacityNode = smoothstep(0.98, 0.6, r).mul(smoothstep(1, 0.4, vPart.x)).mul(0.7);
  return m;
}
