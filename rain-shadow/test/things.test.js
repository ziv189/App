// What stands around (view/things.js, sim/land/regions/lifts*.js): rails are drawn exactly where you slide, lifts keep
// out of everybody's way, and all of it together is little work for the graphics chip.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Pile } from '../src/view/things/pile.js';
import { drawRail } from '../src/view/things/rails.js';
import { makeThings } from '../src/view/things.js';
import { gx, gz, mapX, mapZ } from '../src/sim/land/map.js';
import { groomed } from '../src/sim/land/mountain.js';
import { extras, lifts, spots, stops } from '../src/sim/land/places.js';
import { rail } from '../src/sim/land/rails.js';
import * as T from '../src/sim/land/things.js';
import * as W from '../src/sim/world.js';

const DEG = 180 / Math.PI;

describe('Rails are drawn where you slide', () => {
  const at = (s, t = 0) => [2040 - s, 3240 - t];
  const shapes = {
    'a kinked pipe': { points: [[...at(0), 0.6], [...at(5), 0.6], [...at(9), 1.6], [...at(14), 0.9]] },
    'a flat bar': { kind: 'flat', points: [[...at(0), 0.15], [...at(2), 0.5], [...at(12), 0.5]] },
    'a box with kinks': { kind: 'box', points: [[...at(0), 0.5], [...at(4), 0.5], [...at(8), 1.1], [...at(12), 0.4]] },
    'a box high up': { kind: 'box', points: [[...at(0), 1.5], [...at(8), 2.2]] },
    'a log': { kind: 'log', wide: 0.4, points: [[...at(0), 0.5], [...at(9), 0.8]] },
    'a curve': { points: [[...at(0), 0.5], [...at(6), 0.6], [...at(10, 3), 0.7], [...at(16, 4), 0.5]], soft: true },
  };
  for (const name in shapes) {
    test(name, () => {
      const r = rail({ name, ...shapes[name] }, W.height);
      W.rails.splice(W.rails.indexOf(r), 1); // it was only here to be looked at
      const pile = new Pile();
      drawRail(pile, r, () => {});
      assert.ok(pile.places.every(Number.isFinite) && pile.ways.every(Number.isFinite));
      // The highest triangle over any point of the line has to be as high as the line.
      for (let s = 0.02; s < r.length; s += 0.37) {
        let i = 1;
        while (r.s[i] < s) i++;
        const u = (s - r.s[i - 1]) / (r.s[i] - r.s[i - 1]);
        const [x, y, z] = [r.x, r.y, r.z].map((l) => l[i - 1] + (l[i] - l[i - 1]) * u);
        const top = above(pile, x, z);
        assert.ok(Math.abs(top - y) < 0.012, `${s.toFixed(1)} m along it is ${((top - y) * 100).toFixed(1)} cm off`);
      }
    });
  }

  /** The height of the highest triangle at this point. */
  function above(pile, x, z) {
    let best = -Infinity;
    const { places: p, index } = pile;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
      const d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]);
      if (Math.abs(d) < 1e-12) continue;
      const u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d;
      const v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      best = Math.max(best, p[a + 1] * u + p[b + 1] * v + p[c + 1] * (1 - u - v));
    }
    return best;
  }
});

describe('Lifts', () => {
  const towers = T.posts.filter((p) => p.name === 'lift tower');

  test('towers stand beside the runs, not in them', () => {
    assert.ok(towers.length > 50);
    for (const p of towers) {
      const X = mapX(p.x);
      const Z = mapZ(p.z);
      const station = lifts.some((l) => Math.hypot(l.X - X, l.Z - Z) < 24 || Math.hypot(l.toX - X, l.toZ - Z) < 24);
      if (!station) assert.ok(groomed(p.x, p.z) < 4, `a tower ${groomed(p.x, p.z).toFixed(0)} m inside the run at ${X.toFixed(0)}, ${Z.toFixed(0)}`);
    }
  });

  test('there is room under every cable', () => {
    for (const l of T.lifts) {
      if (l.kind !== 'chair' && l.kind !== 'bar') continue;
      for (let i = 2; i < l.held.length - 1; i++) {
        const [a, b] = [l.held[i - 1], l.held[i]];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        for (let u = 0; u <= 1; u += 0.1) {
          const [x, y, z] = a.map((v, c) => v + (b[c] - v) * u);
          const room = y - T.SAG * long * long * 4 * u * (1 - u) - W.height(x, z);
          assert.ok(room > (l.kind === 'chair' ? 6.5 : 3.2), `${room.toFixed(1)} m under ${l.key} at ${mapX(x).toFixed(0)}, ${mapZ(z).toFixed(0)}`);
        }
      }
    }
  });
});

