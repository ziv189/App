// The light of Pour and the camera that films it: what the eye does, and what the shutter sees.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { makeEye } from '../src/view/real/eye.js';
import { EXPOSURE, NEAR, SHEET, TO_SUN, WIDE } from '../src/view/real/light.js';
import { makeShutter } from '../src/view/real/shutter.js';

describe('Light', () => {
  it('the game looks for the baked light where Blender put it', () => {
    const py = readFileSync(new URL('../art/light.py', import.meta.url), 'utf8');
    for (const [name, m] of Object.entries({ near: NEAR, wide: WIDE })) {
      assert.ok(py.includes(`'${name}': (${m.x0}, ${m.z0}, ${m.long}, ${m.wide}, ${m.px})`), name);
      assert.ok(py.includes(`'${name}': (${m.at.join(', ')})`), `${name} in the picture`);
    }
    assert.ok(py.includes(`SHEET, SPOT = (${SHEET.wide}, ${SHEET.high})`));
    const azimuth = ((Math.atan2(TO_SUN.x, -TO_SUN.z) * 180) / Math.PI + 360) % 360;
    assert.ok(Math.abs(azimuth - 254) < 0.05 && Math.abs((Math.asin(TO_SUN.y) * 180) / Math.PI - 1.9) < 0.05);
  });

  it('the eye gets used to the shade within half a second, by two thirds of a stop', () => {
    const light = new Uint8Array((WIDE.long / 4) * (WIDE.wide / 4)).fill(255);
    const exposure = { value: EXPOSURE };
    const eye = makeEye(light, exposure);
    const at = { x: -200, y: 0, z: 0 };
    eye.adapt(at, 1, 0);
    const sunny = exposure.value;
    light.fill(0);
    for (let t = 0; t < 0.5; t += 1 / 60) eye.adapt(at, 0, 1 / 60);
    const after = Math.log2(exposure.value / sunny);
    for (let t = 0; t < 3; t += 1 / 60) eye.adapt(at, 0, 1 / 60);
    const end = Math.log2(exposure.value / sunny);
    assert.ok(Math.abs(end - 2 / 3) < 0.001, `${end} stops`);
    assert.ok(after > 0.95 * end, `after half a second ${after} stops`);
  });

  it('the shutter knows where everything was a moment ago', () => {
    const camera = new PerspectiveCamera(74, 1.6, 0.08, 12000);
    const shutter = makeShutter();
    const dt = 1 / 60;
    const pose = (k) => {
      camera.position.set(-200 - 17 * dt * k, -50 - 4 * dt * k, 3 + 2 * dt * k);
      camera.rotation.set(-0.1 + 0.01 * k, 1.5 + 0.02 * k, 0.15 * k * 0.1);
      camera.updateMatrixWorld();
    };
    const spot = (p) => new Vector3().copy(p).project(camera);
    for (const p of [new Vector3(-212, -56, 6), new Vector3(-207, -53.5, 0), new Vector3(-900, -60, 200)]) {
      pose(0);
      shutter.roll(camera, dt);
      const before = spot(p);
      pose(1);
      shutter.roll(camera, dt);
      const now = spot(p);
      const deep = -new Vector3().copy(p).applyMatrix4(camera.matrixWorldInverse).z;
      const was = new Vector3(now.x, now.y, 1).applyMatrix3(shutter.turned).addScaledVector(shutter.gone, 1 / deep);
      assert.ok(Math.abs(was.x / was.z - before.x) < 1e-3 && Math.abs(was.y / was.z - before.y) < 1e-3, `${was.x / was.z} ${was.y / was.z}, it was ${before.x} ${before.y}`);
      assert.equal(shutter.open, 1 / 75 / dt);
    }
    camera.position.x += 300; // the map has put you somewhere else
    camera.updateMatrixWorld();
    shutter.still(camera);
    assert.equal(shutter.open, 0);
  });
});
