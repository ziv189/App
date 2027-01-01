// The shapes everything that stands around is made of (view/things/pile.js): lit from outside, closed, and as thick as
// they should be.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Pile, point, stand } from '../src/view/things/pile.js';

const at = (p, i) => p.places.slice(i * 3, i * 3 + 3);
const way = (p, i) => p.ways.slice(i * 3, i * 3 + 3);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Every triangle is lit on the side you see, and that side looks away from `inside`. */
function checkSides(pile, inside) {
  assert.ok(pile.index.length > 0);
  for (let i = 0; i < pile.index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(pile, pile.index[i + k]));
    const n = cross(sub(b, a), sub(c, a));
    const size = Math.hypot(...n);
    assert.ok(size > 1e-9, 'a triangle without any size');
    const lit = [0, 1, 2].reduce((s, k) => s + dot(way(pile, pile.index[i + k]), n) / size, 0) / 3;
    assert.ok(lit > 0.75, `lit from ${lit.toFixed(2)}`);
    const middle = a.map((v, k) => (v + b[k] + c[k]) / 3);
    assert.ok(dot(sub(middle, inside(middle)), n) > 0, 'faces inward');
  }
}

describe('Shapes of things', () => {
  test('right and ahead are where the compass says', () => {
    const o = stand(0, 0, 0, 90);
    const p = point(o, 1, 2, 3); // east is ahead, so south is to the right
    assert.deepEqual(p.map((v) => Math.round(v * 1000) / 1000), [1, 2, 3]);
  });

  test('a box is closed and lit from outside, also when it leans', () => {
    for (const lean of [0, 20]) {
      const p = new Pile();
      const o = stand(5, 1, -3, 200, lean);
      p.box(o, -1, 2, 0, 3, -0.5, 0.5, 'wood', true);
      assert.equal(p.index.length / 3, 12);
      const middle = point(o, 0.5, 1.5, 0);
      checkSides(p, () => middle);
    }
  });

  test('a bar keeps its top edge on the line, through every kink', () => {
    const line = [[0, 2, 0], [-4, 2, 0], [-8, 0.6, 0.5], [-12, 0.6, 1]];
    const p = new Pile();
    const r = 0.03;
    p.bar(line, Array.from({ length: 8 }, (_, i) => [-Math.sin((i / 8) * 2 * Math.PI) * -r, Math.cos((i / 8) * 2 * Math.PI) * r - r]), 'rail', { round: true, ends: false });
    checkSides(p, (m) => {
      // The nearest point of the line, a radius lower.
      let best = [Infinity];
      for (let i = 1; i < line.length; i++) for (let k = 0; k <= 50; k++) {
        const q = line[i].map((v, c) => line[i - 1][c] + ((v - line[i - 1][c]) * k) / 50);
        q[1] -= r;
        const d = Math.hypot(...sub(q, m));
        if (d < best[0]) best = [d, q];
      }
      return best[1];
    });
    for (const [x, y, z] of line) {
      const high = Math.max(...Array.from({ length: p.corners }, (_, i) => at(p, i)).filter((c) => Math.hypot(c[0] - x, c[2] - z) < 0.05).map((c) => c[1]));
      assert.ok(Math.abs(high - y) < 0.004, `the top is at ${high.toFixed(3)}, not at ${y}`);
    }
  });

  test('the ends of a bar are closed', () => {
    const p = new Pile();
    p.bar([[0, 1, 0], [0, 1, -3]], [[-0.1, 0], [0.1, 0], [0.1, -0.2], [-0.1, -0.2]], 'rail');
    assert.equal(p.index.length / 3, 12);
    checkSides(p, () => [0, 0.9, -1.5]);
  });

  test('a pole', () => {
    const p = new Pile();
    p.pole([0, 0, 0], [0.5, 4, 0.2], 0.3, 'steel', 7, 0.1);
    checkSides(p, () => [0.25, 2, 0.1]);
  });
});
