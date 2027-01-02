// The dive through the nerve fibers (src/view/flow/fibers.js, art/fibers.py): threads that run as in a real head, a flight without a
// jolt, and no more than it may cost.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { list, loosen } from '../src/view/real/loose.js';
import { LONG, makeFibers, SHORT } from '../src/view/flow/fibers.js';

const file = new URL('../public/real/fibers.json', import.meta.url);
const made = await loosen(JSON.parse(readFileSync(file)));
const { threads: many, points, long, steps, bundles } = made.extra;
const place = list(made.place, Uint16Array);
const late = list(made.late, Uint16Array);
const kind = list(made.kind, Uint8Array);
const spot = (i, j) => [0, 1, 2].map((k) => (place[(i * points + j) * 3 + k] / steps) * made.size + made.low[k]);
const when = (i, j) => (late[i * points + j] / steps) * long;
const all = Array.from({ length: many }, (_, i) => i);
const of = (name) => all.filter((i) => kind[i * 4] === bundles.indexOf(name));

/** The dive with nobody who draws. */
function dive() {
  const nobody = { render() {}, getRenderTarget: () => null, setRenderTarget() {}, getClearColor() {}, setClearColor() {}, getClearAlpha: () => 1 };
  return makeFibers({ renderer: nobody, fan: new THREE.Texture(), room: { target: new THREE.RenderTarget(8, 8) } });
}

test('every thread grows outward from one place, and the first ones from the stem', () => {
  assert.equal(place.length, many * points * 3);
  for (const i of all) {
    const w = Array.from({ length: points }, (_, j) => when(i, j));
    const first = w.indexOf(Math.min(...w));
    for (let j = 1; j < points; j++) assert.ok(j <= first ? w[j] <= w[j - 1] + 1e-3 : w[j] >= w[j - 1] - 1e-3, `thread ${i} at ${j}`);
  }
  for (const i of of('crown')) {
    assert.ok(when(i, 0) < 0.15 && spot(i, 0)[1] < -0.9, 'it begins at the lower end of the stem');
    assert.ok(spot(i, points - 1)[1] > spot(i, 0)[1] + 0.4, 'and rises');
  }
});

test('the bridge joins both halves, the long ones stay on their side, and both sides have as many', () => {
  for (const i of of('bridge')) assert.ok(spot(i, 0)[0] * spot(i, points - 1)[0] < 0);
  for (const name of ['over', 'bow', 'low', 'whole', 'hook', 'belt']) {
    const x = of(name).map((i) => spot(i, 0)[0]);
    of(name).forEach((i, n) => assert.ok(spot(i, points - 1)[0] * x[n] > 0, name));
    const left = x.filter((v) => v > 0).length / x.length;
    assert.ok(left > 0.4 && left < 0.6, `${name}: ${left}`);
  }
});

test('the first quarter, which also glows, is a fair sample', () => {
  const quarter = Math.round(many / 4);
  for (const name of bundles.filter((n) => of(n).length > 100)) {
    const share = of(name).filter((i) => i < quarter).length / of(name).length;
    assert.ok(share > 0.15 && share < 0.35, `${name}: ${share}`);
  }
});

test('in through the crown and out through the eye without a jolt', () => {
  for (const [shots, end] of [[LONG, 2.4], [SHORT, 1.15]]) {
    assert.equal(shots.end, end);
    const times = [shots.iris, shots.dive, shots.bend, shots.eye, shots.out, shots.end, shots.free];
    assert.deepEqual(times, [...times].sort((a, b) => a - b));
    for (const calm of [false, true]) {
      const d = dive();
      d.calm = calm;
      assert.equal(d.into, 'crown');
      let was = null;
      let before = 0;
      const look = new THREE.Vector3();
      const then = new THREE.Vector3();
      for (let t = shots.iris - 0.06; t < end; t += 1 / 240) {
        d.draw(t, shots, 0, 9, 1.6);
        d.camera.getWorldDirection(look);
        const at = d.camera.position.clone();
        assert.ok(Number.isFinite(at.x + at.y + at.z));
        if (was) {
          const step = at.distanceTo(was);
          assert.ok(step < 0.17, `at ${t.toFixed(3)} the camera jumps ${step}`);
          assert.ok(Math.abs(step - before) < 0.02, `at ${t.toFixed(3)} from ${before} to ${step}`);
          assert.ok(look.angleTo(then) < 0.12, `at ${t.toFixed(3)} it turns ${look.angleTo(then)}`);
          before = step;
        }
        was = at;
        then.copy(look);
      }
      assert.ok(look.z < -0.999, 'it ends looking straight into the eye');
    }
  }
  const d = dive();
  assert.ok(!d.hides(LONG.iris, LONG) && d.hides(LONG.bend, LONG) && d.hides(LONG.out, LONG) && !d.hides(LONG.out + 0.01, LONG));
});

test('no more than a dive may cost: 150,000 triangles, 1.5 MB to download', () => {
  const triangles = (points - 1) * 2 * (many + Math.round(many / 4)) + 1;
  assert.ok(triangles <= 150000, `${triangles} triangles`);
  assert.ok(statSync(file).size < 1.5e6);
});

test('whoever scanned the brain is named', () => {
  assert.match(readFileSync(new URL('../art/SOURCES.md', import.meta.url), 'utf8'), /nerve fibers[^]*BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4\.0 International/i);
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /brain in the dives: BodyParts3D, © The Database Center for Life Science, CC BY 4\.0/);
});