describe('Stops and lifts as places', () => {
  const s = W.makeSample();
  test('all of them have a place to arrive', () => {
    for (const p of [...stops, ...lifts]) {
      const at = W.PLACES[p.key];
      assert.ok(at, `${p.name} has none`);
      // "You arrive skis on, facing downhill" (p.30). On the lake bed there is no down.
      const down = Math.atan2(W.height(at.x, at.z) - W.height(at.x + at.fx * 5, at.z + at.fz * 5), 5) * DEG;
      assert.ok(down > -4, `${p.name} faces ${Math.round(-down)} degrees uphill`);
      for (let d = 0; d < 12; d += 0.5) assert.equal(W.treeAt(at.x + at.fx * d, at.z + at.fz * d, 0.4), null, `something stands ${d} m in front of ${p.name}`);
    }
  });

  test('at the foot of a lift you can stand and wait', () => {
    for (const l of lifts) {
      W.sample(gx(l.X), gz(l.Z), s);
      assert.ok(Math.acos(s.ny) * DEG < 14, `${l.name}: ${Math.round(Math.acos(s.ny) * DEG)} degrees`);
    }
  });

  test('every stove smokes and every sail has its pole', () => {
    assert.equal(T.stops.filter((p) => p.kind === 'stove').length, 7);
    assert.equal(T.stops.filter((p) => p.kind === 'sail' && p.tied.length === 3).length, 7);
    for (const p of T.stops) assert.ok(stops.some((q) => q.key === p.key && Math.hypot(gx(q.X) - p.x, gz(q.Z) - p.z) < 17), `${p.key} is where the map says`);
    assert.ok(spots.length + extras.length >= 64);
  });
});

test('everything together is little work', (t) => {
  const things = makeThings(new THREE.Scene());
  let steps = 0;
  while (!things.grow(2)) steps++;
  assert.ok(steps > 3, 'it is made in small steps');
  let triangles = 0;
  let meshes = 0;
  let bytes = 0;
  things.group.traverse((o) => {
    if (!o.isMesh) return;
    const { index, attributes, instanceCount = 1 } = o.geometry;
    meshes++;
    triangles += (index.count / 3) * (Number.isFinite(instanceCount) ? instanceCount : 1);
    bytes += index.array.byteLength;
    for (const name in attributes) bytes += attributes[name].array.byteLength;
    assert.ok(attributes.position.array.every(Number.isFinite), `${o.name} has corners nowhere`);
  });
  t.diagnostic(`${meshes} meshes, ${Math.round(triangles)} triangles, ${(bytes / 1e6).toFixed(1)} MB on the whole map`);
  assert.ok(triangles < 320000, `${triangles} triangles`);
  assert.ok(bytes < 12e6, `${bytes} bytes`);

  // What the picture from one place may need, before the renderer leaves out what is behind you.
  const camera = new THREE.PerspectiveCamera(60, 1.6, 0.1, 9000);
  for (const key in W.PLACES) {
    const p = W.PLACES[key];
    camera.position.set(p.x, W.height(p.x, p.z) + 2, p.z);
    camera.updateMatrixWorld();
    things.update(null, camera);
    let calls = 0;
    things.group.traverseVisible((o) => { if (o.isMesh) calls++; });
    assert.ok(calls < 60, `${calls} meshes around ${key}`);
  }
});
