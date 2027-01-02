// The dive "Blood" (art/blood_vessel.py, art/blood_lungs.py): what the drawing counts on, that nobody gets lost in the stream, and that
// it stays small enough.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { loosen } from '../src/view/real/loose.js';
import { makeAirways } from '../src/view/flow/airways.js';
import { LONG, SHORT } from '../src/view/flow/blood.js';
import { makeMood, makeStream } from '../src/view/flow/stream.js';
import * as eye from '../src/view/flow/when.js';

const file = (name) => new URL(`../public/real/${name}`, import.meta.url);
const read = (name) => loosen(JSON.parse(readFileSync(file(`${name}.json`))));
const vessel = await read('blood');
const lungs = await read('blood_lungs');
const stream = makeStream(vessel, new THREE.Texture(), makeMood());
const airways = makeAirways(lungs);

test('it begins, opens and ends when the first dive does, and the heart is heard in between', () => {
  for (const [mine, his] of [[LONG, eye.LONG], [SHORT, eye.SHORT]]) {
    for (const k of ['iris', 'out', 'end', 'free']) assert.equal(mine[k], his[k], k);
    assert.ok(mine.iris <= mine.artery && mine.artery < mine.lungs && mine.lungs < mine.out);
    assert.ok(mine.beats.every((b, i) => b > mine.iris && b < mine.out && (i === 0 || b - mine.beats[i - 1] > 0.25)));
    assert.ok(mine.beats.filter((b) => b < mine.lungs).length >= 2, 'pushed twice on the way');
  }
});

test('the artery goes on and on, and nobody gets stuck in its wall', () => {
  const { lines, step, far, begin } = vessel.extra;
  assert.ok(far > 20 && begin > 8 && begin < far - 8, 'the fork is in the middle');
  for (const points of lines) {
    for (let i = 1; i < points.length; i++) {
      assert.ok(Math.abs(Math.hypot(...[0, 1, 2].map((j) => points[i][j] - points[i - 1][j])) - step) < step * 0.1, 'even steps');
      assert.ok(points[i][3] > 0.4 && points[i][3] < 1.2, 'wide enough');
    }
  }
});

test('hundreds of cells, all of them somewhere, the near ones drawn finely', () => {
  const [, fine, plain] = stream.group.children;
  const at = new Float32Array(10);
  const from = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  let most = 0;
  for (let s = 0.6; s < stream.far; s += 1.3) {
    stream.trunk.read(s, at);
    from.set(at[0], at[1], at[2]);
    stream.trunk.read(s + 1, at);
    ahead.set(at[0], at[1], at[2]).sub(from).normalize();
    stream.flow((s - 0.6) * 0.55, 0.9, 20, s / 20, from, ahead, false);
    const many = fine.geometry.instanceCount + plain.geometry.instanceCount;
    most = Math.max(most, many);
    for (const { geometry: g } of [fine, plain]) {
      const { array } = g.attributes.cellAt;
      for (let i = 0; i < g.instanceCount; i++) {
        const p = array.subarray(i * 4, i * 4 + 4);
        assert.ok(p.every(Number.isFinite) && p[3] >= 0 && p[3] < 0.2);
        assert.ok(Math.hypot(p[0] - from.x, p[1] - from.y, p[2] - from.z) > 0.25, 'nobody in our eye');
      }
    }
  }
  assert.ok(most > 180, `${most} at once`);
});

test('the lungs fill from the windpipe to all ends at the same moment', () => {
  const { kind, position } = airways.mesh.geometry.attributes;
  const [part] = lungs.parts;
  assert.ok(lungs.extra.ends > 5000);
  let first = 1;
  let high = -1;
  for (let i = 0; i < kind.count; i++) {
    const y = position.getY(i) * part.size + part.low[1];
    if (kind.getX(i) < 0.02) high = Math.max(high, y);
    if (y > 0.15) first = Math.min(first, kind.getX(i));
  }
  assert.ok(high > 0.15 && first < 0.02, 'it begins at the top');
  const ends = Array.from({ length: kind.count }, (_, i) => kind.getX(i)).filter((v) => v > 0.995).length;
  assert.ok(ends > lungs.extra.ends, 'and every end is the last');
});

test('no more than a dive may cost: 150,000 triangles, 16 MB on the chip, 1.5 MB to download', () => {
  const bytes = (g) => g.index.array.byteLength + Object.values(g.attributes).reduce((s, a) => s + a.array.byteLength, 0);
  let all = bytes(airways.mesh.geometry) + 768 * 432 * 8 * 2.5 + (512 * 512 * 4 * 4) / 3; // the small pictures of the lens, and the wall from near
  for (const m of stream.group.children) all += bytes(m.geometry);
  assert.ok(all < 16e6, `${(all / 1e6).toFixed(1)} MB`);
  assert.ok(vessel.parts[0].faces + airways.triangles < 100000);
  const load = ['blood.json', 'blood_lungs.json', 'blood_wall.webp'].reduce((s, n) => s + statSync(file(n)).size, 0);
  assert.ok(load <= 1.5e6, `${(load / 1e6).toFixed(2)} MB`);
});
