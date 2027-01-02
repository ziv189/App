// The big things of the seven zones (view/things/zones.js): everything that should have a model has one, no model is missing
// in what came out of Blender, and all of it together stays small.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { statSync } from 'node:fs';
import * as T from '../src/sim/land/things.js';
import * as W from '../src/sim/world.js';
import { findZones } from '../src/view/things/zones.js';

const FILES = ['things_arena', 'things_marks', 'things_wood', 'things_street', 'crowd'];
const file = (name) => new URL(`../public/real/${name}.json`, import.meta.url);
const many = {}; // for each model: triangles, and corners
for (const name of FILES) {
  for (const { material, corners, faces } of JSON.parse(readFileSync(file(name))).parts) {
    const m = (many[material.split('|')[0]] ??= { faces: 0, corners: 0 });
    m.faces += faces;
    m.corners += corners;
  }
}
const { zones, people, gone, screen, flags, smokes } = findZones(T);
const sum = (list, what) => list.reduce((a, name) => a + many[name][what], 0);

test('every landmark is there, and everything that carries a name has found its model', () => {
  const names = zones.map((z) => z.name);
  for (const name of ['the stadium', 'the giant tap', 'The Kitchen', 'the big marten', 'the coffee pot', 'the green gate', 'the blue gate', 'the red gate', 'the black gate',
    ...[1, 2, 3, 4, 5, 6, 7].map((n) => `course board ${n}`), 'the great stump', 'the woodcutter’s hut', 'the hollow trunk', 'the first hole', 'the second hole', 'the wood pile',
    'the long stack', 'the outhouse', 'the bridge', 'the tree house', 'the crackers']) assert.ok(names.includes(name), name);
  assert.equal(names.filter((n) => n === 'a start gate').length, 2);
  assert.equal(names.filter((n) => n === 'a small marten').length, 4);
  for (const z of zones) for (const model of z.models) assert.ok(many[model], `${z.name} wants ${model}, and Blender has not made it`);
  for (const k in many) assert.ok(k.startsWith('body') || zones.some((z) => z.models.includes(k)), `nobody needs ${k}`);
  for (const p of [...T.posts, ...T.boxes]) if (/tap|big board|^the arch|course board|big marten|great stump|light tower|coffee pot|(green|blue|red|black) gate/.test(p.name)) assert.ok(gone.has(p), `${p.name} is drawn twice`);
  assert.ok(screen && smokes.length === 2 && flags.length > 25);
});

test('p.22 all of it together: 250,000 triangles, 40 MB on the graphics chip, 4 MB to download', () => {
  const close = zones.filter((z) => z.name === 'the stadium' || z.name === 'the giant tap' || z.name === 'a start gate').reduce((a, z) => a + sum(z.models, 'faces'), 0);
  // At the finish everybody is across the run, but for the few who stand at the boards beside you.
  const count = people.reduce((a, p) => a + p.length, 0);
  const crowd = people.reduce((a, p) => a + p.length * (p.length < 60 ? 422 : 247), 0);
  assert.ok(count > 480 && count < 640, `${count} people`);
  assert.ok(close + crowd < 250000, `${close} + ${crowd} triangles`);
  const bytes = zones.reduce((a, z) => a + sum(z.models, 'corners') * 36 + sum(z.models, 'faces') * 6, 0)
    + [0, 1, 2].reduce((a, k) => a + (count / 8) * [0, 1, 2, 3, 4, 5, 6, 7].reduce((b, i) => b + many[`body${i}${k}`].corners * 48 + many[`body${i}${k}`].faces * 6, 0), 0);
  assert.ok(bytes < 40e6, `${(bytes / 1e6).toFixed(1)} MB`);
  const load = FILES.reduce((a, name) => a + statSync(file(name)).size, 0);
  assert.ok(load < 4e6, `${(load / 1e6).toFixed(1)} MB`);
  console.log(`# ${count} people, ${close} triangles around the finish and ${crowd} of people, ${(bytes / 1e6).toFixed(1)} MB on the chip, ${(load / 1e6).toFixed(2)} MB to download`);
});

test('nobody in the crowd hangs in the air or stands in the snow', () => {
  for (const group of people) {
    for (const p of group) {
      const y = W.height(p.x, p.z);
      assert.ok(p.y - y > -0.75 && p.y - y < 0.5 || Math.abs(p.y - y + 3.3) < 0.8, `${(p.x + 2140).toFixed(1)}, ${(p.z + 3240).toFixed(1)}: ${(p.y - y).toFixed(2)} m over the ground`);
    }
  }
});
