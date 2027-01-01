// The sides of Pour's kicker as they were cut, and the loose snow at their foot. Blender made the net (art/snow_lumps.py)
// and the picture of every stroke of the shovel (art/snow_kicker.py). It stands a finger in front of the even walls that
// nets.js draws, so nothing has to be left out there.

import * as THREE from 'three/webgpu';
import { vec3, vec4 } from 'three/tsl';
import { KIND } from '../tones.js';
import { model } from './files.js';
import { snowLook, wallLook } from './snow.js';

export async function loadKicker(group) {
  const { parts } = await model('snow_kicker');
  const looks = {
    wall: wallLook,
    slope: () => snowLook(vec4(0, 0, 0, KIND.hard / 127), vec3(1), vec4(0, 0, 0, 0.01)), // all of it is loose
  };
  for (const { material, geometry } of parts) {
    const mesh = new THREE.Mesh(geometry, looks[material]());
    mesh.name = `kicker ${material}`;
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.renderOrder = -2;
    group.add(mesh);
  }
}
